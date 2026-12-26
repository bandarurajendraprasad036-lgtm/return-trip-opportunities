import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { hasTelugu, teluguToLatin } from '@/lib/telugu-latin';
import { fixedPlacePoint } from '@/lib/fixed-place-points';

// Free OpenStreetMap services: Nominatim for place names, the public OSRM server for road routes.
const USER_AGENT = 'GayatriOne/1.0 (+https://gayatrione.com)';
const point = z.object({ latitude: z.number().finite().min(-90).max(90), longitude: z.number().finite().min(-180).max(180) });
const input = z.object({
  from: z.string().trim().min(1).max(80),
  to: z.string().trim().min(1).max(80),
  fromPoint: point.nullish(),
  toPoint: point.nullish(),
  fromHint: point.nullish(),
  toHint: point.nullish(),
  postId: z.string().uuid().nullish(),
}).strict();

export type RoutePoint = { latitude: number; longitude: number };
export type RouteResult = { km: number; minutes: number; line: [number, number][]; from: RoutePoint; to: RoutePoint };

const placeCache = new Map<string, RoutePoint | null>();
const routeCache = new Map<string, RouteResult | null>();
const MAX_CACHE = 500;

function remember<T>(cache: Map<string, T>, key: string, value: T) {
  if (cache.size >= MAX_CACHE) { const first = cache.keys().next().value; if (first !== undefined) cache.delete(first); }
  cache.set(key, value);
}

/** Full name first, then its first word ("శ్రీరాంపూర్ మంచిర్యాల" → "శ్రీరాంపూర్"), since OSM rarely knows combined local names. */
async function geocode(name: string): Promise<RoutePoint | null> {
  const found = await geocodeOnce(name);
  if (found) return found;
  const first = name.split(/[,\s]+/).find(Boolean);
  const byFirst = first && first !== name ? await geocodeOnce(first) : null;
  if (byFirst) return byFirst;
  // OSM often lacks Telugu names (సిద్దిపేట); its English spelling (Siddipet) is usually there.
  if (!hasTelugu(name)) return null;
  const latin = teluguToLatin(name);
  const byLatin = await geocodeOnce(latin);
  if (byLatin) return byLatin;
  const latinFirst = latin.split(/[,\s]+/).find(Boolean);
  return latinFirst && latinFirst !== latin ? geocodeOnce(latinFirst) : null;
}

/** Exact town points the owner picked when posting; only for live posts, and only the route is returned. */
async function postPoints(postId: string): Promise<{ from: RoutePoint; to: RoutePoint } | null> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const post = await supabaseAdmin.from('posts').select('id').eq('id', postId).eq('status', 'active').maybeSingle();
  if (post.error || !post.data) return null;
  const { data, error } = await supabaseAdmin.from('vehicle_post_points').select('from_lat,from_lng,to_lat,to_lng').eq('post_id', postId).maybeSingle();
  if (error || !data) return null;
  return { from: { latitude: data.from_lat, longitude: data.from_lng }, to: { latitude: data.to_lat, longitude: data.to_lng } };
}

/** About 110 km each way: the same district and its neighbours. */
const NEAR_DEGREES = 1;

/**
 * Many towns share a name ("Srirampur" is also near Kolkata). The second town is looked up near the first
 * one; only when nothing of that name is nearby does the all-India result count.
 */
async function geocodeNear(name: string, near: RoutePoint | null, hint?: RoutePoint | null): Promise<RoutePoint | null> {
  const fixed = fixedPlacePoint(name);
  if (fixed) return fixed;
  if (near) {
    for (const spelling of nearSpellings(name)) {
      const nearby = await geocodeOnce(spelling, near).catch(() => null);
      if (nearby) return nearby;
    }
  }
  return hint ?? geocode(name);
}

/** "శ్రీరాంపూర్" → shrirampur, srirampur, sirampur: map data uses the simpler English spellings. */
export function nearSpellings(name: string): string[] {
  if (!hasTelugu(name)) return [name];
  const latin = teluguToLatin(name);
  return [...new Set([name, latin, latin.replace(/shr/g, 'sr'), latin.replace(/sh/g, 's')])];
}

async function geocodeOnce(name: string, near?: RoutePoint): Promise<RoutePoint | null> {
  const key = near ? `${name.toLowerCase()}@${near.latitude.toFixed(1)},${near.longitude.toFixed(1)}` : name.toLowerCase();
  if (placeCache.has(key)) return placeCache.get(key) ?? null;
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('q', name);
  url.searchParams.set('countrycodes', 'in');
  url.searchParams.set('limit', '1');
  url.searchParams.set('accept-language', 'te,en');
  if (near) {
    const { latitude: lat, longitude: lng } = near;
    url.searchParams.set('viewbox', [lng - NEAR_DEGREES, lat + NEAR_DEGREES, lng + NEAR_DEGREES, lat - NEAR_DEGREES].join(','));
    url.searchParams.set('bounded', '1');
  }
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(10000) });
  if (!response.ok) return null;
  const rows = await response.json() as { lat?: string; lon?: string }[];
  const first = rows[0];
  const found = first?.lat && first.lon ? { latitude: Number(first.lat), longitude: Number(first.lon) } : null;
  remember(placeCache, key, found);
  return found;
}

/** Coordinates for a town name, used when the admin adds a town. Admins only. */
export const lookupPlace = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ name: z.string().trim().min(2).max(80) }).strict().parse(data))
  .handler(async ({ data, context }): Promise<RoutePoint | null> => {
    const { data: isAdmin, error } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    if (error || !isAdmin) throw new Error('Admin only');
    return geocode(data.name);
  });

export const getRoute = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => input.parse(data))
  .handler(async ({ data }): Promise<RouteResult | null> => {
    const saved = data.postId ? await postPoints(data.postId) : null;
    // Picked points and fixed local towns are certain; the browser's hint is only a guess from the bundled list.
    const fromKnown = data.fromPoint ?? saved?.from ?? fixedPlacePoint(data.from);
    const toKnown = data.toPoint ?? saved?.to ?? fixedPlacePoint(data.to);
    // A town without a certain point is looked up near the other town first ("Srirampur" next to Mancherial,
    // not the Peddapalli or Maharashtra one); the hint is used only when nothing of that name is nearby.
    const from = fromKnown ?? (toKnown ? await geocodeNear(data.from, toKnown, data.fromHint) : data.fromHint ?? await geocode(data.from));
    const to = toKnown ?? await geocodeNear(data.to, from, data.toHint);
    if (!from || !to) return null;
    const key = [from.latitude, from.longitude, to.latitude, to.longitude].map(value => value.toFixed(4)).join(',');
    if (routeCache.has(key)) return routeCache.get(key) ?? null;
    const url = `https://router.project-osrm.org/route/v1/driving/${from.longitude},${from.latitude};${to.longitude},${to.latitude}?overview=simplified&geometries=geojson`;
    const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(12000) });
    if (!response.ok) return null;
    const body = await response.json() as { code?: string; routes?: { distance: number; duration: number; geometry?: { coordinates?: [number, number][] } }[] };
    const route = body.code === 'Ok' ? body.routes?.[0] : undefined;
    const result: RouteResult | null = route ? {
      km: Math.round(route.distance / 100) / 10,
      minutes: Math.max(1, Math.round(route.duration / 60)),
      line: (route.geometry?.coordinates ?? []).map(([lng, lat]) => [lat, lng]),
      from,
      to,
    } : null;
    remember(routeCache, key, result);
    return result;
  });

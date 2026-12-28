import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

type Db = SupabaseClient<Database>;
type OsrmRoute = { distance: number; duration: number; geometry?: { coordinates?: [number, number][] } };
type Points = { post_id: string; from_lat: number; from_lng: number; to_lat: number; to_lng: number };
const USER_AGENT = 'GayatriOne/1.0 (+https://gayatrione.com)';
const PER_RUN = 5;
const MAX_POINTS = 400;
const MAX_ALTERNATES = 5;
const KY = 110.57;
const kx = (lat: number) => 111.32 * Math.cos((lat * Math.PI) / 180);

/** Keeps every n-th point (plus the last) so long routes stay small enough to match quickly. */
export function thinPath(line: [number, number][], max = MAX_POINTS): number[] {
  if (line.length <= max) return line.flat();
  const step = (line.length - 1) / (max - 1);
  const kept: [number, number][] = [];
  for (let i = 0; i < max; i++) kept.push(line[Math.round(i * step)]!);
  return kept.flat();
}

function toLine(route: OsrmRoute) {
  return (route.geometry?.coordinates ?? []).map(([lng, lat]) => [lat, lng] as [number, number]);
}

function aerialKm(a: [number, number], b: [number, number]) {
  return Math.hypot((b[0] - a[0]) * KY, (b[1] - a[1]) * kx((a[0] + b[0]) / 2));
}

/**
 * A point at fraction `t` along the straight trip, pushed sideways by 15% of the trip length. Forcing OSRM through
 * it finds the parallel highway on that side (e.g. Hyderabad → Mancherial via Karimnagar → Rayapatnam → Luxettipet,
 * which OSRM's own alternatives skip). Works the same for any two places in India.
 */
export function corridorVia(p: Points, t: number, side: 1 | -1): [number, number] {
  const lat = p.from_lat + (p.to_lat - p.from_lat) * t;
  const lng = p.from_lng + (p.to_lng - p.from_lng) * t;
  const dx = (p.to_lng - p.from_lng) * kx(lat);
  const dy = (p.to_lat - p.from_lat) * KY;
  return [lat + (dx * side * 0.15) / KY, lng + (-dy * side * 0.15) / kx(lat)];
}

/** True when every sampled point of `line` lies within 3 km of `other` (the same road). */
export function sameRoad(line: [number, number][], other: [number, number][]) {
  const step = Math.max(1, Math.floor(line.length / 20));
  for (let i = 0; i < line.length; i += step) {
    const point = line[i]!;
    if (!other.some(q => aerialKm(point, q) <= 3)) return false;
  }
  return true;
}

async function osrm(coords: [number, number][], alternatives: boolean) {
  const path = coords.map(([lat, lng]) => `${lng.toFixed(5)},${lat.toFixed(5)}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${path}?overview=simplified&geometries=geojson${alternatives ? `&alternatives=3` : '&continue_straight=true'}`;
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(15_000) });
  if (!response.ok) return [];
  const body = await response.json() as { code?: string; routes?: OsrmRoute[] };
  return body.code === 'Ok' ? (body.routes ?? []).filter(route => toLine(route).length >= 2) : [];
}

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** Main road route, then every distinct alternate: OSRM's own alternatives plus the left/right corridor highways. */
export async function fetchCorridorRoutes(p: Points): Promise<OsrmRoute[]> {
  const routes = await osrm([[p.from_lat, p.from_lng], [p.to_lat, p.to_lng]], true);
  if (!routes.length) return [];
  const tripKm = aerialKm([p.from_lat, p.from_lng], [p.to_lat, p.to_lng]);
  if (tripKm >= 30) {
    for (const [t, side] of [[0.5, 1], [0.5, -1], [0.7, 1], [0.7, -1]] as const) {
      await pause(1100);
      const [via] = await osrm([[p.from_lat, p.from_lng], corridorVia(p, t, side), [p.to_lat, p.to_lng]], false).catch(() => []);
      if (via) routes.push(via);
    }
  }
  const distinct: OsrmRoute[] = [];
  for (const route of routes) {
    const line = toLine(route);
    // Skip detours more than 60% longer than the main road; they are not a real alternate highway.
    if (distinct.length && route.distance > distinct[0]!.distance * 1.6) continue;
    if (distinct.some(kept => sameRoad(line, toLine(kept)))) continue;
    distinct.push(route);
    if (distinct.length > MAX_ALTERNATES) break;
  }
  return distinct;
}

function row(route: OsrmRoute) {
  return { path: thinPath(toLine(route)), km: Math.round(route.distance / 100) / 10, minutes: Math.max(1, Math.round(route.duration / 60)) };
}

/** Saves the main route and all alternates of one vehicle post, then re-checks route alerts. */
export async function saveRoutesFor(db: Db, p: Points) {
  const routes = await fetchCorridorRoutes(p);
  if (!routes.length) return false;
  const [main, ...alternates] = routes as [OsrmRoute, ...OsrmRoute[]];
  const saved = await db.from('vehicle_post_paths').upsert({ post_id: p.post_id, ...row(main), alternates_checked: false });
  if (saved.error) return false;
  const cleared = await db.from('vehicle_post_alt_paths').delete().eq('post_id', p.post_id);
  if (cleared.error) return false;
  if (alternates.length) {
    const inserted = await db.from('vehicle_post_alt_paths').insert(alternates.slice(0, MAX_ALTERNATES).map((route, index) => ({ post_id: p.post_id, rank: index + 1, ...row(route) })));
    if (inserted.error) return false;
  }
  await db.from('vehicle_post_paths').update({ alternates_checked: true }).eq('post_id', p.post_id);
  // Towns along any newly known highway can now match; repeats are dropped by the alert queue.
  await db.rpc('enqueue_path_route_alerts', { _post: p.post_id });
  return true;
}

/** Vehicles without saved routes (or saved before alternates existed), newest first. */
async function pendingPosts(db: Db, limit: number) {
  const points = await db.from('vehicle_post_points').select('post_id,from_lat,from_lng,to_lat,to_lng').order('created_at', { ascending: false }).limit(200);
  if (points.error || !points.data.length) return [];
  const known = await db.from('vehicle_post_paths').select('post_id, alternates_checked').in('post_id', points.data.map(p => p.post_id));
  if (known.error) return [];
  const status = new Map(known.data.map(r => [r.post_id, r.alternates_checked]));
  return [...points.data.filter(r => !status.has(r.post_id)), ...points.data.filter(r => status.get(r.post_id) === false)].slice(0, limit);
}

/**
 * Saves every road route (main + alternates) for vehicles still missing them. Runs from the daily job and, a couple
 * at a time, whenever someone searches, so new vehicles match along all highways without waiting a day.
 */
export async function saveVehiclePaths(db: Db, limit = PER_RUN) {
  let saved = 0;
  for (const p of await pendingPosts(db, limit)) {
    try {
      if (await saveRoutesFor(db, p)) saved++;
    } catch (error) {
      console.error('vehicle path lookup failed', error instanceof Error ? error.message : error);
    }
  }
  const bells = await saveBellRoadKm(db, limit);
  return { saved, bells };
}

/**
 * The real road length of drivers' bell trips (Hyderabad → Mancherial ≈ 250 km), which sets their 20% matching radius
 * (≈ 50 km). Until it is saved the database falls back to the straight-line distance.
 */
export async function saveBellRoadKm(db: Db, limit = PER_RUN) {
  const pending = await db.from('bell_demand_points').select('demand_id,from_lat,from_lng,to_lat,to_lng')
    .is('road_km', null).order('created_at', { ascending: false }).limit(limit);
  if (pending.error) return 0;
  let saved = 0;
  for (const bell of pending.data as { demand_id: string; from_lat: number; from_lng: number; to_lat: number; to_lng: number }[]) {
    try {
      const [main] = await osrm([[bell.from_lat, bell.from_lng], [bell.to_lat, bell.to_lng]], false);
      const km = main ? Math.round(main.distance / 100) / 10 : 0;
      if (km > 0 && km < 5000) {
        const updated = await db.from('bell_demand_points').update({ road_km: km }).eq('demand_id', bell.demand_id);
        if (!updated.error) saved++;
      }
      await pause(1100);
    } catch (error) {
      console.error('bell road length lookup failed', error instanceof Error ? error.message : error);
    }
  }
  return saved;
}

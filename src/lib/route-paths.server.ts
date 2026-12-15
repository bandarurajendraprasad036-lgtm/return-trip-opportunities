import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

type Db = SupabaseClient<Database>;
type OsrmRoute = { distance: number; duration: number; geometry?: { coordinates?: [number, number][] } };
const USER_AGENT = 'GayatriOne/1.0 (+https://gayatrione.com)';
const PER_RUN = 5;
const MAX_POINTS = 400;
const MAX_ALTERNATES = 3;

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

/** The main road route plus up to 3 alternate highways (e.g. via Karimnagar → Luxettipet or via Peddapalli). */
async function fetchRoutes(p: { from_lat: number; from_lng: number; to_lat: number; to_lng: number }) {
  const url = `https://router.project-osrm.org/route/v1/driving/${p.from_lng},${p.from_lat};${p.to_lng},${p.to_lat}?overview=simplified&geometries=geojson&alternatives=${MAX_ALTERNATES}`;
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(15_000) });
  if (!response.ok) return null;
  const body = await response.json() as { code?: string; routes?: OsrmRoute[] };
  const routes = body.code === 'Ok' ? (body.routes ?? []).filter(route => toLine(route).length >= 2) : [];
  return routes.length ? routes : null;
}

async function saveAlternates(db: Db, postId: string, alternates: OsrmRoute[]) {
  const cleared = await db.from('vehicle_post_alt_paths').delete().eq('post_id', postId);
  if (cleared.error) return false;
  const rows = alternates.slice(0, MAX_ALTERNATES).map((route, index) => ({
    post_id: postId, rank: index + 1, path: thinPath(toLine(route)),
    km: Math.round(route.distance / 100) / 10, minutes: Math.max(1, Math.round(route.duration / 60)),
  }));
  if (!rows.length) return true;
  return !(await db.from('vehicle_post_alt_paths').insert(rows)).error;
}

/**
 * Saves every road route (main + alternates) of new vehicle posts so return vehicles are found from towns along
 * any of them, and fills in alternates once for vehicles saved before alternates existed. A few posts per run
 * keeps load on the free OSRM server polite; failures are retried next run.
 */
export async function saveVehiclePaths(db: Db) {
  const points = await db.from('vehicle_post_points').select('post_id,from_lat,from_lng,to_lat,to_lng').order('created_at', { ascending: false }).limit(200);
  if (points.error || !points.data.length) return { saved: 0 };
  const known = await db.from('vehicle_post_paths').select('post_id, alternates_checked').in('post_id', points.data.map(p => p.post_id));
  if (known.error) return { saved: 0 };
  const status = new Map(known.data.map(row => [row.post_id, row.alternates_checked]));
  const pending = [
    ...points.data.filter(row => !status.has(row.post_id)),
    ...points.data.filter(row => status.get(row.post_id) === false),
  ].slice(0, PER_RUN);
  let saved = 0;
  for (const p of pending) {
    try {
      const routes = await fetchRoutes(p);
      if (!routes) continue;
      const [main, ...alternates] = routes as [OsrmRoute, ...OsrmRoute[]];
      if (!status.has(p.post_id)) {
        const insert = await db.from('vehicle_post_paths').upsert({
          post_id: p.post_id, path: thinPath(toLine(main)), km: Math.round(main.distance / 100) / 10, minutes: Math.max(1, Math.round(main.duration / 60)),
        });
        if (insert.error) continue;
      }
      if (!(await saveAlternates(db, p.post_id, alternates))) continue;
      await db.from('vehicle_post_paths').update({ alternates_checked: true }).eq('post_id', p.post_id);
      saved++;
      // Towns along a newly known alternate highway can now match, so route alerts are re-checked.
      await db.rpc('enqueue_path_route_alerts', { _post: p.post_id });
    } catch (error) {
      console.error('vehicle path lookup failed', error instanceof Error ? error.message : error);
    }
  }
  return { saved };
}

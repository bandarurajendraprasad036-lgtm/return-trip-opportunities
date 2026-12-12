import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

type Db = SupabaseClient<Database>;
const USER_AGENT = 'GayatriOne/1.0 (+https://gayatrione.com)';
const PER_RUN = 5;
const MAX_POINTS = 400;

/** Keeps every n-th point (plus the last) so long routes stay small enough to match quickly. */
export function thinPath(line: [number, number][], max = MAX_POINTS): number[] {
  if (line.length <= max) return line.flat();
  const step = (line.length - 1) / (max - 1);
  const kept: [number, number][] = [];
  for (let i = 0; i < max; i++) kept.push(line[Math.round(i * step)]!);
  return kept.flat();
}

/**
 * Saves the real road path of new vehicle posts so return vehicles are found from towns along the way.
 * A few posts per run keeps load on the free OSRM server polite; failures are retried next run.
 */
export async function saveVehiclePaths(db: Db) {
  const points = await db.from('vehicle_post_points').select('post_id,from_lat,from_lng,to_lat,to_lng').order('created_at', { ascending: false }).limit(200);
  if (points.error || !points.data.length) return { saved: 0 };
  const known = await db.from('vehicle_post_paths').select('post_id').in('post_id', points.data.map(p => p.post_id));
  if (known.error) return { saved: 0 };
  const done = new Set(known.data.map(row => row.post_id));
  let saved = 0;
  for (const p of points.data.filter(row => !done.has(row.post_id)).slice(0, PER_RUN)) {
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${p.from_lng},${p.from_lat};${p.to_lng},${p.to_lat}?overview=simplified&geometries=geojson`;
      const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(12_000) });
      if (!response.ok) continue;
      const body = await response.json() as { code?: string; routes?: { distance: number; duration: number; geometry?: { coordinates?: [number, number][] } }[] };
      const route = body.code === 'Ok' ? body.routes?.[0] : undefined;
      const line = (route?.geometry?.coordinates ?? []).map(([lng, lat]) => [lat, lng] as [number, number]);
      if (!route || line.length < 2) continue;
      const insert = await db.from('vehicle_post_paths').upsert({
        post_id: p.post_id, path: thinPath(line), km: Math.round(route.distance / 100) / 10, minutes: Math.max(1, Math.round(route.duration / 60)),
      });
      if (insert.error) continue;
      saved++;
      await db.rpc('enqueue_path_route_alerts', { _post: p.post_id });
    } catch (error) {
      console.error('vehicle path lookup failed', error instanceof Error ? error.message : error);
    }
  }
  return { saved };
}

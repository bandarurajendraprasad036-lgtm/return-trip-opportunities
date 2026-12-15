import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

const point = z.object({ latitude: z.number().min(6).max(38), longitude: z.number().min(68).max(98) });
const input = z.object({ from: point, to: point, postIds: z.array(z.string().uuid()).max(40) }).strict();

export type RoadGapKm = { startRoadKm: number | null; endRoadKm: number | null };

const cache = new Map<string, Record<string, RoadGapKm>>();

/**
 * Real road km (OSRM driving distance) from each matched vehicle's start town to the searched start, and from its
 * end town to the searched destination — the numbers shown on the vehicle cards. One OSRM table request for all
 * vehicles; only km values are returned, never the vehicles' saved coordinates.
 */
export const getRoadGaps = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => input.parse(data))
  .handler(async ({ data }): Promise<Record<string, RoadGapKm>> => {
    if (!data.postIds.length) return {};
    const key = [data.from.latitude, data.from.longitude, data.to.latitude, data.to.longitude].map(v => v.toFixed(4)).join(',') + ':' + [...data.postIds].sort().join(',');
    const hit = cache.get(key);
    if (hit) return hit;
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: rows, error } = await supabaseAdmin.from('vehicle_post_points').select('post_id, from_lat, from_lng, to_lat, to_lng').in('post_id', data.postIds);
    if (error || !rows?.length) return {};

    // Coordinates: [searched start, searched end, vehicle 1 start, vehicle 1 end, ...].
    const coords = [[data.from.longitude, data.from.latitude], [data.to.longitude, data.to.latitude]];
    for (const row of rows) coords.push([row.from_lng, row.from_lat], [row.to_lng, row.to_lat]);
    const sources = rows.flatMap((_, i) => [2 + i * 2, 3 + i * 2]);
    const url = `https://router.project-osrm.org/table/v1/driving/${coords.map(([lng, lat]) => `${Number(lng).toFixed(5)},${Number(lat).toFixed(5)}`).join(';')}?annotations=distance&sources=${sources.join(';')}&destinations=0;1`;
    const response = await fetch(url, { headers: { 'User-Agent': 'GayatriOne/1.0 (+https://gayatrione.com)' }, signal: AbortSignal.timeout(12_000) }).catch(() => null);
    if (!response?.ok) return {};
    const body = await response.json() as { code?: string; distances?: (number | null)[][] };
    if (body.code !== 'Ok' || !body.distances) return {};

    const km = (metres: number | null | undefined) => typeof metres === 'number' && Number.isFinite(metres) ? Math.round(metres / 100) / 10 : null;
    const result: Record<string, RoadGapKm> = {};
    rows.forEach((row, i) => {
      result[row.post_id] = { startRoadKm: km(body.distances?.[i * 2]?.[0]), endRoadKm: km(body.distances?.[i * 2 + 1]?.[1]) };
    });
    if (cache.size > 300) cache.clear();
    cache.set(key, result);
    return result;
  });

import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Coordinates } from '@/lib/india-places';
import type { RoadGapKm } from '@/lib/road-gaps.functions';

/**
 * Aerial km from the searched start / end to the vehicle's road (used for matching), the 25% radius, and the real
 * road km from the vehicle's start / end town to the searched start / end (shown on cards; null when unknown).
 */
export type RouteGap = { startGapKm: number; endGapKm: number; radiusKm: number; startRoadKm?: number | null; endRoadKm?: number | null };

/** "X కి.మీ." by road when known, otherwise "సుమారు X కి.మీ." from the aerial gap. */
export function gapKmText(road: number | null | undefined, aerial: number) {
  return typeof road === 'number' ? `${road} కి.మీ. (రోడ్డు దూరం)` : `సుమారు ${aerial} కి.మీ.`;
}

/**
 * Vehicles (anywhere in India) whose road passes the searched start and ends within 25% of the searched trip's
 * aerial distance (at least 10 km) of the searched destination, on its main or any alternate highway, in the travel direction — e.g. a Hyderabad → Mancherial vehicle for
 * Siddipet → Mandamarri or Bellampalli. Points picked from the list win; typed names use our place list.
 */
export function useAlongRoute(from: string, to: string, date: string, points?: { from?: Coordinates | null | undefined; to?: Coordinates | null | undefined }, enabled = true) {
  const start = from.trim(), end = to.trim();
  return useQuery({
    queryKey: ['route-vehicles', start, end, date, points?.from?.latitude, points?.from?.longitude, points?.to?.latitude, points?.to?.longitude],
    enabled: enabled && Boolean(start && end),
    staleTime: 60_000,
    queryFn: async (): Promise<ReadonlyMap<string, RouteGap>> => {
      const { placePoint } = await import('@/lib/place-points');
      // New vehicles get their highway routes saved in the background, so the next search matches them too.
      void import('@/lib/vehicle-routes.functions').then(({ fillPendingVehicleRoutes }) => fillPendingVehicleRoutes()).catch(() => {});
      const [a, b] = await Promise.all([points?.from ?? placePoint(start), points?.to ?? placePoint(end)]);
      if (!a || !b) return new Map();
      const { data, error } = await supabase.rpc('search_route_vehicles', {
        _from_lat: a.latitude, _from_lng: a.longitude, _to_lat: b.latitude, _to_lng: b.longitude,
        ...(date ? { _date: date } : {}),
      });
      if (error) throw error;
      const rows = data ?? [];
      // Cards show the real road km between the vehicle's towns and the searched towns (aerial only as fallback).
      const road = rows.length
        ? await import('@/lib/road-gaps.functions').then(({ getRoadGaps }) => getRoadGaps({ data: { from: a, to: b, postIds: rows.slice(0, 40).map(row => row.post_id) } })).catch(() => ({}))
        : {};
      return new Map(rows.map(row => [row.post_id, {
        startGapKm: row.start_gap_km, endGapKm: row.end_gap_km, radiusKm: row.radius_km,
        startRoadKm: (road as Record<string, RoadGapKm>)[row.post_id]?.startRoadKm ?? null,
        endRoadKm: (road as Record<string, RoadGapKm>)[row.post_id]?.endRoadKm ?? null,
      }]));
    },
  });
}

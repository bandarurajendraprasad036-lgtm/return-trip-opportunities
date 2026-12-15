import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Coordinates } from '@/lib/india-places';

/** Aerial km from the searched start / end to the vehicle's road, and the 25% radius used for the match. */
export type RouteGap = { startGapKm: number; endGapKm: number; radiusKm: number };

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
      return new Map((data ?? []).map(row => [row.post_id, { startGapKm: row.start_gap_km, endGapKm: row.end_gap_km, radiusKm: row.radius_km }]));
    },
  });
}

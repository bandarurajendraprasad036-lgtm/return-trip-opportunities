import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Coordinates } from '@/lib/india-places';

/**
 * Vehicles (anywhere in India) whose road passes the searched start and ends within about 30 km of
 * the searched destination, in the travel direction — e.g. a Hyderabad → Mancherial vehicle for
 * Siddipet → Mandamarri or Bellampalli. Points picked from the list win; typed names use our place list.
 */
export function useAlongRoute(from: string, to: string, date: string, points?: { from?: Coordinates | null | undefined; to?: Coordinates | null | undefined }, enabled = true) {
  const start = from.trim(), end = to.trim();
  return useQuery({
    queryKey: ['route-vehicles', start, end, date, points?.from?.latitude, points?.from?.longitude, points?.to?.latitude, points?.to?.longitude],
    enabled: enabled && Boolean(start && end),
    staleTime: 60_000,
    queryFn: async (): Promise<ReadonlySet<string>> => {
      const { placePoint } = await import('@/lib/place-points');
      const [a, b] = await Promise.all([points?.from ?? placePoint(start), points?.to ?? placePoint(end)]);
      if (!a || !b) return new Set();
      const { data, error } = await supabase.rpc('search_route_vehicles', {
        _from_lat: a.latitude, _from_lng: a.longitude, _to_lat: b.latitude, _to_lng: b.longitude,
        ...(date ? { _date: date } : {}),
      });
      if (error) throw error;
      return new Set((data ?? []).map(row => row.post_id));
    },
  });
}

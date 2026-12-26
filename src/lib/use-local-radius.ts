import { useQuery } from '@tanstack/react-query';
import type { Coordinates } from '@/lib/india-places';

/** Local goods vehicles and local cars: only vehicles based within this many km of the searched town. */
export const LOCAL_RADIUS_KM = 20;

const sameTown = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function aerialKm(a: Coordinates, b: Coordinates) {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/**
 * Which of these towns are within LOCAL_RADIUS_KM of `from`. A town whose location is unknown counts only
 * when it is the searched town itself, so a vehicle 90 km away never shows in the local list.
 */
export function useLocalRadius(from: string, towns: string[], enabled = true) {
  const base = from.trim();
  const unique = [...new Set(towns.map(town => town.trim()).filter(Boolean))].sort();
  return useQuery({
    queryKey: ['local-radius', base, unique],
    enabled: enabled && Boolean(base),
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { placePoint } = await import('@/lib/place-points');
      const origin = await placePoint(base);
      const near = new Set<string>();
      await Promise.all(unique.map(async town => {
        if (sameTown(town, base)) { near.add(town.toLowerCase()); return; }
        if (!origin) return;
        const point = await placePoint(town);
        if (point && aerialKm(origin, point) <= LOCAL_RADIUS_KM) near.add(town.toLowerCase());
      }));
      return near;
    },
  });
}

/** Keeps vehicles whose base town is near; until the check finishes, only the searched town itself. */
export function withinLocalRadius<T extends { from_place: string | null }>(rows: T[], from: string, near: Set<string> | undefined) {
  if (!from.trim()) return rows;
  return rows.filter(row => {
    const town = (row.from_place ?? '').trim();
    return near ? near.has(town.toLowerCase()) : sameTown(town, from);
  });
}

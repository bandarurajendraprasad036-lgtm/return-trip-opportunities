import type { Coordinates as RoutePoint } from '@/lib/india-places';

/**
 * Towns whose name also belongs to a bigger or wrong place in the map data. Our members mean these:
 * the bundled list's "Srirampur, Telangana" is the Peddapalli village (about 91 km by road from Mancherial),
 * and "Shrirampur" there is in Maharashtra. Points are from OpenStreetMap (Naspur mandal, Mancherial).
 */
const FIXED: { point: RoutePoint; names: string[] }[] = [
  {
    point: { latitude: 18.8761795, longitude: 79.4449696 },
    names: ['mancherial', 'mancherial town', 'manchiryal', 'mancheryal', 'manchiryala', 'మంచిర్యాల', 'మంచిర్యాల్', 'మంచిర్యాల పట్టణం'],
  },
  {
    point: { latitude: 18.8572602, longitude: 79.4929572 },
    names: ['srirampur', 'shrirampur', 'sreerampur', 'sirampur', 'srirampur colony', 'srirampur mancherial', 'శ్రీరాంపూర్', 'శ్రీరామ్‌పూర్', 'శ్రీరాంపుర్', 'శ్రీరాంపూర్ కాలనీ'],
  },
  {
    point: { latitude: 18.873316, longitude: 79.4999242 },
    names: ['naspur', 'naspoor', 'ccc naspur', 'ccc', 'నస్పూర్', 'సీసీసీ నస్పూర్', 'సిసిసి నస్పూర్'],
  },
];

const clean = (value: string) => value.trim().toLocaleLowerCase().normalize('NFC').replace(/\u200c|\u200d/g, '').replace(/[.,]/g, ' ').replace(/\s+/g, ' ');
const byName = new Map(FIXED.flatMap(entry => entry.names.map(name => [clean(name), entry.point] as const)));

/** The fixed point for a town name ("శ్రీరాంపూర్", "Srirampur, Mancherial"), or null for any other town. */
export function fixedPlacePoint(name: string): RoutePoint | null {
  const value = clean(name);
  if (!value) return null;
  const exact = byName.get(value);
  if (exact) return exact;
  // "Srirampur Mancherial" / "శ్రీరాంపూర్ మంచిర్యాల": the first word names the town.
  // A bracketed district ("Srirampur (Peddapalli)") is a different place.
  if (value.includes('(')) return null;
  const first = value.split(' ')[0] ?? '';
  return first && first !== value ? byName.get(first) ?? null : null;
}

import { findPlaces, normalizePlace, placeShards, type Coordinates, type PlaceRow } from '@/lib/india-places';
import { hasTelugu, teluguToLatin } from '@/lib/telugu-latin';

// Our own bundled village list (public/places); shard files are cached for instant repeat searches.
const shardCache = new Map<string, Promise<PlaceRow[] | null>>();
export function loadShard(name: string) {
  let hit = shardCache.get(name);
  if (!hit) {
    hit = fetch(`/places/${name}.json`).then(async response => {
      if (response.status === 404) return null;
      if (!response.ok) throw new Error('Place list unavailable');
      return await response.json() as PlaceRow[];
    });
    hit.catch(() => shardCache.delete(name));
    shardCache.set(name, hit);
  }
  return hit;
}

export async function searchPlaces(query: string) {
  for (const name of placeShards(query)) {
    const rows = await loadShard(name);
    if (rows) return findPlaces(rows, query);
  }
  return [];
}

const pointCache = new Map<string, Promise<Coordinates | null>>();

async function exactPoint(name: string): Promise<Coordinates | null> {
  const wanted = normalizePlace(name);
  if (Array.from(wanted).length < 2) return null;
  const rows = await searchPlaces(name).catch(() => [] as PlaceRow[]);
  const exact = rows
    .filter(row => [row[1], row[2], ...(Array.isArray(row[6]) ? row[6] : [])].some(n => typeof n === 'string' && normalizePlace(n) === wanted))
    .sort((a, b) => (Number(b[7]) || 0) - (Number(a[7]) || 0))[0];
  return exact && Number.isFinite(exact[4]) && Number.isFinite(exact[5]) ? { latitude: exact[4], longitude: exact[5] } : null;
}

/**
 * The town's own point from our place list ("Mancherial" → the town, not the district centre),
 * trying the full name, its first word, then the English spelling of a Telugu name.
 * Null when the place is not in the list; the server then falls back to OpenStreetMap.
 */
export function placePoint(name: string): Promise<Coordinates | null> {
  const key = normalizePlace(name);
  let hit = pointCache.get(key);
  if (!hit) {
    hit = (async () => {
      const clean = name.trim();
      const first = clean.split(/[,\s]+/).find(Boolean) ?? '';
      const tries = [clean, first];
      if (hasTelugu(clean)) { const latin = teluguToLatin(clean); tries.push(latin, latin.split(/[,\s]+/).find(Boolean) ?? ''); }
      for (const attempt of [...new Set(tries.filter(Boolean))]) {
        const found = await exactPoint(attempt);
        if (found) return found;
      }
      return null;
    })();
    pointCache.set(key, hit);
  }
  return hit;
}

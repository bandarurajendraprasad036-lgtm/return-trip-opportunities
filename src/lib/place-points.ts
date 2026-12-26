import { findPlaces, normalizePlace, placeShards, type Coordinates, type PlaceRow } from '@/lib/india-places';
import { hasTelugu, teluguToLatin } from '@/lib/telugu-latin';
import { fixedPlacePoint } from '@/lib/fixed-place-points';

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

/** Rows of the place file for `shardQuery`, matched against `query` (any listed name, incl. Telugu names). */
async function searchShards(shardQuery: string, query = shardQuery) {
  for (const name of placeShards(shardQuery)) {
    const rows = await loadShard(name);
    if (rows) return findPlaces(rows, query);
  }
  return [];
}

/**
 * Place suggestions. Place files are grouped by English spelling, so a Telugu name (typed or spoken,
 * e.g. "కరీంనగర్") opens the file of its first English letters ("kar") and is matched by its Telugu name.
 */
export async function searchPlaces(query: string) {
  const found = await searchShards(query);
  if (found.length || !hasTelugu(query)) return found;
  const latin = normalizePlace(teluguToLatin(query)).replace(/[^a-z]/g, '');
  const swapVW = (value: string) => value.replace(/^v/, 'w');
  const prefixes = [latin.slice(0, 3), swapVW(latin.slice(0, 3)), latin.replace(/^(.)ai/, '$1y').slice(0, 3), latin.slice(0, 2), swapVW(latin.slice(0, 2))]
    .filter(prefix => prefix.length >= 2);
  const wanted = spellingSkeleton(latin);
  const bySound = new Map<string, PlaceRow>();
  for (const prefix of [...new Set(prefixes)]) {
    const rows = await shardRows(prefix);
    if (!rows) continue;
    const byTelugu = findPlaces(rows, query);
    if (byTelugu.length) return byTelugu;
    // The Telugu→English spelling is rough ("vijayavad"), so compare consonant skeletons ("vjyvd").
    if (wanted.length >= 2) for (const row of rows) if (spellingSkeleton(normalizePlace(row[1])).startsWith(wanted)) bySound.set(row[0], row);
  }
  // Biggest towns first: "హైదరాబాద్" → Hyderabad (Telangana) before a small Haidarabad elsewhere.
  return [...bySound.values()].sort((a, b) => (Number(b[7]) || 0) - (Number(a[7]) || 0)).slice(0, 50);
}

async function shardRows(shardQuery: string) {
  for (const name of placeShards(shardQuery)) {
    const rows = await loadShard(name);
    if (rows) return rows;
  }
  return null;
}

/** "Vijayawada" and "vijayavad" → "vjyvd": vowels, h and y dropped, w read as v, doubled letters merged. */
function spellingSkeleton(value: string) {
  return value.replace(/[^a-z]/g, '').replace(/w/g, 'v').replace(/[aeiouhy]/g, '').replace(/(.)\1+/g, '$1');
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
      const fixed = fixedPlacePoint(name);
      if (fixed) return fixed;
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

export const ADMIN_LISTS_KEY = 'admin_lists';
export const ADMIN_LIST_NAMES = ['car_names', 'goods_names', 'places'] as const;

/** Admin towns are stored as "పేరు @ lat,lng" so maps and routes get real coordinates. */
export type AdminPlace = { name: string; latitude: number; longitude: number };
const PLACE_ITEM = /^(.+?) @ (-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/;

export function parsePlaceItem(item: string): AdminPlace | null {
  const match = PLACE_ITEM.exec(item);
  if (!match) return null;
  const latitude = Number(match[2]);
  const longitude = Number(match[3]);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { name: match[1]!.trim(), latitude, longitude };
}

export const placeItem = (place: AdminPlace) => `${place.name} @ ${place.latitude.toFixed(5)},${place.longitude.toFixed(5)}`;
export type AdminListName = typeof ADMIN_LIST_NAMES[number];

/** Defaults live in code; the admin's additions and deletions are stored so defaults stay editable. */
export type AdminListEdit = { added: string[]; removed: string[] };
export type AdminLists = Partial<Record<AdminListName, AdminListEdit>>;

const MAX_ITEMS = 500;
const MAX_ITEM_LENGTH = 80;

function cleanItems(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const text = item.replace(/\s+/g, ' ').trim();
    if (text && text.length <= MAX_ITEM_LENGTH) seen.add(text);
    if (seen.size >= MAX_ITEMS) break;
  }
  return [...seen];
}

export function parseAdminLists(raw: string): AdminLists {
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return {}; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const result: AdminLists = {};
  for (const name of ADMIN_LIST_NAMES) {
    const entry = (parsed as Record<string, unknown>)[name];
    if (!entry || typeof entry !== 'object') continue;
    const { added, removed } = entry as Record<string, unknown>;
    result[name] = { added: cleanItems(added), removed: cleanItems(removed) };
  }
  return result;
}

export function mergeList(defaults: readonly string[], edit: AdminListEdit | undefined): string[] {
  const removed = new Set(edit?.removed ?? []);
  const merged = defaults.filter(item => !removed.has(item));
  for (const item of edit?.added ?? []) if (!merged.includes(item) && !removed.has(item)) merged.push(item);
  return merged;
}

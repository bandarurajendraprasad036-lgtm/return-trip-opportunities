export const TEXT_OVERRIDES_KEY = 'text_overrides';
export const MAX_OVERRIDES = 3000;
export const MAX_TEXT_LENGTH = 4000;

export type TextOverride = { text?: string; hidden?: boolean };
export type TextOverrides = Record<string, TextOverride>;

export function normalizeText(value: string) {
  return value.replace(/\s+/g, ' ').trim();
}

/** Accepts only well-formed entries so a bad saved value can never break rendering. */
export function parseTextOverrides(raw: string): TextOverrides {
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return {}; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const result: TextOverrides = {};
  let count = 0;
  for (const [key, entry] of Object.entries(parsed as Record<string, unknown>)) {
    if (count >= MAX_OVERRIDES) break;
    const source = normalizeText(key);
    if (!source || source.length > MAX_TEXT_LENGTH || !entry || typeof entry !== 'object') continue;
    const { text, hidden } = entry as Record<string, unknown>;
    const clean: TextOverride = {};
    if (hidden === true) clean.hidden = true;
    if (typeof text === 'string' && text.trim() && text.length <= MAX_TEXT_LENGTH) clean.text = text;
    if (clean.hidden || clean.text !== undefined) { result[source] = clean; count += 1; }
  }
  return result;
}

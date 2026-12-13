import { useSyncExternalStore } from 'react';
import { normalizeText, parseTextOverrides, type TextOverrides } from '@/lib/text-overrides-schema';
import { safeLocal } from '@/lib/safe-storage';

const CACHE_KEY = 'gayatri-text-overrides';
const EMPTY: TextOverrides = {};
let overrides: TextOverrides = EMPTY;
const listeners = new Set<() => void>();
const seen = new Set<string>();
const MAX_SEEN = 5000;

function publish(next: TextOverrides) {
  overrides = next;
  listeners.forEach(listener => listener());
}

export function setTextOverrides(next: TextOverrides) {
  publish(next);
  try { safeLocal.setItem(CACHE_KEY, JSON.stringify(next)); } catch { /* Cache is optional. */ }
}

export async function refreshTextOverrides() {
  const { getTextOverrides } = await import('@/lib/text-overrides.functions');
  setTextOverrides(await getTextOverrides());
}

if (typeof window !== 'undefined') {
  try { const cached = safeLocal.getItem(CACHE_KEY); if (cached) publish(parseTextOverrides(cached)); } catch { /* No cache. */ }
  void refreshTextOverrides().catch(() => { /* Keep cached or original texts. */ });
}

export function currentTextOverrides() {
  return overrides;
}

export function useTextOverrides() {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => overrides, () => EMPTY);
}

/** Texts rendered in this browser session, so the admin editor can find texts missing from the dictionary. */
export function seenTexts() {
  return [...seen];
}

export type ResolvedText = { hidden: boolean; text?: string };

export function resolveText(value: string, map: TextOverrides): ResolvedText {
  const source = normalizeText(value);
  if (!source) return { hidden: false };
  if (seen.size < MAX_SEEN) seen.add(source);
  const entry = map[source];
  if (!entry) return { hidden: false };
  if (entry.hidden) return { hidden: true };
  if (entry.text === undefined) return { hidden: false };
  const leading = value.match(/^\s*/)?.[0] ?? '';
  const trailing = value.match(/\s*$/)?.[0] ?? '';
  return { hidden: false, text: `${leading}${entry.text}${trailing}` };
}

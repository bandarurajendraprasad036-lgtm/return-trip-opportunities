import { useEffect, useState } from 'react';
import { safeLocal } from '@/lib/safe-storage';
const KEY = 'gayatri-selected-area';
const EVENT = 'gayatri-selected-area-change';
export function normalizeArea(value: string) { return value.trim().toLocaleLowerCase(); }
export function matchesArea(value: string | null | undefined, selected: string) {
  return !!normalizeArea(selected) && normalizeArea(value || '') === normalizeArea(selected);
}
export function useMasterArea(fallback = '') {
  const [area, update] = useState(fallback);
  useEffect(() => {
    const sync = () => { const saved = safeLocal.getItem(KEY); if (saved !== null) update(saved); };
    sync(); window.addEventListener(EVENT, sync); window.addEventListener('storage', sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener('storage', sync); };
  }, []);
  const setArea = (value: string) => {
    const next = value.slice(0, 80); update(next); safeLocal.setItem(KEY, next); window.dispatchEvent(new Event(EVENT));
  };
  return [area, setArea] as const;
}
// Fill the shared village/ward preference only when the person has not chosen one yet.
export function rememberAreaIfEmpty(value: string) {
  const next = value.trim().slice(0, 80); if (!next || typeof window === 'undefined' || safeLocal.getItem(KEY)?.trim()) return;
  safeLocal.setItem(KEY, next); window.dispatchEvent(new Event(EVENT));
}

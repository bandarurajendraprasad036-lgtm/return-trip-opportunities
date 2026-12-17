import { useSyncExternalStore } from 'react';
import catalog from './locales/interface.json';
import { serviceCatalog } from './service-catalog';
import { simplifyWords } from './simple-words';
import { safeLocal } from '@/lib/safe-storage';

export const LANGUAGES = [
  { code: 'te', name: 'తెలుగు' }, { code: 'hi', name: 'हिन्दी' },
  { code: 'en', name: 'English' }, { code: 'ta', name: 'தமிழ்' },
  { code: 'kn', name: 'ಕನ್ನಡ' }, { code: 'ml', name: 'മലയാളം' },
  { code: 'mr', name: 'मराठी' }, { code: 'bn', name: 'বাংলা' },
  { code: 'or', name: 'ଓଡ଼ିଆ' }, { code: 'pa', name: 'ਪੰਜਾਬੀ' },
  { code: 'gu', name: 'ગુજરાતી' }, { code: 'ur', name: 'اردو' },
] as const;
export type Language = typeof LANGUAGES[number]['code'];
export const DEFAULT_LANGUAGE: Language = 'te';
export const LANGUAGE_KEY = 'gayatri-language';
let selected: Language = DEFAULT_LANGUAGE;
const listeners = new Set<() => void>();
export function validLanguage(value: unknown): value is Language {
  return LANGUAGES.some(language => language.code === value);
}
export function setLanguage(value: Language) {
  selected = value;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = value;
    // Keep the established layout; Urdu text uses its own natural direction.
    try { safeLocal.setItem(LANGUAGE_KEY, value); } catch { /* Optional persistence. */ }
  }
  listeners.forEach(listener => listener());
}
export function restoreLanguage() {
  try { const value = safeLocal.getItem(LANGUAGE_KEY); if (validLanguage(value)) setLanguage(value); } catch { /* Telugu fallback. */ }
}
export function useLanguage() {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => selected, () => DEFAULT_LANGUAGE);
}
const messages = catalog as Record<string, Partial<Record<Language, string>>>;
const TELUGU = /[\u0C00-\u0C7F]/;
/** Every built-in interface text with its English meaning, for the admin text editor search. */
export function interfaceTexts(): { source: string; en: string }[] {
  return Object.entries(messages).map(([source, entry]) => ({ source, en: entry.en ?? '' }));
}
export function translateText(value: string, language: Language): string {
  const normalized = value.replace(/\s+/g, ' ').trim();
  let result = serviceCatalog[normalized]?.[language] ?? messages[normalized]?.[language];
  if (!result && normalized.includes(' · ')) {
    const parts = normalized.split(' · ');
    const preferred = language === 'te' ? parts[0] : parts[parts.length - 1];
    if (preferred) result = messages[preferred]?.[language];
    // "తేదీ · Date" in English mode: the English half is already written, so show it rather than the Telugu.
    if (!result && language === 'en' && preferred && /[A-Za-z]/.test(preferred) && !TELUGU.test(preferred)) result = preferred;
  }
  if (!result) return simplifyWords(value, language);
  result = simplifyWords(result, language);
  const leading = value.match(/^\s*/)?.[0] ?? '';
  const trailing = value.match(/\s*$/)?.[0] ?? '';
  return `${leading}${result}${trailing}`;
}

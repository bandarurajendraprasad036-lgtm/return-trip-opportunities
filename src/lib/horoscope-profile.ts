import { safeLocal } from '@/lib/safe-storage';
import { HOROSCOPE_WHATSAPP_NUMBER } from '@/lib/horoscope-offer';

export const HOROSCOPE_PROFILE_KEY = 'gayatri_horoscope_profile';
/** Fired on window (e.g. by the rashi popup's ₹30 button) to open the "AI తో జాతకం చెప్పించుకోండి" dialog. */
export const OPEN_HOROSCOPE_EVENT = 'gayatri:open-horoscope';

/**
 * Kept on the member's phone so a second visit goes straight to WhatsApp. `unlocked` only skips the password
 * screen here: the server trusts the WhatsApp number that already unlocked once, never this flag.
 */
export type HoroscopeProfile = {
  unlocked: boolean;
  name: string;
  dob: string;
  time: string;
  place: string;
  rashi: string;
  phone: string;
  question: string;
  /** The last report written for these details: its private link, so it opens again without a new request. */
  reportId?: string | undefined;
  reportKey?: string | undefined;
};

export const EMPTY_PROFILE: HoroscopeProfile = { unlocked: false, name: '', dob: '', time: '', place: '', rashi: '', phone: '', question: '' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KEY = /^[0-9a-f]{32}$/;
export const savedReport = (profile: HoroscopeProfile) =>
  profile.reportId && profile.reportKey && UUID.test(profile.reportId) && KEY.test(profile.reportKey) ? { id: profile.reportId, key: profile.reportKey } : null;

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');

export function loadHoroscopeProfile(): HoroscopeProfile {
  try {
    const raw = JSON.parse(safeLocal.getItem(HOROSCOPE_PROFILE_KEY) ?? '{}') as Record<string, unknown>;
    return {
      unlocked: raw['unlocked'] === true,
      name: text(raw['name'], 80), dob: text(raw['dob'], 10), time: text(raw['time'], 5), place: text(raw['place'], 80),
      rashi: text(raw['rashi'], 40), phone: text(raw['phone'], 14), question: text(raw['question'], 500),
      reportId: text(raw['reportId'], 36) || undefined, reportKey: text(raw['reportKey'], 32) || undefined,
    };
  } catch { return EMPTY_PROFILE; }
}

/** Fired on window after the profile is saved, so the home jathakam buttons stop blinking at once. */
export const HOROSCOPE_SAVED_EVENT = 'gayatri:horoscope-saved';

export function saveHoroscopeProfile(profile: HoroscopeProfile) {
  try {
    safeLocal.setItem(HOROSCOPE_PROFILE_KEY, JSON.stringify(profile));
    window.dispatchEvent(new Event(HOROSCOPE_SAVED_EVENT));
    return true;
  } catch { return false; }
}

/** This phone already paid for (or got) a jathakam report: its private link is saved here. */
export const hasJathakamReport = () => savedReport(loadHoroscopeProfile()) !== null;

export const profileReady = (profile: HoroscopeProfile) => profile.unlocked && !!profile.name.trim() && !!profile.dob && !!profile.phone;

/** DD-MM-YYYY reads naturally in the chat; the webhook understands both this and YYYY-MM-DD. */
const shownDate = (dob: string) => (/^\d{4}-\d{2}-\d{2}$/.test(dob) ? dob.split('-').reverse().join('-') : dob);

export function horoscopeWhatsappText(profile: HoroscopeProfile) {
  const place = [profile.place.trim(), profile.rashi.trim()].filter(Boolean).join(' / ') || '-';
  const question = profile.question.trim();
  return `Hi, నా AI జాతకం రిపోర్ట్ కావాలి:\n` +
    `• పేరు: ${profile.name.trim()}\n` +
    `• పుట్టిన తేదీ: ${shownDate(profile.dob)}\n` +
    `• పుట్టిన సమయం: ${profile.time || '-'}\n` +
    `• ఊరు / రాశి: ${place}\n` +
    `• మొబైల్: ${profile.phone}\n` +
    (question ? `• నా ప్రశ్న: ${question}` : ``);
}

export const horoscopeWhatsappUrl = (profile: HoroscopeProfile) =>
  `https://wa.me/${HOROSCOPE_WHATSAPP_NUMBER}?text=${encodeURIComponent(horoscopeWhatsappText(profile))}`;

/**
 * The jathakam WhatsApp button: Gayatri One's own chat (917995799088), never a share to others, with
 * "నా జాతకం పంపండి" and the details typed. On Send the webhook keeps their number and name and replies with the
 * free 2027 report (the one already written on the site, or a fresh Gemini report from these details).
 */
export const jathakamRequestUrl = (profile: HoroscopeProfile) =>
  `https://wa.me/${HOROSCOPE_WHATSAPP_NUMBER}?text=${encodeURIComponent(`నా జాతకం పంపండి\n${horoscopeWhatsappText(profile)}`)}`;

/** Opens WhatsApp in a new tab; a blocked pop-up falls back to this tab so the member is never left stuck. */
export function openWhatsapp(url: string, pending?: Window | null) {
  if (pending && !pending.closed) { pending.location.href = url; return; }
  const opened = window.open(url, '_blank');
  if (!opened) window.location.assign(url);
}

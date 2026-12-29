import { safeLocal } from '@/lib/safe-storage';

/**
 * The yearly membership this phone knows about. `key` is the membership key from payment, or the private key of one
 * of the member's own reports on that number; the server checks it every time, so this is only a reminder.
 */
export type SavedMembership = { phone: string; key: string; until: string };

const STORAGE_KEY = 'gayatri_horoscope_membership';
const KEY = /^[0-9a-f]{32}$/;
const PHONE = /^[6-9]\d{9}$/;

export function loadMembership(): SavedMembership | null {
  try {
    const raw = JSON.parse(safeLocal.getItem(STORAGE_KEY) ?? 'null') as Partial<SavedMembership> | null;
    if (!raw || !PHONE.test(raw.phone ?? '') || !KEY.test(raw.key ?? '') || !raw.until) return null;
    return { phone: raw.phone!, key: raw.key!, until: raw.until };
  } catch { return null; }
}

export function saveMembership(membership: SavedMembership | null) {
  if (membership) safeLocal.setItem(STORAGE_KEY, JSON.stringify(membership));
  else safeLocal.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event(MEMBERSHIP_CHANGED_EVENT));
}

export const MEMBERSHIP_CHANGED_EVENT = 'gayatri:membership-changed';

export const isRunning = (until: string | null | undefined) => !!until && Date.parse(until) > Date.now();

export const untilLabel = (until: string) =>
  new Date(until).toLocaleDateString('te-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric' });

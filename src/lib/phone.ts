import { safeLocal } from '@/lib/safe-storage';

export function hasValidMobile(phone: string | null | undefined): boolean {
  return /^[6-9]\d{9}$/.test(phone ?? "");
}

const MOBILE_KEY = 'gayatri-mobile';

/** Keeps the member's saved 10-digit number on this device so forms can prefill it; the profile stays the source of truth. */
export function rememberMobile(phone: string) {
  if (hasValidMobile(phone)) safeLocal.setItem(MOBILE_KEY, phone);
}

export function rememberedMobile(): string {
  const phone = safeLocal.getItem(MOBILE_KEY) ?? '';
  return hasValidMobile(phone) ? phone : '';
}

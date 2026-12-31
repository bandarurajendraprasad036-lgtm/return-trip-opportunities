import { safeLocal } from '@/lib/safe-storage';

/** Admin personal / test numbers: never shown or dialled on a member's screen (shown as "Gayatri One Admin"). */
const ADMIN_NUMBERS = new Set(['9030952010', '7995799088', '7032436036']);
export const ADMIN_DISPLAY_NAME = 'Gayatri One Admin · నిర్వాహకులు';
export function isAdminNumber(phone: string | null | undefined): boolean {
  return ADMIN_NUMBERS.has((phone ?? '').replace(/\D/g, '').slice(-10));
}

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

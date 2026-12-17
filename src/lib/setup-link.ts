import { safeLocal } from '@/lib/safe-storage';

const SETUP_PHONE_KEY = 'gayatri-setup-phone';

/** The 10-digit number from a WhatsApp setup link (https://www.gayatrione.com/?setup=9XXXXXXXXX), or null. */
export function setupPhoneFromUrl(search: string) {
  const value = new URLSearchParams(search).get('setup')?.replace(/\D/g, '').slice(-10) ?? '';
  return /^[6-9]\d{9}$/.test(value) ? value : null;
}

/** Remembered so the WhatsApp login box is already filled in; the login code still proves the number. */
export const rememberSetupPhone = (phone: string) => safeLocal.setItem(SETUP_PHONE_KEY, phone);
export const savedSetupPhone = () => safeLocal.getItem(SETUP_PHONE_KEY) ?? '';

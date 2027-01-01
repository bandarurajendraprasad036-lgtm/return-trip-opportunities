import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

export const HOROSCOPE_OFFER_KEY = 'horoscope_offer';
/** The official Authkey number: 24/7 automatic AI horoscope and menu replies. */
export const HOROSCOPE_WHATSAPP_NUMBER = '917995799088';
export const HOROSCOPE_WHATSAPP = `https://wa.me/${HOROSCOPE_WHATSAPP_NUMBER}?text=Hi`;

/** Questions bought with one payment, for one person's chart only. */
export const QUESTIONS_PER_PACK = 5;
/** Quick picks in Admin Settings; any amount can still be typed. */
export const PRICE_PRESETS = [0, 20, 30, 50, 749] as const;

const price = (fallback: number) => z.coerce.number().int().min(0).max(10000).catch(fallback);

/**
 * Admin-set horoscope prices (Admin Settings → AI జాతకం):
 * - `paymentMode` OFF (default): the general 2027 report is free for everyone. ON: it costs `report` (the jaivaasavi
 *   password still makes it free).
 * - Graha doshas & remedies always cost `remedies` (₹20 default) and are never free, not even with the password.
 * - Questions about one chart cost `questions` (₹20) for every QUESTIONS_PER_PACK.
 * `local` / `outside` / `qr` are the old single-price fields, kept only so older saved values still parse.
 */
export const offerSchema = z.object({
  paymentMode: z.boolean().catch(false),
  report: price(30),
  remedies: price(20),
  questions: price(20),
  /** Yearly membership: doshas & remedies, questions, daily panchang and marriage matching for 365 days. */
  yearly: price(30),
  /** The detailed life report, offered after the yearly membership is unlocked. */
  lifeReport: price(199),
  local: price(50),
  outside: price(20),
  qr: z.string().max(1_500_000).catch(''),
});
export type HoroscopeOffer = z.infer<typeof offerSchema>;
export const DEFAULT_OFFER: HoroscopeOffer = { paymentMode: false, report: 30, remedies: 20, questions: 20, yearly: 30, lifeReport: 199, local: 50, outside: 20, qr: '' };

/** The general report's price right now (₹0 while Payment Mode is OFF). */
export const reportPrice = (offer: HoroscopeOffer) => (offer.paymentMode ? offer.report : 0);

export function parseOffer(value: string | null | undefined): HoroscopeOffer {
  try { return offerSchema.parse(JSON.parse(value ?? '{}')); } catch { return DEFAULT_OFFER; }
}

/** Read through the server: visitors cannot read this app_settings key themselves. */
export function useHoroscopeOffer() {
  return useQuery({
    queryKey: ['horoscope-offer'],
    queryFn: async () => {
      const { getHoroscopeOffer } = await import('@/lib/horoscope.functions');
      return offerSchema.parse(await getHoroscopeOffer());
    },
    staleTime: 60_000,
  });
}

/**
 * What a mobile box keeps while the member types: digits only, and once more than 10 are typed the leading
 * 0 / 91 / +91 / 0091 is dropped. "09876543210", "+91 98765 43210" and "919876543210" all become "9876543210".
 */
export function typedMobile(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 14);
  if (digits.length <= 10) return digits;
  return digits.replace(/^(?:00)?(?:91)?0?/, '').slice(0, 10);
}

/** A valid 10-digit Indian mobile from any of those forms, or null. */
export const indianMobile = (value: string) => {
  const digits = typedMobile(value);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
};

/** wa.me link that opens that number's WhatsApp chat (91 + the 10 digits) with the text ready. */
export const whatsappChatLink = (mobile: string, text: string) => `https://wa.me/91${mobile}?text=${encodeURIComponent(text)}`;

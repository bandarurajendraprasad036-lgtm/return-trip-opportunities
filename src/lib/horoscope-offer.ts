import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';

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
  local: price(50),
  outside: price(20),
  qr: z.string().max(1_500_000).catch(''),
});
export type HoroscopeOffer = z.infer<typeof offerSchema>;
export const DEFAULT_OFFER: HoroscopeOffer = { paymentMode: false, report: 30, remedies: 20, questions: 20, local: 50, outside: 20, qr: '' };

/** The general report's price right now (₹0 while Payment Mode is OFF). */
export const reportPrice = (offer: HoroscopeOffer) => (offer.paymentMode ? offer.report : 0);

export function parseOffer(value: string | null | undefined): HoroscopeOffer {
  try { return offerSchema.parse(JSON.parse(value ?? '{}')); } catch { return DEFAULT_OFFER; }
}

export function useHoroscopeOffer() {
  return useQuery({
    queryKey: ['horoscope-offer'],
    queryFn: async () => {
      const r = await supabase.from('app_settings').select('value').eq('key', HOROSCOPE_OFFER_KEY).maybeSingle();
      if (r.error) throw r.error;
      return parseOffer(r.data?.value);
    },
    staleTime: 60_000,
  });
}

export const indianMobile = (value: string) => {
  const digits = value.replace(/\D/g, '').replace(/^(?:91)?0?(?=[6-9]\d{9}$)/, '');
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
};

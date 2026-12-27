import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';

export const HOROSCOPE_OFFER_KEY = 'horoscope_offer';
/** The official Authkey number: 24/7 automatic AI horoscope and menu replies, so the admin's own 7032436036 stays free. */
export const HOROSCOPE_WHATSAPP_NUMBER = '917995799088';
export const HOROSCOPE_WHATSAPP = `https://wa.me/${HOROSCOPE_WHATSAPP_NUMBER}?text=Hi`;

/** Admin-set prices: ₹50 shown by default, ₹20 for the outside-town offer, ₹30 for the optional full remedies; optional QR image. */
export const offerSchema = z.object({
  local: z.coerce.number().int().min(0).max(10000).catch(50),
  outside: z.coerce.number().int().min(0).max(10000).catch(20),
  remedies: z.coerce.number().int().min(0).max(10000).catch(30),
  qr: z.string().max(1_500_000).catch(''),
});
export type HoroscopeOffer = z.infer<typeof offerSchema>;
export const DEFAULT_OFFER: HoroscopeOffer = { local: 50, outside: 20, remedies: 30, qr: '' };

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

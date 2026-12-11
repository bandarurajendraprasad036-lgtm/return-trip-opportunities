import { createServerFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { areaFromNominatim, type NominatimReverse } from './current-area';

// OpenStreetMap's public Nominatim service: free, no key; its policy requires an identifying User-Agent.
const NOMINATIM_REVERSE = 'https://nominatim.openstreetmap.org/reverse';
const USER_AGENT = 'GayatriOne/1.0 (+https://gayatrione.com)';

export const resolveCurrentArea = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
  }).strict().parse(input))
  .handler(async ({ data }) => {
    setResponseHeader('Cache-Control', 'no-store');
    const url = new URL(NOMINATIM_REVERSE);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('lat', data.latitude.toFixed(5));
    url.searchParams.set('lon', data.longitude.toFixed(5));
    url.searchParams.set('zoom', '16');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('accept-language', 'te,en');
    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Referer: 'https://gayatrione.com' },
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      console.error(`Area lookup failed [${response.status}]`);
      throw new Error(`ప్రాంతం సేవ వివరాలు రాలేదు (${response.status}) · Area lookup failed`);
    }
    return areaFromNominatim(await response.json() as NominatimReverse);
  });

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * The full 2027 phalalu as one WhatsApp message (panchangam numbers, forecast, ₹30 offer), for sharing from the
 * visitor's own WhatsApp: free, unlimited, no Authkey. Read-only and public: each rashi's text is written once and
 * then served from the saved copy.
 */
export const getRashiShareText = createServerFn({ method: 'GET' })
  .inputValidator((input: unknown) => z.object({ rashi: z.number().int().min(0).max(11) }).parse(input))
  .handler(async ({ data }) => {
    const db = (await import('@/integrations/supabase/client.server')).supabaseAdmin as unknown as SupabaseClient;
    const { rashiForecast, rashiForecastMessage } = await import('../../api/_rashi');
    const { withPromo } = await import('../../api/_rashi-names');
    return { text: withPromo(rashiForecastMessage(data.rashi, await rashiForecast(db, data.rashi, 'te'))) };
  });

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { indianMobile } from '@/lib/horoscope-offer';

/** A message the app starts must be an approved template, whose text variable is one line of about 900 characters. */
const TEMPLATE_TEXT_MAX = 880;

/**
 * The full 2027 phalalu as one WhatsApp message, for sharing from the visitor's own WhatsApp (free, unlimited).
 * Read-only and public: each rashi's text is written once and then served from the saved copy.
 */
export const getRashiShareText = createServerFn({ method: 'GET' })
  .inputValidator((input: unknown) => z.object({ rashi: z.number().int().min(0).max(11) }).parse(input))
  .handler(async ({ data }) => {
    const db = (await import('@/integrations/supabase/client.server')).supabaseAdmin as unknown as SupabaseClient;
    const { rashiForecast, rashiForecastMessage } = await import('../../api/_rashi');
    return { text: rashiForecastMessage(data.rashi, await rashiForecast(db, data.rashi, 'te')) };
  });

/**
 * Home search bar, "someone else's number": the chosen rashi's 2027 phalalu to that WhatsApp number. (For their own
 * number the member taps the WhatsApp button instead, and the full forecast comes back in that chat.) Unlimited sends;
 * never sent to a number that opted out.
 */
export const sendRashiForecast = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({ rashi: z.number().int().min(0).max(11), phone: z.string().max(20), language: z.string().regex(/^[a-z]{2}$/).default('te') }).parse(input))
  .handler(async ({ data }) => {
    const phone = indianMobile(data.phone);
    if (!phone) throw new Error('6, 7, 8 లేదా 9 తో మొదలయ్యే 10 అంకెల WhatsApp నంబర్ ఇవ్వండి · Enter a valid 10-digit WhatsApp number');
    const db = (await import('@/integrations/supabase/client.server')).supabaseAdmin as unknown as SupabaseClient;
    const { RASHI_YEAR, rashiForecast, rashiLabel } = await import('../../api/_rashi');

    // No daily or hourly cap (owner's choice): anyone, including the admin, may send any rashi to any number again
    // and again. A number that replied STOP is still never messaged.
    const optedOut = await db.from('whatsapp_opt_outs').select('phone').eq('phone', phone).maybeSingle();
    if (optedOut.data) throw new Error('ఈ నంబర్ WhatsApp మెసేజ్‌లు వద్దని చెప్పింది · This number has opted out');

    const language = data.language === 'te' ? 'te' : 'en';
    let forecast: string;
    try { forecast = await rashiForecast(db, data.rashi, language); }
    catch (error) {
      console.error('[rashi] forecast failed', error instanceof Error ? error.message : error);
      throw new Error('రాశి ఫలాలు తయారు కావడంలో ఆలస్యం. మళ్ళీ ప్రయత్నించండి · Please try again');
    }
    const label = rashiLabel(data.rashi);
    const oneLine = forecast.replace(/\s*\n+\s*/g, ' | ').replace(/(\|\s*)+/g, '| ');
    const head = `🔔 గాయత్రి వన్ · ${label} ${RASHI_YEAR} రాశి ఫలాలు | `;
    const tail = ` | పూర్తి ఫలాలు: WhatsApp లో "${RASHI_YEAR} ${label} ఫలాలు కావాలి" అని ఈ నంబర్‌కే పంపండి · gayatrione.com`;
    const room = TEMPLATE_TEXT_MAX - head.length - tail.length;
    const body = oneLine.length > room ? `${oneLine.slice(0, room - 1).replace(/\s+\S*$/, '')}…` : oneLine;
    const { sendNotice } = await import('../../api/_whatsapp-config');
    const sent = await sendNotice(db, phone, `${head}${body}${tail}`);
    await db.from('rashi_forecast_sends').insert({ phone, rashi: data.rashi, ok: sent.ok });
    if (!sent.ok) {
      console.error('[rashi] WhatsApp not sent', sent.error);
      throw new Error('ఇప్పుడు ఆటోమేటిక్‌గా పంపలేకపోయాం. కింది ఆకుపచ్చ బటన్‌తో మీ WhatsApp నుండి నేరుగా ఉచితంగా పంపండి · Could not send automatically');
    }
    return { rashi: label, phone };
  });

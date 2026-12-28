import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { indianMobile } from '@/lib/horoscope-offer';
import { rashiLabel } from '@/lib/rashi-search';

const YEAR = 2027;
const PER_PHONE_PER_DAY = 3;
const SITE_PER_HOUR = 300;
const RASHI_EN = ['Mesha (Aries)', 'Vrishabha (Taurus)', 'Mithuna (Gemini)', 'Karkataka (Cancer)', 'Simha (Leo)', 'Kanya (Virgo)', 'Tula (Libra)', 'Vrishchika (Scorpio)', 'Dhanu (Sagittarius)', 'Makara (Capricorn)', 'Kumbha (Aquarius)', 'Meena (Pisces)'];

/**
 * One rashi's 2027 phalalu, written once per language and kept (every member of that rashi gets the same text).
 * Short enough for the one-line WhatsApp template variable (about 900 characters).
 */
async function forecastFor(db: SupabaseClient, rashi: number, language: 'te' | 'en') {
  const saved = await db.from('rashi_forecasts').select('forecast').eq('year', YEAR).eq('rashi', rashi).eq('language', language).maybeSingle();
  if (saved.data?.forecast) return saved.data.forecast as string;
  const [{ generateText }, { grahaSigns }, { HOROSCOPE_MODEL }] = await Promise.all([import('ai'), import('@/lib/panchang'), import('../../api/_horoscope')]);
  const slow = grahaSigns(new Date(`${YEAR}-07-01T06:00:00+05:30`)).filter(g => ['Saturn', 'Jupiter', 'Rahu', 'Ketu'].includes(g.en)).map(g => `${g.en} in ${g.rashiEn}`).join(', ');
  const result = await generateText({
    model: HOROSCOPE_MODEL,
    instructions: `You are a kind Vedic astrologer for "Gayatri One". Write the ${YEAR} rashi phalalu for ${RASHI_EN[rashi]} Moon sign in simple, everyday ${language === 'te' ? 'Telugu' : 'English'}.
Use the slow grahas given. One short line each for: work or job, business, money, family, marriage, health (gentle, no medical advice), and the 2 best months of ${YEAR}.
Warm and hopeful; never frighten; no remedies, poojas, mantras or gemstones; no prices. Plain text, no markdown, ordinary digits 0-9.
Write it as one paragraph of short sentences separated by " | " (no line breaks). Keep it under 650 characters.`,
    prompt: `Moon sign: ${RASHI_EN[rashi]}\nSlow grahas in mid-${YEAR} (sidereal): ${slow}`,
  });
  const forecast = result.text.replace(/\s*\n+\s*/g, ' | ').trim().slice(0, 700);
  if (!forecast) throw new Error('EMPTY_FORECAST');
  await db.from('rashi_forecasts').upsert({ year: YEAR, rashi, language, forecast }, { onConflict: 'year,rashi,language' });
  return forecast;
}

/**
 * Home search bar: the chosen rashi's 2027 phalalu to a WhatsApp number (the member's own, or someone they are asking
 * for). Open to guests, so it is rate-limited per number and site-wide, and never sent to a number that opted out.
 */
export const sendRashiForecast = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({ rashi: z.number().int().min(0).max(11), phone: z.string().max(20), language: z.string().regex(/^[a-z]{2}$/).default('te') }).parse(input))
  .handler(async ({ data }) => {
    const phone = indianMobile(data.phone);
    if (!phone) throw new Error('6, 7, 8 లేదా 9 తో మొదలయ్యే 10 అంకెల WhatsApp నంబర్ ఇవ్వండి · Enter a valid 10-digit WhatsApp number');
    const db = (await import('@/integrations/supabase/client.server')).supabaseAdmin as unknown as SupabaseClient;

    const optedOut = await db.from('whatsapp_opt_outs').select('phone').eq('phone', phone).maybeSingle();
    if (optedOut.data) throw new Error('ఈ నంబర్ WhatsApp మెసేజ్‌లు వద్దని చెప్పింది · This number has opted out');
    const day = await db.from('rashi_forecast_sends').select('id', { count: 'exact', head: true }).eq('phone', phone).gt('created_at', new Date(Date.now() - 86_400_000).toISOString());
    if (day.error) throw new Error('ఇప్పుడు కాలేదు, మళ్ళీ ప్రయత్నించండి · Please try again');
    if ((day.count ?? 0) >= PER_PHONE_PER_DAY) throw new Error('ఈ నంబర్‌కు ఈరోజు రాశి ఫలాలు పూర్తయ్యాయి. రేపు మళ్ళీ · Daily limit reached');
    const hour = await db.from('rashi_forecast_sends').select('id', { count: 'exact', head: true }).gt('created_at', new Date(Date.now() - 3_600_000).toISOString());
    if (hour.error || (hour.count ?? 0) >= SITE_PER_HOUR) throw new Error('ఇప్పుడు చాలా మంది అడుగుతున్నారు. కొద్దిసేపటి తర్వాత · Busy, try again soon');

    const language = data.language === 'te' ? 'te' : 'en';
    let forecast: string;
    try { forecast = await forecastFor(db, data.rashi, language); }
    catch (error) {
      console.error('[rashi] forecast failed', error instanceof Error ? error.message : error);
      throw new Error('రాశి ఫలాలు తయారు కావడంలో ఆలస్యం. మళ్ళీ ప్రయత్నించండి · Please try again');
    }
    const { sendNotice } = await import('../../api/_whatsapp-config');
    const label = rashiLabel(data.rashi);
    const sent = await sendNotice(db, phone, `🔔 గాయత్రి వన్ · ${label} ${YEAR} రాశి ఫలాలు | ${forecast} | మీ పుట్టిన తేదీతో పూర్తి ${YEAR} జాతకం ఉచితం: gayatrione.com`);
    await db.from('rashi_forecast_sends').insert({ phone, rashi: data.rashi, ok: sent.ok });
    if (!sent.ok) {
      console.error('[rashi] WhatsApp not sent', sent.error);
      throw new Error('WhatsApp కు పంపలేకపోయాం. కొద్దిసేపటి తర్వాత మళ్ళీ ప్రయత్నించండి · Could not send to WhatsApp');
    }
    return { rashi: label, phone };
  });

import type { SupabaseClient } from '@supabase/supabase-js';
import { generateText } from 'ai';
import { grahaSigns } from './_panchang.js';
import { HOROSCOPE_OPTIONS, horoscopeModel, whatsappChunks } from './_horoscope.js';
import { RASHI_PANCHANGAM, RASHI_YEAR, SAMVATSARA, panchangamLine, parseRashiRequest, rashiLabel } from './_rashi-names.js';

export { JATHAKAM_OFFER, RASHI_LABELS, RASHI_PANCHANGAM, RASHI_YEAR, findRashi, panchangamLine, parseRashiRequest, rashiLabel, rashiRequestText } from './_rashi-names.js';
const RASHI_EN = ['Mesha (Aries)', 'Vrishabha (Taurus)', 'Mithuna (Gemini)', 'Karkataka (Cancer)', 'Simha (Leo)', 'Kanya (Virgo)', 'Tula (Libra)', 'Vrishchika (Scorpio)', 'Dhanu (Sagittarius)', 'Makara (Capricorn)', 'Kumbha (Aquarius)', 'Meena (Pisces)'];

/**
 * One rashi's full 2027 phalalu, written once per language and kept: every member of that rashi gets the same text.
 * Income and expenditure are described in words: invented panchangam numbers would not match the member's own panchangam.
 */
export async function rashiForecast(db: SupabaseClient, rashi: number, language: 'te' | 'en') {
  const saved = await db.from('rashi_forecasts').select('forecast').eq('year', RASHI_YEAR).eq('rashi', rashi).eq('language', language).maybeSingle();
  if (saved.data?.forecast) return saved.data.forecast as string;
  const slow = grahaSigns(new Date(`${RASHI_YEAR}-07-01T06:00:00+05:30`)).filter(g => ['Saturn', 'Jupiter', 'Rahu', 'Ketu'].includes(g.en)).map(g => `${g.en} in ${g.rashiEn}`).join(', ');
  const name = language === 'te' ? 'Telugu' : 'English';
  const p = RASHI_PANCHANGAM[rashi]!;
  const result = await generateText({
    model: horoscopeModel(),
    providerOptions: HOROSCOPE_OPTIONS,
    instructions: `You are a kind Vedic astrologer for "Gayatri One". Write the complete ${RASHI_YEAR} rashi phalalu for the ${RASHI_EN[rashi]} Moon sign in simple, everyday ${name} that a village elder can read.
Follow Drik Siddhanta positions, Lahiri (Chitra Paksha) ayanamsa and Brihat Parashara Hora Shastra. Use the slow grahas given.
This year's Telugu panchangam numbers for this rashi (shown to the reader separately, above your text): ఆదాయం ${p.aadayam}, వ్యయం ${p.vyayam}, రాజపూజ్యం ${p.rajapujyam}, అవమానం ${p.avamanam}. Your words must agree with them; do not print other numbers for these.
Short lines starting with "•", under these headings in ${name}:
1) ${RASHI_YEAR} overall (2-3 lines).
2) Income (ఆదాయం) and expenditure (వ్యయం): what ఆదాయం ${p.aadayam} / వ్యయం ${p.vyayam} means this year, in words (more income than expense, balanced, or expenses to watch).
3) Work or job, business, money and savings.
4) Family, marriage and children.
5) Health (gentle, no medical advice), education and travel.
6) The 3 best months of ${RASHI_YEAR} and 1 month to go carefully.
Warm and hopeful; never frighten; no remedies, poojas, mantras or gemstones; no prices. Plain text, no markdown symbols like * or #, ordinary digits 0-9.
Keep it under 1,800 characters (it is shared as one WhatsApp message).`,
    prompt: `Moon sign: ${RASHI_EN[rashi]}\nSlow grahas in mid-${RASHI_YEAR} (sidereal): ${slow}`,
  });
  const forecast = result.text.trim().slice(0, 3000);
  if (!forecast) throw new Error('EMPTY_FORECAST');
  await db.from('rashi_forecasts').upsert({ year: RASHI_YEAR, rashi, language, forecast }, { onConflict: 'year,rashi,language' });
  return forecast;
}

export const RASHI_SHARE_LINE = `👨‍👩‍👧‍👦 మీ కుటుంబ సభ్యులు & మిత్రుల ${RASHI_YEAR} రాశి ఫలాల కోసం ఇక్కడ క్లిక్ చేయండి: https://gayatrione.com`;

/** The full message shared from WhatsApp: exact panchangam numbers, the forecast and the family link (no ₹30 offer). */
export const rashiForecastMessage = (rashi: number, forecast: string) =>
  `🔔 గాయత్రి వన్ · ${rashiLabel(rashi)} ${RASHI_YEAR} రాశి ఫలాలు\n🙏 ${SAMVATSARA}\n\n${panchangamLine(rashi)}\n\n${forecast}\n\n${RASHI_SHARE_LINE}`;

/** Sent right after the forecast, while the member's 24-hour WhatsApp window is open. */
export const FREE_SERVICES_MESSAGE = `🙏 గాయత్రి వన్ లో మీకోసం మరిన్ని ఉచిత సేవలు:

🔮 AI పూర్తి ${RASHI_YEAR} జాతకం: మీ పుట్టిన తేదీ, సమయం, ఊరుతో
💍 పెళ్లి బయోడేటా & 💼 జాబ్ బయోడేటా: నిమిషాల్లో తయారు
👷 100% ఫ్రీ జాబ్స్: మీ ఊరి దగ్గర పనులు & పనివారు
🚚 వెహికల్ బుకింగ్: రిటర్న్ ట్రిప్ వాహనాలు

👉 అన్నీ ఉచితం: https://gayatrione.com`;

/**
 * WhatsApp rashi request in any form ("2027 ధనస్సు రాశి ఫలాలు కావాలి", "ధనస్సు రాశి", "Leo") → the full 2027
 * forecast back in the chat, then the free services. No daily cap: the same number may ask again and again, at once.
 * Returns false when the message is not a rashi request.
 */
export async function handleRashiRequest(db: SupabaseClient, mobile: string, text: string, reply: (text: string) => Promise<void>) {
  const rashi = parseRashiRequest(text);
  if (rashi === null) return false;
  try {
    const forecast = await rashiForecast(db, rashi, 'te');
    for (const chunk of whatsappChunks(rashiForecastMessage(rashi, forecast))) await reply(chunk);
    await reply(FREE_SERVICES_MESSAGE);
    // Kept for the admin's counts only; a failed log never stops a reply.
    await db.from('rashi_forecast_sends').insert({ phone: mobile, rashi, ok: true }).then(() => undefined, () => undefined);
  } catch (error) {
    console.error('[rashi] WhatsApp forecast failed', error instanceof Error ? error.message : error);
    await reply('క్షమించండి 🙏 రాశి ఫలాలు తయారు కావడంలో ఆలస్యం. కొద్ది నిమిషాల తర్వాత అదే మెసేజ్ మళ్ళీ పంపండి.').catch(() => undefined);
  }
  return true;
}

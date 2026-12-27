import type { SupabaseClient } from '@supabase/supabase-js';
import { generateText } from 'ai';
import { NAKSHATRA_NAMES_EN, RASHI_NAMES_EN, grahaSigns, nakshatraIndex, panchangFor, rashiIndex, tithiIndex, tithiLabel } from './_panchang.js';

export const HOROSCOPE_MODEL = 'openai/gpt-6-astra';
/** A request waits this long for the member's "Hi" on WhatsApp. */
export const HOROSCOPE_WAIT_HOURS = 72;
const MAX_ATTEMPTS = 3;
const WHATSAPP_CHUNK = 3500;

const LANGUAGE_NAMES: Record<string, string> = {
  te: 'Telugu', hi: 'Hindi', en: 'English', ta: 'Tamil', kn: 'Kannada', ml: 'Malayalam', mr: 'Marathi', bn: 'Bengali', or: 'Odia', pa: 'Punjabi', gu: 'Gujarati', ur: 'Urdu',
};

export type HoroscopeRequest = {
  id: string; full_name: string; birth_date: string; birth_time: string | null; birth_place: string | null; rashi: string | null; language: string;
};

/** Computed facts the report is written from, so the AI interprets a real chart instead of guessing one. */
export function chartFacts(request: HoroscopeRequest, today: string) {
  const birth = new Date(`${request.birth_date}T${request.birth_time ?? '12:00'}:00+05:30`);
  const birthTithi = tithiLabel(tithiIndex(birth));
  const now = panchangFor(today);
  const transit = grahaSigns(now.sunrise);
  return [
    `Name: ${request.full_name}`,
    `Birth: ${request.birth_date} ${request.birth_time ? `${request.birth_time} IST` : '(time not given; Moon sign may be off by one if the Moon changed sign that day)'}${request.birth_place ? `, ${request.birth_place}` : ''}`,
    request.rashi ? `Rashi the member says they have: ${request.rashi} (prefer this over the computed Moon sign if they differ)` : '',
    `Computed Janma Rashi (Moon sign, Lahiri sidereal): ${RASHI_NAMES_EN[rashiIndex(birth)]}`,
    `Computed Janma Nakshatra: ${NAKSHATRA_NAMES_EN[nakshatraIndex(birth)]}`,
    `Birth tithi: ${birthTithi.pakshaEn} ${birthTithi.en}`,
    `Grahas at birth (sidereal signs): ${grahaSigns(birth).map(g => `${g.en} in ${g.rashiEn}`).join(', ')}`,
    `Today (${today}): ${now.tithi.pakshaEn} ${now.tithi.en}, nakshatra ${now.nakshatra.en}, Moon in ${now.rashi.en}`,
    `Current transits (sidereal signs): ${transit.map(g => `${g.en} in ${g.rashiEn}`).join(', ')}`,
  ].filter(Boolean).join('\n');
}

export function horoscopeInstructions(language: string) {
  const name = LANGUAGE_NAMES[language] ?? 'Telugu';
  return `You are a kind, experienced Vedic astrologer writing a personal horoscope message for a WhatsApp chat on behalf of "Gayatri One".
Write ONLY in simple, everyday ${name} that a village elder can read easily. Use short lines and plain words.
Use the computed chart facts given to you; do not invent birth details.
Structure (use these three headings in ${name}, each with short bullet lines starting with "•"):
1) Today's and this week's Rashi phalalu (predictions) for their Moon sign, based on today's transits.
2) Graha doshas, only if the chart facts actually suggest one (for example Kuja dosha counted from the Moon, Shani sade sati from current Saturn transit, Rahu-Ketu placements). If none clearly apply, say so plainly and kindly.
3) Simple spiritual remedies: free, positive, devotional suggestions such as Abhishekam to Lord Shiva, Navagraha pradakshina, lighting a lamp, chanting a short mantra, feeding the poor or animals, charity. Never suggest expensive rituals, gemstones, paid poojas or anything that costs much money.
Rules: be warm and hopeful; never frighten; never predict death, illness, accidents, divorce or exact money amounts; no medical, legal or financial instructions.
Start with a greeting using their name. End with one line saying this is for faith and guidance, and big decisions should be taken with elders and experts.
Keep the whole message under 2,500 characters. Plain text only: no markdown symbols like * or #. Write numbers and dates with ordinary digits 0-9, never script numerals.`;
}

export async function writeHoroscope(request: HoroscopeRequest, today: string) {
  const result = await generateText({
    model: HOROSCOPE_MODEL,
    instructions: horoscopeInstructions(request.language),
    prompt: chartFacts(request, today),
  });
  const text = result.text.trim();
  if (!text) throw new Error('EMPTY_HOROSCOPE');
  return `🔔 గాయత్రి వన్ · AI జాతకం\n\n${text}`;
}

/** WhatsApp caps a message near 4,096 characters; split at paragraph or line breaks. */
export function whatsappChunks(text: string, size = WHATSAPP_CHUNK) {
  const chunks: string[] = [];
  let rest = text.trim();
  while (rest.length > size) {
    const window = rest.slice(0, size);
    const cut = Math.max(window.lastIndexOf('\n\n'), window.lastIndexOf('\n'));
    const at = cut > size / 2 ? cut : size;
    chunks.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

const istDay = (now: Date) => new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);

/**
 * The member's "Hi" after the horoscope form: claims their newest waiting request, writes the report and replies
 * with it. Returns false when there is nothing waiting, so the normal WhatsApp menu answers instead.
 */
export async function deliverWaitingHoroscope(db: SupabaseClient, mobile: string, reply: (text: string) => Promise<void>, now = new Date()) {
  const since = new Date(now.getTime() - HOROSCOPE_WAIT_HOURS * 3_600_000).toISOString();
  const waiting = await db.from('horoscope_requests').select('id,full_name,birth_date,birth_time,birth_place,rashi,language,attempts')
    .eq('phone', mobile).in('status', ['waiting_hi', 'failed']).lt('attempts', MAX_ATTEMPTS).gt('created_at', since)
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (waiting.error) throw waiting.error;
  if (!waiting.data) return false;
  const request = waiting.data as HoroscopeRequest & { attempts: number };
  // The conditional update is the lock: a retried webhook delivery never writes or sends twice.
  const claimed = await db.from('horoscope_requests').update({ status: 'sending', attempts: request.attempts + 1 })
    .eq('id', request.id).in('status', ['waiting_hi', 'failed']).select('id');
  if (claimed.error) throw claimed.error;
  if (!claimed.data?.length) return true;
  try {
    const report = await writeHoroscope(request, istDay(now));
    for (const chunk of whatsappChunks(report)) await reply(chunk);
    const saved = await db.from('horoscope_requests').update({ status: 'sent', report, sent_at: new Date().toISOString() }).eq('id', request.id);
    if (saved.error) throw saved.error;
  } catch (error) {
    console.error('[horoscope] delivery failed', error instanceof Error ? error.message : error);
    await db.from('horoscope_requests').update({ status: 'failed' }).eq('id', request.id);
    await reply('క్షమించండి 🙏 మీ జాతకం తయారు చేయడంలో చిన్న ఆలస్యం జరిగింది. కొద్ది నిమిషాల తర్వాత మళ్ళీ "Hi" అని పంపండి.');
  }
  return true;
}

import type { SupabaseClient } from '@supabase/supabase-js';
import { generateText } from 'ai';
import { NAKSHATRA_NAMES_EN, RASHI_NAMES_EN, grahaSigns, nakshatraIndex, panchangFor, rashiIndex, tithiIndex, tithiLabel } from './_panchang.js';

export const HOROSCOPE_MODEL = 'openai/gpt-6-astra';
/** A request waits this long for the member's WhatsApp message. */
export const HOROSCOPE_WAIT_HOURS = 72;
/** After the report, free-text messages within this window are follow-up questions to the astrologer. */
export const FOLLOWUP_HOURS = 48;
/** The ₹ remedies offer stays open this long for a payment screenshot. */
export const REMEDIES_OPEN_DAYS = 7;
const MAX_FOLLOWUPS = 20;
const MAX_ATTEMPTS = 3;
const DAILY_LIMIT_PER_PHONE = 3;
const WHATSAPP_CHUNK = 3500;
const SITE = 'https://gayatrione.com';
const PAYMENT_UPI = 'bandarurajendraprasad036@oksbi';
const OFFER_KEY = 'horoscope_offer';
const DEFAULT_REMEDIES_PRICE = 30;
const REPORT_HEADER = 'AI జాతకం రిపోర్ట్ కావాలి';

const LANGUAGE_NAMES: Record<string, string> = {
  te: 'Telugu', hi: 'Hindi', en: 'English', ta: 'Tamil', kn: 'Kannada', ml: 'Malayalam', mr: 'Marathi', bn: 'Bengali', or: 'Odia', pa: 'Punjabi', gu: 'Gujarati', ur: 'Urdu',
};

export type HoroscopeRequest = {
  id: string; full_name: string; birth_date: string; birth_time: string | null; birth_place: string | null; rashi: string | null; language: string;
  question?: string | null;
};
type Send = (text: string) => Promise<void>;

// Nakshatras in order (Ashwini = 0 … Revati = 26), as in every Telugu panchangam.
const GANA = ['Deva', 'Manushya', 'Rakshasa', 'Manushya', 'Deva', 'Manushya', 'Deva', 'Deva', 'Rakshasa', 'Rakshasa', 'Manushya', 'Manushya', 'Deva', 'Rakshasa',
  'Deva', 'Rakshasa', 'Deva', 'Rakshasa', 'Rakshasa', 'Manushya', 'Manushya', 'Deva', 'Rakshasa', 'Rakshasa', 'Manushya', 'Manushya', 'Deva'] as const;
const NADI = ['Adi', 'Madhya', 'Antya', 'Antya', 'Madhya', 'Adi', 'Adi', 'Madhya', 'Antya', 'Antya', 'Madhya', 'Adi', 'Adi', 'Madhya',
  'Antya', 'Antya', 'Madhya', 'Adi', 'Adi', 'Madhya', 'Antya', 'Antya', 'Madhya', 'Adi', 'Adi', 'Madhya', 'Antya'] as const;

export const ganaOf = (nakshatra: number) => GANA[nakshatra] ?? 'Manushya';
export const nadiOf = (nakshatra: number) => NADI[nakshatra] ?? 'Madhya';

const GANA_MATCH: Record<(typeof GANA)[number], string> = {
  Deva: 'best with Deva, good with Manushya, traditionally avoided with Rakshasa',
  Manushya: 'best with Manushya, good with Deva, traditionally avoided with Rakshasa',
  Rakshasa: 'best with Rakshasa; Deva and Manushya are traditionally avoided unless other kootas are strong',
};

/** Computed facts the report is written from, so the AI interprets a real chart instead of guessing one. */
export function chartFacts(request: HoroscopeRequest, today: string) {
  const birth = new Date(`${request.birth_date}T${request.birth_time ?? '12:00'}:00+05:30`);
  const nakshatra = nakshatraIndex(birth);
  // Without a birth time the Moon may change nakshatra during that day.
  const dayStart = nakshatraIndex(new Date(`${request.birth_date}T00:00:00+05:30`));
  const dayEnd = nakshatraIndex(new Date(`${request.birth_date}T23:59:00+05:30`));
  const unsure = !request.birth_time && dayStart !== dayEnd;
  const gana = ganaOf(nakshatra);
  const birthTithi = tithiLabel(tithiIndex(birth));
  const now = panchangFor(today);
  const transit = grahaSigns(now.sunrise);
  return [
    `Name: ${request.full_name}`,
    `Birth: ${request.birth_date} ${request.birth_time ? `${request.birth_time} IST` : '(time not given)'}${request.birth_place ? `, ${request.birth_place}` : ''}`,
    request.rashi ? `Rashi the member says they have: ${request.rashi} (prefer this over the computed Moon sign if they differ)` : '',
    `Computed Janma Rashi (Moon sign, Lahiri sidereal): ${RASHI_NAMES_EN[rashiIndex(birth)]}`,
    `Computed Janma Nakshatra: ${NAKSHATRA_NAMES_EN[nakshatra]}${unsure ? ` (birth time unknown: it is ${NAKSHATRA_NAMES_EN[dayStart]} or ${NAKSHATRA_NAMES_EN[dayEnd]} that day; say so gently and ask for the birth time for certainty)` : ''}`,
    `Gana (from nakshatra): ${gana}. Marriage Gana matching: ${GANA_MATCH[gana]}.`,
    `Nadi (from nakshatra): ${nadiOf(nakshatra)}. Same Nadi in both partners is traditionally Nadi dosha; different Nadis are good.`,
    `Birth tithi: ${birthTithi.pakshaEn} ${birthTithi.en}`,
    `Grahas at birth (sidereal signs): ${grahaSigns(birth).map(g => `${g.en} in ${g.rashiEn}`).join(', ')}`,
    `Today (${today}): ${now.tithi.pakshaEn} ${now.tithi.en}, nakshatra ${now.nakshatra.en}, Moon in ${now.rashi.en}`,
    `Current transits (sidereal signs): ${transit.map(g => `${g.en} in ${g.rashiEn}`).join(', ')}`,
    request.question?.trim() ? `The member's own question: ${request.question.trim()}` : '',
  ].filter(Boolean).join('\n');
}

const plainRules = (name: string) => `Write ONLY in simple, everyday ${name} that a village elder can read easily. Short lines, plain words.
Be warm and hopeful; never frighten; never predict death, illness, accidents, divorce or exact money amounts; no medical, legal or financial instructions.
Plain text only: no markdown symbols like * or #. Write numbers and dates with ordinary digits 0-9, never script numerals.`;

export function horoscopeInstructions(language: string) {
  const name = LANGUAGE_NAMES[language] ?? 'Telugu';
  return `You are a kind, experienced Vedic astrologer writing a personal horoscope message for a WhatsApp chat on behalf of "Gayatri One".
${plainRules(name)}
Use only the computed chart facts given to you; do not invent birth details.
Start with a greeting using their name. Then these sections, each with a heading in ${name} and short bullet lines starting with "•":
1) Janma nakshatra, rashi, gana and nadi: state them, and explain Gana matching for marriage (which ganas match well) and what their Nadi means for matching.
2) Today's and this week's rashi phalalu for their Moon sign, from today's transits.
3) A gentle note on one mild graha influence: pick the single influence the facts most support (for example Shani's transit counted from the Moon sign, the Rahu-Ketu axis, or Kuja's placement from the Moon). Call it mild and passing, say it is common and nothing to fear. Do NOT give any remedies here.
4) Only if the member asked their own question: answer it kindly from their chart, in 3-5 lines.
Do not mention prices, payments or remedies; that offer is added after your text.
Keep everything under 2,200 characters.
After the message, on the very last line, write exactly: INFLUENCE: <one short English phrase naming that mild influence, under 120 characters>`;
}

export function remediesInstructions(language: string) {
  const name = LANGUAGE_NAMES[language] ?? 'Telugu';
  return `You are a kind, experienced Vedic astrologer on WhatsApp for "Gayatri One". The member has asked for the full remedies for the mild graha influence named in the facts.
${plainRules(name)}
Give a complete, practical A-to-Z plan in ${name}, with headings and "•" lines:
• Which weekday and which tithi or nakshatra in the coming weeks is best to start (use the facts given).
• Which temple to visit (for example Lord Shiva on Mondays for Abhishekam, Navagraha temple for pradakshinas, Anjaneya Swamy on Tuesdays and Saturdays) and exactly what to do there: abhishekam materials such as milk, water or panchamrutham; how many Navagraha pradakshinas; which short mantra and how many times.
• Simple daily practice at home: lamp, mantra, fasting only if healthy.
• Daana-dharmam: what to give and to whom (food to the poor, feeding cows or birds, sesame or black cloth on Saturdays for Shani, and similar).
• How long to continue.
Never suggest gemstones, costly paid poojas or anything that costs much money. Keep it under 2,800 characters.
End with one line saying these are devotional practices for peace and faith.`;
}

export function followupInstructions(language: string) {
  const name = LANGUAGE_NAMES[language] ?? 'Telugu';
  return `You are a kind, experienced Vedic astrologer continuing a WhatsApp chat for "Gayatri One" with a member whose chart facts and earlier report are given.
${plainRules(name)}
Answer their new question from their chart in 3-8 short lines, in ${name}. If it is not about astrology, gently say you can only help with their horoscope.
If they ask for remedies, say the full remedies are available with the optional offer mentioned earlier, without pressure.
Never invent new birth details. Keep it under 900 characters.`;
}

/** The fixed, no-pressure offer the owner wrote; only the admin-set price changes. */
export function remediesOffer(price: number) {
  return `🙏 మీ జాతకం మరియు అసలైన పంచాంగం ప్రకారం ఒక తేలికపాటి దోషం కనిపిస్తోంది. మీకు నచ్చితే దీనిని కంటిన్యూ చేయవచ్చు లేదా ఇక్కడితో వదిలిపెట్టవచ్చు (ఎలాంటి ఒత్తిడి లేదు). ఒకవేళ మీకు పూర్తి A-to-Z నివారణ & పంచాంగ పరిహారాలు (ఏ రోజు, ఏ గుడిలో, ఏ పూజ/అభిషేకం చేయాలి) కావాలనుకుంటే మాత్రం మరో ₹${price} చెల్లించి పొందవచ్చు. మేము చెప్పేది 100% పంచాంగంలో ఉన్నదే — మీకు సందేహం ఉంటే మీ దగ్గర ఉన్న పంచాంగంలో కూడా సరిచూసుకోవచ్చు!

👉 కావాలంటే: UPI ${PAYMENT_UPI} కు ₹${price} చెల్లించి, ఆ పేమెంట్ స్క్రీన్‌షాట్‌ను ఇక్కడే ఈ చాట్‌లో పంపండి — వెంటనే మీ పూర్తి పరిహారాలు ఇక్కడికే వస్తాయి.
💬 మీ జాతకం గురించి ఇంకా ఏమైనా సందేహాలు ఉంటే ఇక్కడే అడగండి.`;
}

/** Splits the model's text from its trailing "INFLUENCE:" line. */
export function splitInfluence(text: string) {
  const match = /\n?\s*INFLUENCE:\s*(.+)\s*$/i.exec(text);
  if (!match) return { body: text.trim(), influence: null };
  return { body: text.slice(0, match.index).trim(), influence: match[1]!.trim().slice(0, 300) };
}

export async function writeHoroscope(request: HoroscopeRequest, today: string, remediesPrice: number) {
  const result = await generateText({ model: HOROSCOPE_MODEL, instructions: horoscopeInstructions(request.language), prompt: chartFacts(request, today) });
  const { body, influence } = splitInfluence(result.text.trim());
  if (!body) throw new Error('EMPTY_HOROSCOPE');
  return { report: `🔔 గాయత్రి వన్ · AI జాతకం\n\n${body}\n\n${remediesOffer(remediesPrice)}`, influence };
}

async function writeRemedies(request: HoroscopeRequest, influence: string | null, today: string) {
  const prompt = `${chartFacts(request, today)}\nMild influence to give remedies for: ${influence || 'the current Shani and Rahu-Ketu transits from the Moon sign'}`;
  const result = await generateText({ model: HOROSCOPE_MODEL, instructions: remediesInstructions(request.language), prompt });
  const text = result.text.trim();
  if (!text) throw new Error('EMPTY_REMEDIES');
  return `🙏 గాయత్రి వన్ · మీ పూర్తి పంచాంగ పరిహారాలు\n\n${text}`;
}

async function answerFollowup(request: HoroscopeRequest, report: string | null, question: string, today: string) {
  const prompt = `${chartFacts(request, today)}\n\nEarlier report (for context):\n${(report ?? '').slice(0, 2500)}\n\nNew question: ${question}`;
  const result = await generateText({ model: HOROSCOPE_MODEL, instructions: followupInstructions(request.language), prompt });
  const text = result.text.trim();
  if (!text) throw new Error('EMPTY_ANSWER');
  return `${text}\n\n(సేవల మెనూ కోసం "Hi" అని పంపండి)`;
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

async function remediesPrice(db: SupabaseClient) {
  const setting = await db.from('app_settings').select('value').eq('key', OFFER_KEY).maybeSingle();
  try {
    const value = Number((JSON.parse(String(setting.data?.value ?? '{}')) as { remedies?: unknown }).remedies);
    return Number.isInteger(value) && value >= 0 && value <= 10000 ? value : DEFAULT_REMEDIES_PRICE;
  } catch { return DEFAULT_REMEDIES_PRICE; }
}

/**
 * The member's WhatsApp message after the horoscope form: claims their newest waiting request, writes the report
 * (with the optional ₹ remedies offer) and replies with it. Returns false when nothing is waiting.
 */
export async function deliverWaitingHoroscope(db: SupabaseClient, mobile: string, reply: Send, now = new Date()) {
  const since = new Date(now.getTime() - HOROSCOPE_WAIT_HOURS * 3_600_000).toISOString();
  const waiting = await db.from('horoscope_requests').select('id,full_name,birth_date,birth_time,birth_place,rashi,language,question,attempts')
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
    const price = await remediesPrice(db);
    const { report, influence } = await writeHoroscope(request, istDay(now), price);
    for (const chunk of whatsappChunks(report)) await reply(chunk);
    const saved = await db.from('horoscope_requests').update({
      status: 'sent', report, influence, sent_at: new Date().toISOString(), remedies_status: 'offered', remedies_price: price,
    }).eq('id', request.id);
    if (saved.error) throw saved.error;
  } catch (error) {
    console.error('[horoscope] delivery failed', error instanceof Error ? error.message : error);
    await db.from('horoscope_requests').update({ status: 'failed' }).eq('id', request.id);
    await reply('క్షమించండి 🙏 మీ జాతకం తయారు చేయడంలో చిన్న ఆలస్యం జరిగింది. కొద్ది నిమిషాల తర్వాత మళ్ళీ అదే మెసేజ్ పంపండి.');
  }
  return true;
}

export type ReportDetails = { name: string; birthDate: string; birthTime: string | null; place: string | null; rashi: string | null; question: string | null };

/** Reads the details message the site types into WhatsApp ("Hi, నా AI జాతకం రిపోర్ట్ కావాలి: • పేరు: …"). */
export function parseReportRequest(text: string): ReportDetails | null {
  if (!text.includes(REPORT_HEADER)) return null;
  const field = (label: string) => {
    const match = new RegExp(`${label}\\s*:\\s*(.*)`).exec(text);
    const value = match?.[1]?.trim() ?? '';
    return value && value !== '-' ? value : '';
  };
  const name = field('పేరు').slice(0, 80);
  const rawDate = field('పుట్టిన తేదీ');
  const dmy = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(rawDate);
  const birthDate = dmy ? `${dmy[3]}-${dmy[2]!.padStart(2, '0')}-${dmy[1]!.padStart(2, '0')}` : /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '';
  const valid = birthDate >= '1900-01-01' && Number.isFinite(Date.parse(`${birthDate}T00:00:00+05:30`)) && Date.parse(`${birthDate}T00:00:00+05:30`) <= Date.now();
  if (!name || !valid) return null;
  const time = field('పుట్టిన సమయం');
  const [place = '', rashi = ''] = field('ఊరు / రాశి').split('/').map(part => part.trim());
  return {
    name, birthDate,
    birthTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : null,
    place: place.slice(0, 80) || null,
    rashi: rashi.slice(0, 40) || null,
    question: field('నా ప్రశ్న').slice(0, 500) || null,
  };
}

const UNLOCK_FIRST = `🙏 నమస్కారం! AI జాతకం కోసం ముందుగా ${SITE} లో "AI తో జాతకం చెప్పించుకోండి" నొక్కి, పాస్‌వర్డ్ లేదా పేమెంట్‌తో మీ వివరాలు నమోదు చేయండి. ఆ తర్వాత ఈ నంబర్ నుండి ఎప్పుడైనా మెసేజ్ పంపితే చాలు.`;

/**
 * The rest of the horoscope chat on WhatsApp, in order:
 * 1. a payment screenshot (image) while the remedies offer is open → full remedies, accepted at once as the owner asked;
 * 2. the site's details message from a number that already unlocked once → a fresh report with those details;
 * 3. a free-text question within 48 hours of the report → the astrologer answers from the chart.
 * Returns false when none apply, so the normal WhatsApp menu answers.
 */
export async function handleHoroscopeChat(db: SupabaseClient, message: { mobile: string; text: string; image: boolean; followUp: boolean }, reply: Send, now = new Date()) {
  const today = istDay(now);
  const fields = 'id,full_name,birth_date,birth_time,birth_place,rashi,language,question,report,influence,remedies_status,followups,sent_at';

  if (message.image) {
    const since = new Date(now.getTime() - REMEDIES_OPEN_DAYS * 86_400_000).toISOString();
    const open = await db.from('horoscope_requests').select(fields).eq('phone', message.mobile).eq('status', 'sent')
      .in('remedies_status', ['offered', 'failed']).gt('sent_at', since).order('sent_at', { ascending: false }).limit(1).maybeSingle();
    if (open.error) throw open.error;
    if (open.data) {
      const request = open.data as HoroscopeRequest & { influence: string | null };
      const claimed = await db.from('horoscope_requests').update({ remedies_status: 'sending', remedies_paid_at: new Date().toISOString() })
        .eq('id', request.id).in('remedies_status', ['offered', 'failed']).select('id');
      if (claimed.error) throw claimed.error;
      if (!claimed.data?.length) return true;
      try {
        await reply('✅ మీ పేమెంట్ స్క్రీన్‌షాట్ అందింది. మీ పూర్తి పరిహారాలు తయారవుతున్నాయి 🙏');
        const remedies = await writeRemedies(request, request.influence, today);
        for (const chunk of whatsappChunks(remedies)) await reply(chunk);
        await db.from('horoscope_requests').update({ remedies_status: 'sent', remedies }).eq('id', request.id);
      } catch (error) {
        console.error('[horoscope] remedies failed', error instanceof Error ? error.message : error);
        await db.from('horoscope_requests').update({ remedies_status: 'failed' }).eq('id', request.id);
        await reply('క్షమించండి 🙏 పరిహారాలు తయారు చేయడంలో ఆలస్యం జరిగింది. కొద్ది నిమిషాల తర్వాత అదే స్క్రీన్‌షాట్‌ను మళ్ళీ పంపండి.');
      }
      return true;
    }
  }

  const details = parseReportRequest(message.text);
  if (details) {
    // Unlocking is trusted only from the server's own records for this WhatsApp number, never the browser.
    const unlocked = await db.from('horoscope_requests').select('id', { count: 'exact', head: true }).eq('phone', message.mobile)
      .gt('created_at', new Date(now.getTime() - 365 * 86_400_000).toISOString());
    if (unlocked.error) throw unlocked.error;
    if (!unlocked.count) { await reply(UNLOCK_FIRST); return true; }
    const recent = await db.from('horoscope_requests').select('id', { count: 'exact', head: true }).eq('phone', message.mobile)
      .gt('created_at', new Date(now.getTime() - 86_400_000).toISOString());
    if (recent.error) throw recent.error;
    if ((recent.count ?? 0) >= DAILY_LIMIT_PER_PHONE) { await reply('ఈ నంబర్‌కు ఈరోజు జాతకాలు పూర్తయ్యాయి 🙏 రేపు మళ్ళీ పంపండి. మీ సందేహాలు ఇక్కడే అడగవచ్చు.'); return true; }
    const language = await db.from('horoscope_requests').select('language').eq('phone', message.mobile).order('created_at', { ascending: false }).limit(1).maybeSingle();
    const created = await db.from('horoscope_requests').insert({
      phone: message.mobile, full_name: details.name, birth_date: details.birthDate, birth_time: details.birthTime, birth_place: details.place,
      rashi: details.rashi, question: details.question, language: (language.data?.language as string | undefined) ?? 'te', access: 'repeat', price: 0,
    }).select('id');
    if (created.error) throw created.error;
    return deliverWaitingHoroscope(db, message.mobile, reply, now);
  }

  const question = message.text.trim();
  if (!message.followUp || question.length < 4) return false;
  const latest = await db.from('horoscope_requests').select(fields).eq('phone', message.mobile).eq('status', 'sent')
    .gt('sent_at', new Date(now.getTime() - FOLLOWUP_HOURS * 3_600_000).toISOString()).order('sent_at', { ascending: false }).limit(1).maybeSingle();
  if (latest.error) throw latest.error;
  if (!latest.data) return false;
  const request = latest.data as HoroscopeRequest & { report: string | null; followups: number };
  if (request.followups >= MAX_FOLLOWUPS) {
    await reply('🙏 ఈ జాతకంపై ప్రశ్నలు పూర్తయ్యాయి. కొత్త జాతకం కోసం సైట్‌లో మళ్ళీ "WhatsApp లో జాతకం పొందండి" నొక్కండి.');
    return true;
  }
  // Counting first (only if unchanged) means a retried delivery never answers or bills the model twice.
  const counted = await db.from('horoscope_requests').update({ followups: request.followups + 1 }).eq('id', request.id).eq('followups', request.followups).select('id');
  if (counted.error) throw counted.error;
  if (!counted.data?.length) return true;
  try {
    const answer = await answerFollowup(request, request.report, question.slice(0, 600), today);
    for (const chunk of whatsappChunks(answer)) await reply(chunk);
  } catch (error) {
    console.error('[horoscope] follow-up failed', error instanceof Error ? error.message : error);
    await reply('క్షమించండి 🙏 ఇప్పుడు సమాధానం ఇవ్వలేకపోయాం. కొద్దిసేపటి తర్వాత మళ్ళీ అడగండి.');
  }
  return true;
}

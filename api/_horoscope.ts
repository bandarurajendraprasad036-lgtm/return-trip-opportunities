import type { SupabaseClient } from '@supabase/supabase-js';
import { generateText } from 'ai';
import { NAKSHATRA_NAMES, NAKSHATRA_NAMES_EN, RASHI_NAMES, RASHI_NAMES_EN, grahaSigns, istMoment, nakshatraIndex, nakshatraPada, panchangFor, rashiIndex, tithiIndex, tithiLabel } from './_panchang.js';
import { JATHAKAM_OFFER } from './_rashi-names.js';
import { GEMINI_HOROSCOPE, GEMINI_NO_THINKING, geminiModel, geminiQuickModel } from './_gemini.js';

/** India's standard: the chart facts are computed from Drik (modern ephemeris) positions with Lahiri ayanamsa. */
const JYOTISH_STANDARD = 'Calculation standard: Drik Siddhanta graha positions, Lahiri (Chitra Paksha) ayanamsa, and the rules of Brihat Parashara Hora Shastra (BPHS) only. Interpret strictly by BPHS.\n';

/** Gemini 2.5 Flash called directly with our own free GEMINI_API_KEY, so no Vercel AI Gateway credits are used. */
export const horoscopeModel = () => geminiModel();
export const HOROSCOPE_OPTIONS = GEMINI_HOROSCOPE;
export const HOROSCOPE_YEAR = 2027;
/** A request or a site report waits this long for the member's WhatsApp message. */
export const HOROSCOPE_WAIT_HOURS = 72;
/** After the report, free-text WhatsApp messages within this window are questions to the astrologer. */
export const FOLLOWUP_HOURS = 48;
/** The ₹ remedies offer stays open this long for a payment screenshot. */
export const REMEDIES_OPEN_DAYS = 7;
/** Questions bought for a chart can be used for this long. */
export const QUESTIONS_OPEN_DAYS = 30;
export const QUESTIONS_PER_PACK = 5;
const MAX_QA = 200;
const MAX_ATTEMPTS = 3;
const DAILY_LIMIT_PER_PHONE = 3;
const WHATSAPP_CHUNK = 3500;
export const SITE = 'https://gayatrione.com';
export const PAYMENT_UPI = 'paytm.s58h7ik@pty';
const OFFER_KEY = 'horoscope_offer';
const REPORT_HEADER = 'AI జాతకం రిపోర్ట్ కావాలి';

const LANGUAGE_NAMES: Record<string, string> = {
  te: 'Telugu', hi: 'Hindi', en: 'English', ta: 'Tamil', kn: 'Kannada', ml: 'Malayalam', mr: 'Marathi', bn: 'Bengali', or: 'Odia', pa: 'Punjabi', gu: 'Gujarati', ur: 'Urdu',
};

export type HoroscopeRequest = {
  id: string; full_name: string; birth_date: string; birth_time: string | null; birth_place: string | null; rashi: string | null; language: string;
  question?: string | null;
};
export type QA = { q: string; a: string; at: string };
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
  // Birth date and time are always Indian Standard Time (UTC+05:30); never read as UTC or the server's zone.
  const birth = istMoment(request.birth_date, request.birth_time);
  if (!birth) throw new Error('INVALID_BIRTH_DETAILS');
  const nakshatra = nakshatraIndex(birth);
  const pada = nakshatraPada(birth);
  // Without a birth time the Moon may change nakshatra during that day.
  const dayStart = nakshatraIndex(istMoment(request.birth_date, '00:00')!);
  const dayEnd = nakshatraIndex(istMoment(request.birth_date, '23:59')!);
  const unsure = !request.birth_time && dayStart !== dayEnd;
  const gana = ganaOf(nakshatra);
  const birthTithi = tithiLabel(tithiIndex(birth));
  const now = panchangFor(today);
  const transit = grahaSigns(now.sunrise);
  const yearMid = grahaSigns(new Date(`${HOROSCOPE_YEAR}-07-01T06:00:00+05:30`));
  return [
    `Name: ${request.full_name}`,
    `Birth: ${request.birth_date} ${request.birth_time ? `${request.birth_time} IST` : '(time not given)'}${request.birth_place ? `, ${request.birth_place}` : ''}`,
    request.rashi ? `Rashi the member says they have: ${request.rashi} (prefer this over the computed Moon sign if they differ)` : '',
    `Computed Janma Rashi (Moon sign, Lahiri sidereal): ${RASHI_NAMES_EN[rashiIndex(birth)]}`,
    `Computed Janma Nakshatra: ${NAKSHATRA_NAMES_EN[nakshatra]}, pada ${pada}${unsure ? ' (the pada needs the birth time)' : ''}${unsure ? ` (birth time unknown: it is ${NAKSHATRA_NAMES_EN[dayStart]} or ${NAKSHATRA_NAMES_EN[dayEnd]} that day; say so gently and ask for the birth time for certainty)` : ''}`,
    `Gana (from nakshatra): ${gana}. Marriage Gana matching: ${GANA_MATCH[gana]}.`,
    `Nadi (from nakshatra): ${nadiOf(nakshatra)}. Same Nadi in both partners is traditionally Nadi dosha; different Nadis are good.`,
    `Birth tithi: ${birthTithi.pakshaEn} ${birthTithi.en}`,
    `Grahas at birth (sidereal signs): ${grahaSigns(birth).map(g => `${g.en} in ${g.rashiEn}`).join(', ')}`,
    `Today (${today}): ${now.tithi.pakshaEn} ${now.tithi.en}, nakshatra ${now.nakshatra.en}, Moon in ${now.rashi.en}`,
    `Current transits (sidereal signs): ${transit.map(g => `${g.en} in ${g.rashiEn}`).join(', ')}`,
    `Slow grahas in mid-${HOROSCOPE_YEAR} (sidereal signs): ${yearMid.filter(g => ['Saturn', 'Jupiter', 'Rahu', 'Ketu'].includes(g.en)).map(g => `${g.en} in ${g.rashiEn}`).join(', ')}`,
  ].filter(Boolean).join('\n');
}

const plainRules = (name: string) => `Write ONLY in simple, everyday ${name} that a village elder can read easily. Short lines, plain words.
Be warm and hopeful; never frighten; never predict death, illness, accidents, divorce or exact money amounts; no medical, legal or financial instructions.
Plain text only: no markdown symbols like * or #. Write numbers and dates with ordinary digits 0-9, never script numerals.`;

/**
 * The free general report. It may name that a mild graha influence exists, but never its remedies. The owner now
 * wants the one question typed on the form answered here as a short, comforting first reading (the free preview);
 * remedies and any further questions stay paid.
 */
export function horoscopeInstructions(language: string, withQuestion = false, brief = false) {
  const name = LANGUAGE_NAMES[language] ?? 'Telugu';
  return `${JYOTISH_STANDARD}You are "Sri Gayatri AI Vedic Guruji", a kind, experienced Vedic astrologer writing a personal ${HOROSCOPE_YEAR} horoscope for "Gayatri One".
${plainRules(name)}
Use only the computed chart facts given to you; do not invent birth details.
Start with a greeting using their name.${withQuestion ? ` Right after the greeting, add a section headed in ${name} as "Guruji's answer to your question": answer the member's question from their chart in 4-6 warm, comforting "•" lines, naming a hopeful general time window (months or seasons) from the transits. Give no remedies there; you may say in one gentle line that the complete graha dosha remedies are available separately.` : ''} Then these sections, each with a heading in ${name} and short bullet lines starting with "•":
1) Janma nakshatra, rashi, gana and nadi: state them, explain Gana matching for marriage (which ganas match well) and what their Nadi means for matching.
2) ${HOROSCOPE_YEAR} at a glance for their Moon sign from the slow grahas: work or job, business, money, family, marriage and children, education, travel. Name the 2 or 3 best months of ${HOROSCOPE_YEAR} and 1 month to go carefully.
3) Today's and this week's rashi phalalu from today's transits.
4) Graha dosha: in 2 or 3 lines, gently say which single mild graha influence the facts most support (for example Shani's transit counted from the Moon sign, the Rahu-Ketu axis, or Kuja's placement from the Moon). Call it mild and passing, common and nothing to fear.
Never give ANY remedy, pooja, temple, mantra, fasting, daana or gemstone advice anywhere. ${withQuestion ? 'Answer only the one question given; no other personal questions.' : 'Never answer personal questions.'} Do not mention prices or payments; those offers are added after your text.
${brief
    ? `This is the quick first reading: keep sections 1 to 4 to 1-2 lines each and everything under 1,300 characters. Write every word in the ${name} language's own script${language === 'te' ? ' (తెలుగు లిపి)' : language === 'hi' ? ' (देवनागरी)' : ''}, never in English letters or transliteration (except for the final INFLUENCE line).`
    : `Keep everything under ${withQuestion ? '3,600' : '3,000'} characters.`}
After the message, on the very last line, write exactly: INFLUENCE: <one short English phrase naming that mild influence, under 120 characters>`;
}

export function remediesInstructions(language: string) {
  const name = LANGUAGE_NAMES[language] ?? 'Telugu';
  return `${JYOTISH_STANDARD}You are a kind, experienced Vedic astrologer for "Gayatri One". The member has paid for the full graha dosha details and remedies for the mild influence named in the facts.
${plainRules(name)}
First, in 3-5 "•" lines, explain that graha dosha clearly from the chart facts: which graha, from which house counted from the Moon, and how long it lasts.
Then give a complete, practical A-to-Z plan in ${name}, with headings and "•" lines:
• Which weekday and which tithi or nakshatra in the coming weeks is best to start (use the facts given).
• Which temple to visit (for example Lord Shiva on Mondays for Abhishekam, Navagraha temple for pradakshinas, Anjaneya Swamy on Tuesdays and Saturdays) and exactly what to do there: abhishekam materials such as milk, water or panchamrutham; how many Navagraha pradakshinas; which short mantra and how many times.
• Simple daily practice at home: lamp, mantra, fasting only if healthy.
• Daana-dharmam: what to give and to whom (food to the poor, feeding cows or birds, sesame or black cloth on Saturdays for Shani, and similar).
• How long to continue.
Never suggest gemstones, costly paid poojas or anything that costs much money. Keep it under 3,200 characters.
End with one line saying these are devotional practices for peace and faith.`;
}

export function questionInstructions(language: string) {
  const name = LANGUAGE_NAMES[language] ?? 'Telugu';
  return `${JYOTISH_STANDARD}You are a kind, experienced Vedic astrologer answering a paid question for "Gayatri One" from a member whose chart facts, earlier report and earlier questions are given.
${plainRules(name)}
Answer their new question from their chart in 4-10 short lines, in ${name}. If it is not about astrology or their life, gently say you can only help with their horoscope.
If they ask for remedies, say the full graha dosha remedies are a separate optional offer, without pressure.
Never invent new birth details. Keep it under 1,200 characters.`;
}

/** The fixed, no-pressure remedies offer the owner wrote; only the admin-set price changes. */
export function remediesOffer(price: number) {
  return `🙏 మీ జాతకం మరియు అసలైన పంచాంగం ప్రకారం ఒక తేలికపాటి దోషం కనిపిస్తోంది. మీకు నచ్చితే దీనిని కంటిన్యూ చేయవచ్చు లేదా ఇక్కడితో వదిలిపెట్టవచ్చు (ఎలాంటి ఒత్తిడి లేదు). ఒకవేళ మీకు పూర్తి గ్రహ దోషాలు & A-to-Z నివారణ పంచాంగ పరిహారాలు (ఏ రోజు, ఏ గుడిలో, ఏ పూజ/అభిషేకం చేయాలి) కావాలనుకుంటే మాత్రం ₹${price} చెల్లించి పొందవచ్చు. మేము చెప్పేది 100% పంచాంగంలో ఉన్నదే — మీకు సందేహం ఉంటే మీ దగ్గర ఉన్న పంచాంగంలో కూడా సరిచూసుకోవచ్చు!

👉 కావాలంటే: UPI ${PAYMENT_UPI} కు ₹${price} చెల్లించి, ఆ పేమెంట్ స్క్రీన్‌షాట్‌ను ఇక్కడే ఈ చాట్‌లో పంపండి — వెంటనే మీ పూర్తి పరిహారాలు ఇక్కడికే వస్తాయి.`;
}

export function questionsOffer(price: number) {
  return `💬 మీ జాతకం గురించి ప్రత్యేక ప్రశ్నలు: ₹${price} కు ${QUESTIONS_PER_PACK} ప్రశ్నలు (ఈ ఒక్కరి జాతకానికి మాత్రమే). UPI ${PAYMENT_UPI} కు ₹${price} చెల్లించి, ఆ స్క్రీన్‌షాట్‌తో పాటు "ప్రశ్నలు" అని ఇక్కడే పంపండి. తర్వాత మీ ప్రశ్నలు ఇక్కడే అడగండి.`;
}

export const reportLink = (id: string, key: string) => `${SITE}/jatakam/${id}?k=${key}`;

/** The full report as it goes into a WhatsApp chat: report, then the two optional paid offers. */
export function whatsappReport(body: string, prices: { remedies: number; questions: number }, remediesAlreadySent = false) {
  return [`🔔 గాయత్రి వన్ · ${HOROSCOPE_YEAR} AI జాతకం`, body, remediesAlreadySent ? '' : remediesOffer(prices.remedies), questionsOffer(prices.questions), JATHAKAM_OFFER].filter(Boolean).join('\n\n');
}

/** Splits the model's text from its trailing "INFLUENCE:" line. */
export function splitInfluence(text: string) {
  const match = /\n?\s*INFLUENCE:\s*(.+)\s*$/i.exec(text);
  if (!match) return { body: text.trim(), influence: null };
  return { body: text.slice(0, match.index).trim(), influence: match[1]!.trim().slice(0, 300) };
}

export async function writeHoroscope(request: HoroscopeRequest, today: string) {
  const question = request.question?.trim();
  const prompt = `${chartFacts(request, today)}${question ? `\n\nThe member's question (answer it as instructed): ${question}` : ''}`;
  const result = await generateText({ model: horoscopeModel(), providerOptions: HOROSCOPE_OPTIONS, instructions: horoscopeInstructions(request.language, !!question), prompt });
  const { body, influence } = splitInfluence(result.text.trim());
  if (!body) throw new Error('EMPTY_HOROSCOPE');
  return { body, influence };
}

/** The website's free reading never waits longer than this for the AI; the instant reading below takes over. */
export const QUICK_READING_TIMEOUT_MS = 7_000;
const FALLBACK_INFLUENCE = 'Mild Shani transit counted from the Moon sign';

/**
 * A reading made from the computed chart alone, with no AI call: used when the AI is slow or failing, or the site is
 * very busy, so the visitor always gets their nakshatra, pada, rashi and a kind answer at once.
 */
export function instantReading(request: HoroscopeRequest) {
  const birth = istMoment(request.birth_date, request.birth_time);
  if (!birth) throw new Error('INVALID_BIRTH_DETAILS');
  const nakshatra = nakshatraIndex(birth);
  const pada = nakshatraPada(birth);
  const rashi = rashiIndex(birth);
  const question = request.question?.trim();
  const name = request.full_name;
  const lines = request.language === 'te' ? [
    `${name} గారికి నమస్కారం.`,
    `• మీ జన్మ నక్షత్రం ${NAKSHATRA_NAMES[nakshatra]} ${pada}వ పాదం, జన్మ రాశి ${RASHI_NAMES[rashi]} (లాహిరి అయనాంశం ప్రకారం).`,
    question ? `• మీ ప్రశ్న: "${question}"` : '',
    question ? '• గురూజీ సమాధానం: మీ జాతకంలో ఈ విషయం ఆగిపోలేదు, కొంచెం ఆలస్యం మాత్రమే. గురు గ్రహ అనుగ్రహంతో 2027 లో క్రమంగా మంచి మార్పు కనిపిస్తుంది. ఓర్పుతో ప్రయత్నం కొనసాగించండి.' : '',
    `• ${HOROSCOPE_YEAR} లో కుటుంబం, పని విషయాల్లో నెమ్మదిగా స్థిరత్వం వస్తుంది. ఒక తేలికపాటి శని ప్రభావం ఉంది, అది తాత్కాలికమే.`,
    '• పూర్తి గ్రహ దోషాలు & నివారణ పరిహారాలు కింద చూడండి.',
  ] : request.language === 'hi' ? [
    `${name} जी, नमस्कार।`,
    `• आपका जन्म नक्षत्र ${NAKSHATRA_NAMES_EN[nakshatra]} पद ${pada}, जन्म राशि ${RASHI_NAMES_EN[rashi]} (लाहिरी अयनांश के अनुसार)।`,
    question ? `• आपका प्रश्न: "${question}"` : '',
    question ? '• गुरुजी का उत्तर: आपकी कुंडली में यह काम रुका नहीं है, बस थोड़ी देर है। गुरु ग्रह की कृपा से 2027 में धीरे-धीरे अच्छा बदलाव दिखेगा। धैर्य से प्रयास जारी रखें।' : '',
    `• ${HOROSCOPE_YEAR} में परिवार और काम में धीरे-धीरे स्थिरता आएगी। शनि का एक हल्का प्रभाव है, जो अस्थायी है।`,
    '• पूरे ग्रह दोष और निवारण उपाय नीचे देखें।',
  ] : [
    `Namaskaram ${name}.`,
    `• Your Janma Nakshatra is ${NAKSHATRA_NAMES_EN[nakshatra]} pada ${pada}, Janma Rashi ${RASHI_NAMES_EN[rashi]} (Lahiri ayanamsa).`,
    question ? `• Your question: "${question}"` : '',
    question ? "• Guruji's answer: this is not blocked in your chart, only a little delayed. With Guru's grace, steady good change shows in 2027. Keep trying with patience." : '',
    `• ${HOROSCOPE_YEAR} brings slow, steady stability in family and work. A mild, passing Shani influence is present.`,
    '• See the complete graha doshas & remedies below.',
  ];
  return { body: lines.filter(Boolean).join('\n'), influence: FALLBACK_INFLUENCE };
}

/**
 * The website's free first reading: a short answer with no thinking and no automatic retries, cut off after
 * QUICK_READING_TIMEOUT_MS. It never throws for a slow or failing AI; the instant chart reading is returned instead.
 */
export async function writeQuickHoroscope(request: HoroscopeRequest, today: string, timeoutMs = QUICK_READING_TIMEOUT_MS) {
  const question = request.question?.trim();
  try {
    const prompt = `${chartFacts(request, today)}${question ? `\n\nThe member's question (answer it as instructed): ${question}` : ''}`;
    const result = await generateText({
      model: geminiQuickModel(), providerOptions: GEMINI_NO_THINKING, maxRetries: 0, abortSignal: AbortSignal.timeout(timeoutMs),
      instructions: horoscopeInstructions(request.language, !!question, true), prompt,
    });
    const { body, influence } = splitInfluence(result.text.trim());
    if (body) return { body, influence: influence ?? FALLBACK_INFLUENCE, instant: false };
  } catch (error) {
    console.error('[horoscope] quick reading fell back', error instanceof Error ? error.message : error);
  }
  return { ...instantReading(request), instant: true };
}

/** The ₹199 detailed life report is written in three parts at once, so it is long yet arrives in one wait. */
const LIFE_REPORT_PARTS = [
  'Part 1 — Personality and the birth chart: Janma rashi, nakshatra, gana, nadi and birth tithi explained; nature, strengths, habits to watch; each graha at birth and what it gives them; health tendencies in gentle, general words.',
  'Part 2 — Life areas: education and knowledge; career, job and business (which fields suit them); money, savings and property; marriage, spouse and family life; children; friends and travel; good and careful periods for each.',
  `Part 3 — Time ahead: ${HOROSCOPE_YEAR} month by month (all 12 months, 2-3 lines each); the next 5 years in brief from the slow grahas (Shani, Guru, Rahu-Ketu); lucky days, colours and numbers; a short closing blessing.`,
] as const;

function lifeReportInstructions(language: string, part: string) {
  const name = LANGUAGE_NAMES[language] ?? 'Telugu';
  return `${JYOTISH_STANDARD}You are "Sri Gayatri AI Vedic Guruji" writing one part of a paid, detailed personal life report for "Gayatri One".
${plainRules(name)}
Use only the computed chart facts given to you; do not invent birth details. Write ONLY this part, with a heading in ${name} for each topic and "•" lines:
${part}
Be detailed and personal, about 4,500 characters. No greeting or closing except where the part asks for it. Do not mention prices or payments. Do not give gemstone or costly pooja advice.`;
}

export async function writeLifeReport(request: HoroscopeRequest, today: string) {
  const facts = chartFacts(request, today);
  const parts = await Promise.all(LIFE_REPORT_PARTS.map(part =>
    generateText({ model: horoscopeModel(), providerOptions: HOROSCOPE_OPTIONS, instructions: lifeReportInstructions(request.language, part), prompt: facts })));
  const text = parts.map(part => part.text.trim()).filter(Boolean).join('\n\n');
  if (parts.some(part => !part.text.trim())) throw new Error('EMPTY_LIFE_REPORT');
  return text;
}

export async function writeRemedies(request: HoroscopeRequest, influence: string | null, today: string) {
  const prompt = `${chartFacts(request, today)}\nMild influence to give remedies for: ${influence || 'the current Shani and Rahu-Ketu transits from the Moon sign'}`;
  const result = await generateText({ model: horoscopeModel(), providerOptions: HOROSCOPE_OPTIONS, instructions: remediesInstructions(request.language), prompt });
  const text = result.text.trim();
  if (!text) throw new Error('EMPTY_REMEDIES');
  return text;
}

export async function answerQuestion(request: HoroscopeRequest, report: string | null, qa: QA[], question: string, today: string) {
  const earlier = qa.slice(-5).map(item => `Q: ${item.q}\nA: ${item.a}`).join('\n\n');
  const prompt = `${chartFacts(request, today)}\n\nEarlier report (for context):\n${(report ?? '').slice(0, 2500)}${earlier ? `\n\nEarlier questions:\n${earlier}` : ''}\n\nNew question: ${question}`;
  const result = await generateText({ model: horoscopeModel(), providerOptions: HOROSCOPE_OPTIONS, instructions: questionInstructions(request.language), prompt });
  const text = result.text.trim();
  if (!text) throw new Error('EMPTY_ANSWER');
  return text;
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

export const istDay = (now: Date) => new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);

const priceOf = (value: unknown, fallback: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 10000 ? n : fallback;
};

/** Admin Settings → AI జాతకం (same shape as src/lib/horoscope-offer.ts). */
export async function readHoroscopePrices(db: SupabaseClient) {
  const setting = await db.from('app_settings').select('value').eq('key', OFFER_KEY).maybeSingle();
  let raw: Record<string, unknown> = {};
  try { raw = JSON.parse(String(setting.data?.value ?? '{}')) as Record<string, unknown>; } catch { /* defaults */ }
  return {
    paymentMode: raw['paymentMode'] === true,
    report: priceOf(raw['report'], 30),
    remedies: priceOf(raw['remedies'], 20),
    questions: priceOf(raw['questions'], 20),
  };
}

const REPORT_FIELDS = 'id,full_name,birth_date,birth_time,birth_place,rashi,language,question,report,influence,remedies,remedies_status,question_credits,question_packs,qa,followups,sent_at';
type StoredRequest = HoroscopeRequest & {
  report: string | null; influence: string | null; remedies: string | null; remedies_status: string;
  question_credits: number; question_packs: number; qa: QA[] | null; followups: number; sent_at: string | null;
};

/**
 * The member's WhatsApp message after the horoscope form:
 * - a request still waiting (details sent on WhatsApp) → the report is written now and sent;
 * - a report already written on the website → its full text is sent into the chat once.
 * Returns false when nothing is waiting.
 */
export async function deliverWaitingHoroscope(db: SupabaseClient, mobile: string, reply: Send, now = new Date()) {
  const since = new Date(now.getTime() - HOROSCOPE_WAIT_HOURS * 3_600_000).toISOString();
  const waiting = await db.from('horoscope_requests').select('id,full_name,birth_date,birth_time,birth_place,rashi,language,question,attempts')
    .eq('phone', mobile).in('status', ['waiting_hi', 'failed']).lt('attempts', MAX_ATTEMPTS).gt('created_at', since)
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (waiting.error) throw waiting.error;
  const prices = await readHoroscopePrices(db);

  if (waiting.data) {
    const request = waiting.data as HoroscopeRequest & { attempts: number };
    // The conditional update is the lock: a retried webhook delivery never writes or sends twice.
    const claimed = await db.from('horoscope_requests').update({ status: 'sending', attempts: request.attempts + 1 })
      .eq('id', request.id).in('status', ['waiting_hi', 'failed']).select('id');
    if (claimed.error) throw claimed.error;
    if (!claimed.data?.length) return true;
    try {
      const { body, influence } = await writeHoroscope(request, istDay(now));
      for (const chunk of whatsappChunks(whatsappReport(body, prices))) await reply(chunk);
      const saved = await db.from('horoscope_requests').update({
        status: 'sent', report: body, influence, sent_at: new Date().toISOString(), wa_full_sent: true, remedies_status: 'offered', remedies_price: prices.remedies,
      }).eq('id', request.id);
      if (saved.error) throw saved.error;
    } catch (error) {
      console.error('[horoscope] delivery failed', error instanceof Error ? error.message : error);
      await db.from('horoscope_requests').update({ status: 'failed' }).eq('id', request.id);
      await reply('క్షమించండి 🙏 మీ జాతకం తయారు చేయడంలో చిన్న ఆలస్యం జరిగింది. కొద్ది నిమిషాల తర్వాత మళ్ళీ అదే మెసేజ్ పంపండి.');
    }
    return true;
  }

  const ready = await db.from('horoscope_requests').select(REPORT_FIELDS)
    .eq('phone', mobile).eq('status', 'sent').eq('wa_full_sent', false).not('report', 'is', null).gt('sent_at', since)
    .order('sent_at', { ascending: false }).limit(1).maybeSingle();
  if (ready.error) throw ready.error;
  if (!ready.data) return false;
  const request = ready.data as StoredRequest;
  const claimed = await db.from('horoscope_requests').update({ wa_full_sent: true }).eq('id', request.id).eq('wa_full_sent', false).select('id');
  if (claimed.error) throw claimed.error;
  if (!claimed.data?.length) return true;
  const paid = request.remedies_status === 'sent' && !!request.remedies;
  for (const chunk of whatsappChunks(whatsappReport(request.report ?? '', prices, paid))) await reply(chunk);
  if (paid) for (const chunk of whatsappChunks(`🙏 గాయత్రి వన్ · మీ గ్రహ దోషాలు & పూర్తి పరిహారాలు\n\n${request.remedies}`)) await reply(chunk);
  return true;
}

const ASKS_JATHAKAM = /జాతకం|జాతకము|jathakam|jatakam|horoscope/i;

/**
 * A short "నా జాతకం పంపండి" with no details (the site's jathakam / share button, or typed by hand): the latest report
 * written for this number in the last year goes back into the chat; with none, the details to send are asked.
 * Returns false for any other message.
 */
export async function answerPlainJathakamRequest(db: SupabaseClient, mobile: string, text: string, ask: string, reply: Send, now = new Date()) {
  if (text.length > 80 || !ASKS_JATHAKAM.test(text)) return false;
  const latest = await db.from('horoscope_requests').select(REPORT_FIELDS).eq('phone', mobile).eq('status', 'sent').not('report', 'is', null)
    .gt('sent_at', new Date(now.getTime() - 365 * 86_400_000).toISOString()).order('sent_at', { ascending: false }).limit(1).maybeSingle();
  if (latest.error) throw latest.error;
  if (!latest.data) { await reply(ask); return true; }
  const request = latest.data as StoredRequest;
  const prices = await readHoroscopePrices(db);
  const paid = request.remedies_status === 'sent' && !!request.remedies;
  for (const chunk of whatsappChunks(whatsappReport(request.report ?? '', prices, paid))) await reply(chunk);
  return true;
}

export type ReportDetails = { name: string; birthDate: string; birthTime: string | null; place: string | null; rashi: string | null; question: string | null };

/**
 * Reads the details message the site types into WhatsApp ("Hi, నా AI జాతకం రిపోర్ట్ కావాలి: • పేరు: …"), or the
 * same fields typed by hand ("పేరు: … పుట్టిన తేదీ: …").
 */
export function parseReportRequest(text: string): ReportDetails | null {
  if (!text.includes(REPORT_HEADER) && !(text.includes('పేరు') && text.includes('పుట్టిన తేదీ'))) return null;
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

const PAY_FIRST = `🙏 నమస్కారం! AI జాతకం కోసం ముందుగా ${SITE} లో "AI తో జాతకం చెప్పించుకోండి" నొక్కి, పేమెంట్ లేదా పాస్‌వర్డ్‌తో మీ వివరాలు నమోదు చేయండి.`;
const QUESTIONS_WORD = /ప్రశ్న|question/i;

/** Adds one paid question pack; the pack count in the condition makes a duplicate delivery add nothing. */
async function addQuestionPack(db: SupabaseClient, request: StoredRequest, paths: { screenshot?: string | null } = {}) {
  const updated = await db.from('horoscope_requests').update({
    question_credits: request.question_credits + QUESTIONS_PER_PACK, question_packs: request.question_packs + 1,
    ...(paths.screenshot ? { question_screenshot_path: paths.screenshot } : {}),
  }).eq('id', request.id).eq('question_packs', request.question_packs).select('question_credits');
  if (updated.error) throw updated.error;
  return updated.data?.[0]?.question_credits as number | undefined;
}

/**
 * Uses one question credit and answers. Returns null when the chart has no credits left (the caller asks for ₹).
 * The credit is taken first and only if unchanged, so a retried delivery never answers or bills the model twice.
 */
export async function spendQuestionCredit(db: SupabaseClient, request: StoredRequest, question: string, today: string) {
  if (request.question_credits <= 0) return null;
  const taken = await db.from('horoscope_requests').update({ question_credits: request.question_credits - 1, followups: request.followups + 1 })
    .eq('id', request.id).eq('question_credits', request.question_credits).select('id');
  if (taken.error) throw taken.error;
  if (!taken.data?.length) return { answer: null, left: request.question_credits };
  const qa = Array.isArray(request.qa) ? request.qa : [];
  try {
    const answer = await answerQuestion(request, request.report, qa, question, today);
    const next = [...qa, { q: question, a: answer, at: new Date().toISOString() }].slice(-MAX_QA);
    await db.from('horoscope_requests').update({ qa: next }).eq('id', request.id);
    return { answer, left: request.question_credits - 1 };
  } catch (error) {
    // The model failed, so the member keeps the credit.
    await db.from('horoscope_requests').update({ question_credits: request.question_credits }).eq('id', request.id).eq('question_credits', request.question_credits - 1);
    throw error;
  }
}

/**
 * The rest of the horoscope chat on WhatsApp, in order:
 * 1. a payment screenshot (image): with the word "ప్రశ్నలు" → 5 more questions for the latest chart; otherwise, while
 *    the remedies offer is open → full graha doshas & remedies; otherwise → 5 more questions. Accepted at once, as the owner asked;
 * 2. the site's details message (or the same fields typed by hand) → a fresh report with those details;
 * 3. a free-text question within 48 hours of the report → answered if the chart has paid questions left, else the ₹ offer.
 * Returns false when none apply, so the normal WhatsApp menu answers.
 */
export async function handleHoroscopeChat(db: SupabaseClient, message: { mobile: string; text: string; image: boolean; followUp: boolean }, reply: Send, now = new Date()) {
  const today = istDay(now);
  const prices = await readHoroscopePrices(db);

  if (message.image) {
    const since = new Date(now.getTime() - QUESTIONS_OPEN_DAYS * 86_400_000).toISOString();
    const latest = await db.from('horoscope_requests').select(REPORT_FIELDS).eq('phone', message.mobile).eq('status', 'sent')
      .gt('sent_at', since).order('sent_at', { ascending: false }).limit(1).maybeSingle();
    if (latest.error) throw latest.error;
    if (latest.data) {
      const request = latest.data as StoredRequest;
      const remediesOpen = ['offered', 'failed'].includes(request.remedies_status)
        && Date.parse(request.sent_at ?? '') > now.getTime() - REMEDIES_OPEN_DAYS * 86_400_000;
      if (remediesOpen && !QUESTIONS_WORD.test(message.text)) {
        const claimed = await db.from('horoscope_requests').update({ remedies_status: 'sending', remedies_paid_at: new Date().toISOString() })
          .eq('id', request.id).in('remedies_status', ['offered', 'failed']).select('id');
        if (claimed.error) throw claimed.error;
        if (!claimed.data?.length) return true;
        try {
          await reply('✅ మీ పేమెంట్ స్క్రీన్‌షాట్ అందింది. మీ గ్రహ దోషాలు & పూర్తి పరిహారాలు తయారవుతున్నాయి 🙏');
          const remedies = await writeRemedies(request, request.influence, today);
          for (const chunk of whatsappChunks(`🙏 గాయత్రి వన్ · మీ గ్రహ దోషాలు & పూర్తి పరిహారాలు\n\n${remedies}`)) await reply(chunk);
          await db.from('horoscope_requests').update({ remedies_status: 'sent', remedies }).eq('id', request.id);
        } catch (error) {
          console.error('[horoscope] remedies failed', error instanceof Error ? error.message : error);
          await db.from('horoscope_requests').update({ remedies_status: 'failed' }).eq('id', request.id);
          await reply('క్షమించండి 🙏 పరిహారాలు తయారు చేయడంలో ఆలస్యం జరిగింది. కొద్ది నిమిషాల తర్వాత అదే స్క్రీన్‌షాట్‌ను మళ్ళీ పంపండి.');
        }
        return true;
      }
      const credits = await addQuestionPack(db, request);
      if (credits !== undefined) await reply(`✅ మీ పేమెంట్ అందింది. ${request.full_name} గారి జాతకంపై మీకు ఇప్పుడు ${credits} ప్రశ్నలు ఉన్నాయి 🙏 మీ ప్రశ్న ఇక్కడే టైప్ చేసి పంపండి.`);
      return true;
    }
  }

  const details = parseReportRequest(message.text);
  if (details) {
    // While Payment Mode is ON, only a number that already has a paid or password report gets new ones on WhatsApp.
    if (prices.paymentMode) {
      const unlocked = await db.from('horoscope_requests').select('id', { count: 'exact', head: true }).eq('phone', message.mobile)
        .in('access', ['free_code', 'screenshot']).gt('created_at', new Date(now.getTime() - 365 * 86_400_000).toISOString());
      if (unlocked.error) throw unlocked.error;
      if (!unlocked.count) { await reply(PAY_FIRST); return true; }
    }
    const recent = await db.from('horoscope_requests').select('id', { count: 'exact', head: true }).eq('phone', message.mobile)
      .gt('created_at', new Date(now.getTime() - 86_400_000).toISOString());
    if (recent.error) throw recent.error;
    if ((recent.count ?? 0) >= DAILY_LIMIT_PER_PHONE) { await reply('ఈ నంబర్‌కు ఈరోజు జాతకాలు పూర్తయ్యాయి 🙏 రేపు మళ్ళీ పంపండి.'); return true; }
    const language = await db.from('horoscope_requests').select('language').eq('phone', message.mobile).order('created_at', { ascending: false }).limit(1).maybeSingle();
    const created = await db.from('horoscope_requests').insert({
      phone: message.mobile, full_name: details.name, birth_date: details.birthDate, birth_time: details.birthTime, birth_place: details.place,
      rashi: details.rashi, question: details.question, language: (language.data?.language as string | undefined) ?? 'te',
      access: prices.paymentMode ? 'repeat' : 'free', price: 0,
    }).select('id');
    if (created.error) throw created.error;
    return deliverWaitingHoroscope(db, message.mobile, reply, now);
  }

  const question = message.text.trim();
  if (!message.followUp || question.length < 4) return false;
  const latest = await db.from('horoscope_requests').select(REPORT_FIELDS).eq('phone', message.mobile).eq('status', 'sent')
    .gt('sent_at', new Date(now.getTime() - FOLLOWUP_HOURS * 3_600_000).toISOString()).order('sent_at', { ascending: false }).limit(1).maybeSingle();
  if (latest.error) throw latest.error;
  if (!latest.data) return false;
  const request = latest.data as StoredRequest;
  if (request.question_credits <= 0) {
    await reply(`🙏 ${request.full_name} గారి జాతకంపై ప్రశ్నలకు సమాధానం ఇవ్వడానికి:\n${questionsOffer(prices.questions)}\n\n(సేవల మెనూ కోసం "Hi" అని పంపండి)`);
    return true;
  }
  try {
    const result = await spendQuestionCredit(db, request, question.slice(0, 600), today);
    if (result?.answer) await reply(`${result.answer}\n\n(ఈ జాతకంపై ఇంకా ${result.left} ప్రశ్నలు మిగిలాయి · సేవల మెనూ కోసం "Hi")`);
  } catch (error) {
    console.error('[horoscope] question failed', error instanceof Error ? error.message : error);
    await reply('క్షమించండి 🙏 ఇప్పుడు సమాధానం ఇవ్వలేకపోయాం. కొద్దిసేపటి తర్వాత మళ్ళీ అడగండి (మీ ప్రశ్న లెక్కలోకి రాలేదు).');
  }
  return true;
}

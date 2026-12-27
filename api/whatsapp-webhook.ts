import { createHash, timingSafeEqual } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
// The `.js` extension is required: Vercel runs these functions as plain ES modules.
import { accountForMobile, supabaseAdmin, toIndianMobile } from './send-whatsapp.js';
import { GUIDE_CHOICE, MENU_TITLES, REFERRAL_ASK, hiReplyText, isMenuChoice, mainThenBulkKeys, menuReplyText, paymentLinkText, readSecondSim, readTemplates, referralThanks, reportSessionStatus, replyKeys, sendWithFailover, vehicleGuideText, type MenuChoice, type SecondSim } from './_whatsapp-config.js';
import { registerHelpText, registeredMessage } from './_onboarding.js';
import { deliverWaitingHoroscope, handleHoroscopeChat } from './_horoscope.js';
import { ASK_NEED, NEED_LIMIT, helpFoundText, helpListedText, helpThanks, needQueuedText } from './_community-help.js';

const YES_WORDS = new Set(['yes', 'yess', 'yes sir', 'ఎస్', 'అవును', 'అవునండి']);
const NEED_ANSWER_HOURS = 24;

const GREETINGS = new Set(['hi', 'hii', 'hiii', 'hai', 'hay', 'hello', 'helo', 'hlo', 'hallo', 'hey', 'gm', 'good', 'gud', 'morning', 'namaste', 'namasthe', 'namaskar', 'namaskaram', 'namaskaaram', 'హాయ్', 'హలో', 'హాయ్‌', 'నమస్కారం', 'నమస్కారాలు', 'నమస్తే', 'శుభోదయం', 'गुड', 'नमस्ते']);
const OPT_OUT = new Set(['no', 'stop', 'వద్దు']);
const MAX_BODY = 1000;

const PAY_WORDS = new Set(['pay', 'payment', 'subscribe', '749', 'చందా', 'పేమెంట్', 'పే']);
const DONT_KNOW = new Set(['తెలియదు', 'తెలీదు', 'teliyadu', 'teliyadhu', 'telidu', 'how']);

// Matched inside the message ("నేను ఎలా రిజిస్ట్రేషన్ చేసుకోవాలి", "Gayatri One link pampandi" …).
const REGISTER_PARTS = ['రిజిస్ట్రేషన్', 'రిజిస్టర్', 'రిజిస్ట్రేశన్', 'register', 'registration', 'జాయిన్', 'join', 'లింక్', 'link', 'డౌన్లోడ్', 'డౌన్ లోడ్', 'download', 'ఇన్స్టాల్', 'install'];
const REGISTER_WORDS = new Set(['ఎలా', 'ela', 'yela']);
const WHERE_PARTS = ['ఏ ఊరు', 'ఏ ఊరి', 'ఏ ఊర్', 'ఎక్కడ', 'where', 'ekkada', 'e ooru'];

type Reply = 'hi' | `menu_${MenuChoice}` | 'pay' | 'dont_know' | 'register' | 'where' | 'referrals' | 'ok' | 'yes' | 'opt_out' | 'none';

/** 10-digit Indian mobiles in a message ("98765 43210", "+91-9876543210" …), at most 10, each once. */
export function extractPhones(text: string) {
  // Single spaces/dashes inside one number are fine; separate numbers on separate lines never merge.
  const found = [...text.matchAll(/(?<!\d)(?:\+?91[ -]?|0)?([6-9](?:[ -]?\d){9})(?!\d)/g)].map(match => match[1]!.replace(/\D/g, ''));
  return [...new Set(found)].slice(0, 10);
}

function verified(header: unknown, secret: string | undefined) {
  const given = String(Array.isArray(header) ? header[0] : header ?? '');
  if (!secret || !given) return false;
  const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest();
  return timingSafeEqual(digest(given), digest(secret));
}

/** "Ok.", " OK 👍", "1)" → "ok", "ok", "1". */
export function replyWord(text: string) {
  return text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

export function classify(text: string, firstMessage: boolean): Reply {
  // "1️⃣" (keycap emoji) counts as "1"; "డౌన్‌లోడ్" (with the invisible joiner) matches "డౌన్లోడ్".
  const word = replyWord(text.replace(/[\uFE0F\u20E3\u200C\u200D]/g, ''));
  const first = word.split(' ')[0] ?? '';
  const words = word.split(' ');
  if (OPT_OUT.has(word)) return 'opt_out';
  if (word === 'ok' || word === 'okay' || word === 'ఓకే' || word.startsWith('ok ')) return 'ok';
  if (YES_WORDS.has(word)) return 'yes';
  if (isMenuChoice(word)) return `menu_${word}`;
  if (PAY_WORDS.has(word) || PAY_WORDS.has(first) || word.includes('పేమెంట్ చేస్తా')) return 'pay';
  if (DONT_KNOW.has(word) || DONT_KNOW.has(first) || word.includes('ఎలా పెట్టాలి')) return 'dont_know';
  if (WHERE_PARTS.some(part => word.includes(part))) return 'where';
  if (REGISTER_PARTS.some(part => word.includes(part)) || words.some(token => REGISTER_WORDS.has(token))) return 'register';
  if (extractPhones(text).length) return 'referrals';
  if (GREETINGS.has(word) || GREETINGS.has(word.split(' ')[0] ?? '') || firstMessage) return 'hi';
  return 'none';
}

/**
 * Shortly after a horoscope report, ordinary sentences are questions for the astrologer. Menu numbers, Hi/OK/yes,
 * payment words and STOP keep their usual meaning, so the menu is always one "Hi" away.
 */
export const isHoroscopeQuestion = (kind: Reply) => !['hi', 'ok', 'yes', 'pay', 'opt_out'].includes(kind) && !kind.startsWith('menu_');

type Stage = 'ask_town' | 'ask_work' | 'registered';
type Send = (text: string) => Promise<void>;

const ASK_TOWN = '👉 మిమ్మల్ని రిజిస్టర్ చేయడానికి — మీ ఊరి పేరు ఏమిటి? (ఉదా: కాకినాడ, రాంనగర్)';
const ASK_WORK = 'ధన్యవాదాలు 🙏 మీరు చేసే పని (వృత్తి) ఏమిటి?\nఉదా: ఎలక్ట్రీషియన్, ప్లంబర్, డ్రైవర్, లారీ ఓనర్, మేసన్, బిజినెస్';

const SITE = 'https://gayatrione.com';
export const WHERE_REPLY = `నమస్కారం అన్నయ్యా! మాది మంచిర్యాల (తెలంగాణ), కానీ మా గాయత్రి వన్ (${SITE}) సేవలు అన్ని ఊర్లలో పనిచేస్తాయి. మీ ఊరు పేరు చెప్పండి, మీ ఊరి పనుల వివరాలు పంపుతాము`;
const FALLBACK_REPLY = `నమస్కారం అన్నయ్యా 🙏 గాయత్రి వన్ కి స్వాగతం!\n👉 రిజిస్ట్రేషన్ కోసం "రిజిస్ట్రేషన్" అని, సేవల మెనూ కోసం "Hi" అని పంపండి.\n\n🌐 ${SITE}`;
const FALLBACK_GAP_HOURS = 6;

/** Every reply carries the site link. */
export const withSiteLink = (text: string) => text.includes('gayatrione.com') ? text : `${text}\n\n🌐 ${SITE}`;

/**
 * "రిజిస్ట్రేషన్" / "మీది ఏ ఊరు": half-way registrations hear the pending question again; anyone whose town we
 * don't know yet is asked it (that answer continues the normal registration: work → account → setup link).
 */
async function askTownIfMissing(db: SupabaseClient, mobile: string, stage: Stage | undefined, town: string | null, reply: Send, askAloud: boolean) {
  if (stage === 'ask_town' || stage === 'ask_work') { if (askAloud || stage === 'ask_work') await reply(stage === 'ask_town' ? ASK_TOWN : ASK_WORK); return; }
  if (town) return;
  await db.from('whatsapp_onboarding').upsert({ phone: mobile, stage: 'ask_town', updated_at: new Date().toISOString() }, { onConflict: 'phone' });
  if (askAloud) await reply(ASK_TOWN);
}

/** A message we have no answer for: a short help line with the link, at most once every 6 hours per number. */
async function fallbackReply(db: SupabaseClient, mobile: string, reply: Send) {
  const since = new Date(Date.now() - FALLBACK_GAP_HOURS * 3_600_000).toISOString();
  const recent = await db.from('whatsapp_inbound').select('message_id', { count: 'exact', head: true }).eq('phone', mobile).eq('reply_kind', 'none').gte('created_at', since);
  // This message is already logged, so 1 means it is the first unanswered one in the window.
  if ((recent.count ?? 0) <= 1) await reply(FALLBACK_REPLY);
}

/** A town or work answer: 2-60 characters with at least one letter, no links. */
export function cleanAnswer(text: string) {
  const value = text.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (value.length < 2 || value.length > 60 || /https?:|www\./i.test(value) || !/\p{L}/u.test(value)) return null;
  return value;
}

/** The account already holding this number (site sign-up), if any. */
async function existingAccount(db: SupabaseClient, mobile: string) {
  const verified = await db.from('phone_verifications').select('user_id').eq('phone', mobile).maybeSingle();
  if (verified.data?.user_id) return verified.data.user_id as string;
  const holders = await db.from('profiles').select('id').or(`phone.eq.${mobile},phone.eq.+91${mobile},phone.eq.91${mobile},phone.eq.0${mobile}`).limit(2);
  return holders.data?.length === 1 ? holders.data[0]!.id as string : null;
}

const hasDevice = async (db: SupabaseClient, userId: string | null) =>
  !!userId && ((await db.from('push_devices').select('id', { count: 'exact', head: true }).eq('user_id', userId)).count ?? 0) > 0;

/**
 * After the welcome video: new numbers are asked their town (then work); people already registered get the
 * app setup link instead (only while the bell is not yet allowed on their phone).
 */
async function startOnboarding(db: SupabaseClient, mobile: string, stage: Stage | undefined, reply: Send) {
  // Half-way through registering: ask the pending question again. New numbers just pick from the menu.
  if (stage === 'ask_town' || stage === 'ask_work') { await reply(stage === 'ask_town' ? ASK_TOWN : ASK_WORK); return; }
  const userId = stage === 'registered' ? await onboardedUser(db, mobile) : await existingAccount(db, mobile);
  if (stage !== 'registered' && !userId) return;
  if (!stage) await adoptAccount(db, mobile, userId!, null);
  if (!(await hasDevice(db, userId))) await reply(registeredMessage(mobile));
}

const onboardedUser = async (db: SupabaseClient, mobile: string) =>
  (await db.from('whatsapp_onboarding').select('user_id').eq('phone', mobile).maybeSingle()).data?.user_id as string | null ?? null;

/** Someone who signed up on the site writes on WhatsApp: record them as registered (no questions). */
async function adoptAccount(db: SupabaseClient, mobile: string, userId: string, choice: MenuChoice | null) {
  const location = (await db.from('profiles').select('location').eq('id', userId).maybeSingle()).data?.location as string | null;
  await db.from('whatsapp_onboarding').insert({ phone: mobile, user_id: userId, stage: 'registered', registered_at: new Date().toISOString(), town: cleanAnswer(location ?? ''), menu_choice: choice, work: choice ? MENU_TITLES[choice] : null });
}

/**
 * Reply 1-8 (after the video): registered people just switch category; site accounts are recorded; new
 * numbers are asked their town, and that answer registers them in this category.
 */
async function menuOnboarding(db: SupabaseClient, mobile: string, stage: Stage | undefined, choice: MenuChoice, reply: Send) {
  // The app guide (8) is not a category: same follow-up as "Hi" (pending question, or the setup link).
  if (choice === GUIDE_CHOICE) { await startOnboarding(db, mobile, stage, reply); return; }
  const now = new Date().toISOString();
  if (stage === 'registered') {
    await db.from('whatsapp_onboarding').update({ menu_choice: choice, updated_at: now }).eq('phone', mobile);
    return;
  }
  if (stage === 'ask_work') {
    await db.from('whatsapp_onboarding').update({ menu_choice: choice, updated_at: now }).eq('phone', mobile);
    await register(db, mobile, MENU_TITLES[choice], reply);
    return;
  }
  const userId = stage ? null : await existingAccount(db, mobile);
  if (userId) {
    await adoptAccount(db, mobile, userId, choice);
    if (!(await hasDevice(db, userId))) await reply(registeredMessage(mobile));
    return;
  }
  await db.from('whatsapp_onboarding').upsert({ phone: mobile, stage: 'ask_town', menu_choice: choice, updated_at: now }, { onConflict: 'phone' });
  await reply(ASK_TOWN);
}

/** Account created (same account type as WhatsApp login) → setup link → ask for 5 fellow workers' numbers. */
async function register(db: SupabaseClient, mobile: string, work: string, reply: Send) {
  let userId: string | null = null;
  try {
    // The message came from this WhatsApp number, which proves it just like the login code does.
    userId = await accountForMobile(db, mobile);
    const town = (await db.from('whatsapp_onboarding').select('town').eq('phone', mobile).maybeSingle()).data?.town as string | null;
    if (town) await db.from('profiles').update({ location: town }).eq('id', userId).or('location.is.null,location.eq.');
  } catch (error) {
    // Still registered for WhatsApp alerts; the account is made when they log in on the site.
    console.error('[whatsapp-webhook] account not created', error instanceof Error ? error.message : error);
  }
  const now = new Date().toISOString();
  await db.from('whatsapp_onboarding').update({ work, user_id: userId, stage: 'registered', registered_at: now, updated_at: now, referral_asked_at: now }).eq('phone', mobile);
  await reply(registeredMessage(mobile));
  await reply(REFERRAL_ASK);
}

/** Answer to "which service do you need?": village members are asked for numbers (community help alert). */
async function answerNeed(db: SupabaseClient, mobile: string, town: string | null, text: string, reply: Send) {
  const category = cleanAnswer(text)?.slice(0, 40);
  if (!category) { await reply(ASK_NEED); return; }
  await db.from('whatsapp_onboarding').update({ need_asked_at: null, updated_at: new Date().toISOString() }).eq('phone', mobile);
  if (!town) return;
  const userId = (await db.from('whatsapp_onboarding').select('user_id').eq('phone', mobile).maybeSingle()).data?.user_id as string | null ?? null;
  const { data, error } = await db.rpc('queue_help_alert', { _town: town, _category: category, _user: userId, _phone: mobile, _source: 'whatsapp' });
  if (error) throw error;
  await reply(data ? needQueuedText(town, category) : NEED_LIMIT);
}

/** Numbers from a member who got a help alert in the last 72 hours; false when there was none. */
async function saveHelpNumbers(db: SupabaseClient, mobile: string, text: string, reply: Send) {
  const { data, error } = await db.rpc('save_help_suggestions', { _member: mobile, _phones: extractPhones(text) });
  if (error) throw error;
  if (!data) return false;
  const counts = data as { new: number; duplicate: number; limited: number; category: string };
  if (counts.new + counts.duplicate + counts.limited > 0) await reply(helpThanks(counts));
  return true;
}

/** YES from a suggested number: listed in village search, and the person who needed it is told. */
async function acceptHelp(db: SupabaseClient, mobile: string, reply: Send) {
  const { data, error } = await db.rpc('accept_help_suggestion', { _phone: mobile });
  if (error) throw error;
  if (!data) return false;
  const listed = data as { town: string; category: string; requester_phone: string | null };
  await reply(helpListedText(listed.town, listed.category));
  if (listed.requester_phone) {
    const sent = await sendWithFailover(await mainThenBulkKeys(db), listed.requester_phone, helpFoundText(listed.town, listed.category, mobile));
    if (!sent.ok) console.error('[whatsapp-webhook] requester not told', sent.error);
  }
  return true;
}

/** Town answer → registered in the chosen menu category (older chats without a choice are asked their work). */
async function continueOnboarding(db: SupabaseClient, mobile: string, stage: 'ask_town' | 'ask_work', text: string, reply: Send) {
  const answer = cleanAnswer(text);
  if (!answer) { await reply(stage === 'ask_town' ? ASK_TOWN : ASK_WORK); return; }
  if (stage === 'ask_work') { await register(db, mobile, answer, reply); return; }
  const row = await db.from('whatsapp_onboarding').update({ town: answer, updated_at: new Date().toISOString() }).eq('phone', mobile).select('menu_choice').maybeSingle();
  const choice = row.data?.menu_choice as string | null | undefined;
  if (choice && isMenuChoice(choice)) { await register(db, mobile, MENU_TITLES[choice], reply); return; }
  await db.from('whatsapp_onboarding').update({ stage: 'ask_work' }).eq('phone', mobile);
  await reply(ASK_WORK);
}

/** Numbers sent by a registered person: new ones saved (one invitation each, later), known ones counted. */
async function saveReferrals(db: SupabaseClient, mobile: string, text: string, reply: Send) {
  const { data, error } = await db.rpc('save_whatsapp_referrals', { _referrer: mobile, _phones: extractPhones(text) });
  if (error) throw error;
  const counts = data as { new: number; duplicate: number; limited: number };
  if (counts.new + counts.duplicate + counts.limited > 0) await reply(referralThanks(counts));
}

type IncomingMessage = { id: string; mobile: string; text: string; image: boolean };

function incomingMessages(body: any): IncomingMessage[] {
  if (!body || (body.event !== 'messages.received' && body.event !== 'messages.upsert')) return [];
  const raw = body.data?.messages;
  const list: any[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list.flatMap(message => {
    const key = message?.key ?? {};
    if (key.fromMe === true || typeof key.id !== 'string') return [];
    const jid = typeof key.remoteJid === 'string' && key.remoteJid.endsWith('@s.whatsapp.net') ? key.remoteJid.split('@')[0] : null;
    const mobile = toIndianMobile(key.cleanedSenderPn ?? String(key.senderPn ?? '').split('@')[0] ?? jid) ?? toIndianMobile(jid);
    if (!mobile) return [];
    const imageMessage = message.message?.imageMessage;
    const text = String(message.messageBody ?? message.message?.conversation ?? message.message?.extendedTextMessage?.text ?? imageMessage?.caption ?? '').slice(0, MAX_BODY);
    // A photo (a payment screenshot for the horoscope remedies) arrives as an imageMessage, sometimes with a caption.
    return [{ id: key.id.slice(0, 128), mobile, text, image: !!imageMessage || message.type === 'image' }];
  });
}

/** `?sim=2` is the New SIM's webhook address; anything else is the Main SIM (7032436036). */
export const webhookSim = (query: unknown) => {
  const value = (query as Record<string, unknown> | undefined)?.['sim'];
  return (Array.isArray(value) ? value[0] : value) === '2' ? 'second' : 'main';
};

/**
 * WaSender webhook for the Main SIM (7032436036) and the New SIM (Admin Settings, `?sim=2`). Replies go back
 * from the SIM the person wrote to, and only if it is blocked or fails from the other SIMs: "Hi"/greeting or a
 * first message → 1-8 menu; "1"-"8" → that option's saved video + site, then town → automatic registration →
 * app setup link → request for 5 numbers (8 = app guide, no registration); numbers sent → new/known counts;
 * "పేమెంట్ చేస్తాను"/"Pay"/"749" → payment link; "తెలియదు" → vehicle post guide video; "OK" → recorded;
 * "NO"/"STOP" → opted out at once. Each message is handled once.
 */
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const db = supabaseAdmin();
  if (!db) return res.status(503).json({ error: 'WHATSAPP_NOT_CONFIGURED' });

  let sim: SecondSim | null = null;
  if (webhookSim(req.query) === 'second') {
    sim = await readSecondSim(db);
    if (!sim) return res.status(503).json({ error: 'SECOND_SIM_NOT_CONFIGURED' });
  } else if (!process.env['WASENDER_API_KEY']) return res.status(503).json({ error: 'WHATSAPP_NOT_CONFIGURED' });
  // The New SIM may have its own webhook secret in WaSender; without one it uses the main secret.
  const secret = sim?.webhookSecret || process.env['WASENDER_WEBHOOK_SECRET'];
  if (!secret) return res.status(500).json({ error: 'WEBHOOK_NOT_CONFIGURED' });
  if (!verified(req.headers?.['x-webhook-signature'], secret)) {
    // A signed call that does not match means WaSender's webhook secret no longer matches ours: every "Hi" goes
    // unanswered until it is fixed, so ring the admin bell (one deduplicated alert; unsigned probes stay silent).
    if (req.headers?.['x-webhook-signature']) {
      const which = sim ? 'SIM 2' : 'Main SIM';
      console.error('[whatsapp-webhook] signature mismatch', which);
      await db.rpc('raise_admin_alert', {
        _kind: 'whatsapp', _key: `whatsapp:webhook-signature:${sim ? 'second' : 'main'}`,
        _te: `🚨 WhatsApp రిప్లైలు ఆగిపోయాయి (${which}): WaSender webhook secret సరిపోలడం లేదు`,
        _en: `WhatsApp replies stopped (${which}): WaSender webhook secret does not match WASENDER_WEBHOOK_SECRET`,
        _details: 'WaSender dashboard → Session → Webhook Secret must equal the app\'s WASENDER_WEBHOOK_SECRET (or the SIM 2 secret in Admin Settings).',
      }).then(() => {}, () => {});
    }
    return res.status(401).json({ error: 'Invalid signature' });
  }

  const body = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch { return null; } })() : req.body;
  const handled: Reply[] = [];
  // WaSender reports the SIM's login state: logged out / disconnected rings the admin, connected clears it.
  if (body?.event === 'session.status') {
    const which = sim ? 'SIM 2' : 'Main SIM';
    await reportSessionStatus(db, sim ? 'second' : 'main', which, String(body?.data?.status ?? body?.status ?? ''));
    return res.status(200).json({ received: true, handled: ['session_status'] });
  }
  try {
    for (const message of incomingMessages(body)) {
      const earlier = await db.from('whatsapp_inbound').select('message_id', { count: 'exact', head: true }).eq('phone', message.mobile);
      const kind = classify(message.text, (earlier.count ?? 0) === 0);
      const logged = await db.from('whatsapp_inbound').insert({ message_id: message.id, phone: message.mobile, body: message.text, reply_kind: kind });
      // Retried delivery of a message we already handled.
      if (logged.error?.code === '23505') continue;
      if (logged.error) throw logged.error;

      // The SIM the person wrote to first; if it is blocked or fails, the other SIMs in turn.
      const reply = async (text: string) => {
        const sent = await sendWithFailover(await replyKeys(db, sim), message.mobile, withSiteLink(text));
        if (!sent.ok) console.error('[whatsapp-webhook] reply failed', sent.error);
      };
      const onboarding = await db.from('whatsapp_onboarding').select('stage, town, need_asked_at').eq('phone', message.mobile).maybeSingle();
      const stage = onboarding.data?.stage as Stage | undefined;
      const needAskedAt = onboarding.data?.need_asked_at as string | null | undefined;
      const awaitingNeed = stage === 'registered' && !!needAskedAt && Date.now() - Date.parse(needAskedAt) < NEED_ANSWER_HOURS * 3_600_000;

      if (kind === 'opt_out') {
        const saved = await db.from('whatsapp_opt_outs').upsert({ phone: message.mobile }, { onConflict: 'phone', ignoreDuplicates: true });
        if (saved.error) throw saved.error;
        await db.from('help_suggestions').update({ status: 'declined', answered_at: new Date().toISOString() }).eq('phone', message.mobile).eq('status', 'pending');
      } else if (await deliverWaitingHoroscope(db, message.mobile, reply)) {
        // The details message sent from the AI horoscope form: their report goes back instead of the menu.
      } else if (await handleHoroscopeChat(db, { mobile: message.mobile, text: message.text, image: message.image, followUp: isHoroscopeQuestion(kind) }, reply)) {
        // Remedies screenshot, a fresh report from an unlocked number, or a follow-up question to the astrologer.
      } else if (kind === 'yes' && await acceptHelp(db, message.mobile, reply)) {
        // Listed in village search.
      } else if (kind === 'referrals' && await saveHelpNumbers(db, message.mobile, message.text, reply)) {
        // Numbers for a community help alert.
      } else if (awaitingNeed && (kind === 'none' || kind === 'yes')) {
        await answerNeed(db, message.mobile, onboarding.data?.town as string | null, message.text, reply);
      } else if (kind === 'ok') {
        await db.from('whatsapp_confirmations').insert({ phone: message.mobile, message_id: message.id });
        const today = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
        await db.from('daily_work_alert_log').update({ confirmed_at: new Date().toISOString() }).eq('day', today).eq('phone', message.mobile).is('confirmed_at', null);
      } else if (kind === 'pay') {
        await reply(paymentLinkText(message.mobile));
      } else if (kind === 'dont_know') {
        await reply(vehicleGuideText(await readTemplates(db)));
      } else if (kind === 'register') {
        // Setup link with their number + yellow bell steps → guide video and menu → their town (if not known yet).
        await reply(registerHelpText(message.mobile));
        await reply(hiReplyText(await readTemplates(db)));
        await askTownIfMissing(db, message.mobile, stage, onboarding.data?.town as string | null, reply, true);
      } else if (kind === 'where') {
        // The reply itself asks for their town.
        await reply(WHERE_REPLY);
        await askTownIfMissing(db, message.mobile, stage, onboarding.data?.town as string | null, reply, false);
      } else if (kind === 'referrals' && (stage === 'registered' || (!stage && await existingAccount(db, message.mobile)))) {
        await saveReferrals(db, message.mobile, message.text, reply);
      } else if (kind === 'hi' || kind === 'referrals' || (kind === 'yes' && !stage)) {
        await reply(hiReplyText(await readTemplates(db)));
        await startOnboarding(db, message.mobile, stage, reply);
      } else if (kind.startsWith('menu_')) {
        const choice = kind.slice(5) as MenuChoice;
        await reply(menuReplyText(await readTemplates(db), choice));
        await menuOnboarding(db, message.mobile, stage, choice, reply);
      } else if (stage === 'ask_town' || stage === 'ask_work') {
        await continueOnboarding(db, message.mobile, stage, message.text, reply);
      } else if (kind === 'none') {
        await fallbackReply(db, message.mobile, reply);
      }
      handled.push(kind);
    }
    return res.status(200).json({ received: true, handled });
  } catch (error) {
    console.error('[whatsapp-webhook] failed', error instanceof Error ? error.message : error);
    // 200 so WaSender does not keep retrying a message that already reached our log.
    return res.status(200).json({ received: true, error: 'PROCESSING_FAILED' });
  }
}

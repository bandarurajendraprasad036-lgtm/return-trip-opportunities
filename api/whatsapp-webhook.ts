import type { SupabaseClient } from '@supabase/supabase-js';
// The `.js` extension is required: Vercel runs these functions as plain ES modules.
import { accountForMobile, supabaseAdmin, toIndianMobile } from './send-whatsapp.js';
import { GUIDE_CHOICE, MENU_TITLES, REFERRAL_ASK, hiReplyText, isMenuChoice, menuReplyText, paymentLinkText, readTemplates, referralThanks, sendNotice, sendReply, vehicleGuideText, type MenuChoice } from './_whatsapp-config.js';
import { readAuthkeyConfig, tokenMatches } from './_authkey.js';
import { registerHelpText, registeredMessage } from './_onboarding.js';
import { answerPlainJathakamRequest, deliverWaitingHoroscope, handleHoroscopeChat } from './_horoscope.js';
import { confirmMemberLogin } from './_member-login.js';
import { handleRashiRequest } from './_rashi.js';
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
/** After the Hi menu: how to get the free 2027 report right here (read by parseReportRequest in _horoscope.ts). */
export const HOROSCOPE_HINT = `🔮 ఉచిత 2027 AI జాతకం కావాలా? ఈ వివరాలు ఇక్కడే పంపండి:\nపేరు: …\nపుట్టిన తేదీ: DD-MM-YYYY\nపుట్టిన సమయం: HH:MM (తెలిస్తే)\nఊరు / రాశి: …\n\n♈ ఒక రాశి 2027 ఫలాలు కావాలంటే: "2027 ధనస్సు రాశి ఫలాలు కావాలి" అని పంపండి.`;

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
    const sent = await sendNotice(db, listed.requester_phone, helpFoundText(listed.town, listed.category, mobile));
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

export type IncomingMessage = { id: string; mobile: string; text: string; image: boolean; name?: string | null };

const str = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');

/** Text of one message in either shape: Meta's `{ text: { body } }` / button / list reply, or a flat `message` field. */
function messageText(message: Record<string, any>) {
  const nested = message['text'];
  return str(typeof nested === 'object' && nested ? nested.body : nested)
    || str(message['interactive']?.button_reply?.title) || str(message['interactive']?.list_reply?.title) || str(message['button']?.text)
    || str(message['image']?.caption) || str(message['document']?.caption)
    || str(message['message']) || str(message['body']) || str(message['msg']) || str(message['content']) || str(message['caption']);
}

/**
 * Messages from an Authkey incoming webhook. Authkey forwards Meta's WhatsApp Cloud format
 * (`entry[].changes[].value.messages[]`); a flat `{ mobile, message, message_type }` body (one or a list) is read too.
 * Delivery / read status callbacks and our own brand number's messages are ignored.
 */
export function incomingMessages(body: unknown, brandNumber = ''): IncomingMessage[] {
  if (!body || typeof body !== 'object') return [];
  const record = body as Record<string, any>;
  const own = brandNumber.replace(/\D/g, '').slice(-10);
  const candidates: Record<string, any>[] = [];
  // Meta sends the sender's WhatsApp profile name beside the message, in `contacts`.
  const names = new Map<string, string>();
  for (const entry of Array.isArray(record['entry']) ? record['entry'] : []) {
    for (const change of Array.isArray(entry?.changes) ? entry.changes : []) {
      for (const contact of Array.isArray(change?.value?.contacts) ? change.value.contacts : []) {
        const name = str(contact?.profile?.name);
        if (name) names.set(str(contact?.wa_id).slice(-10), name);
      }
      for (const message of Array.isArray(change?.value?.messages) ? change.value.messages : []) candidates.push(message);
    }
  }
  if (!candidates.length) {
    const list = Array.isArray(record['messages']) ? record['messages'] : Array.isArray(record['data']) ? record['data'] : Array.isArray(body) ? body as unknown[] : [record['data'] && typeof record['data'] === 'object' ? record['data'] : record];
    for (const item of list) if (item && typeof item === 'object') candidates.push(item as Record<string, any>);
  }
  return candidates.flatMap(message => {
    if (message['statuses'] || message['fromMe'] === true || message['from_me'] === true || /^(sent|delivered|read|failed)$/i.test(str(message['status'])) && !messageText(message)) return [];
    const from = message['from'] ?? message['mobile'] ?? message['sender'] ?? message['wa_id'] ?? message['customer_number'] ?? message['phone'] ?? message['number'] ?? message['contact'];
    const mobile = toIndianMobile(str(from).split('@')[0]);
    if (!mobile || mobile === own) return [];
    const type = str(message['type'] ?? message['message_type'] ?? message['messageType']).toLowerCase();
    const image = type === 'image' || !!message['image'] || (/^https?:\/\//.test(str(message['media_url'])) && /image|jpe?g|png|webp/i.test(`${type} ${str(message['media_url'])} ${str(message['mime_type'])}`));
    const text = messageText(message).slice(0, MAX_BODY);
    if (!text && !image) return [];
    const id = str(message['id'] ?? message['message_id'] ?? message['wamid'] ?? message['msgid'] ?? message['LogID'] ?? message['logid'])
      // No id from the provider: same sender + same text + same minute counts as one message, so a retry is not answered twice.
      || `ak:${mobile}:${Math.floor(Number(message['timestamp'] ?? Date.now() / 1000) / 60)}:${text.slice(0, 40)}`;
    const name = names.get(mobile) || str(message['profile_name'] ?? message['sender_name'] ?? message['name'] ?? message['pushName']) || null;
    return [{ id: id.slice(0, 128), mobile, text, image, ...(name ? { name: name.slice(0, 80) } : {}) }];
  });
}

const firstValue = (value: unknown) => str(Array.isArray(value) ? value[0] : value);

/**
 * Authkey incoming webhook for the official number 917995799088 (`/api/whatsapp/webhook?token=…`, URL shown in
 * Admin Settings). Every reply goes back as free text inside WhatsApp's 24-hour window: "Hi"/greeting or a first
 * message → 1-8 menu; "1"-"8" → that option's saved video + site, then town → automatic registration → app setup
 * link → request for 5 numbers (8 = app guide, no registration); numbers sent → new/known counts; AI horoscope
 * details, remedies screenshot and follow-up questions → astrologer; "పేమెంట్ చేస్తాను"/"Pay"/"749" → payment link;
 * "తెలియదు" → vehicle post guide video; "OK" → recorded; "NO"/"STOP" → opted out at once. Each message is handled once.
 */
/**
 * Automatic WhatsApp replies to messages sent to 917995799088 are switched off, so the webhook never spends Authkey
 * balance (or Gemini calls). Every sender's number and name are still saved, "STOP" still opts out and "OK" still
 * confirms the daily alert. Set to true to bring back the menus, rashi, jathakam and onboarding replies.
 */
export const AUTO_REPLIES_ENABLED = false;

/** "OK" to the morning work alert: recorded only, nothing is sent back. */
async function recordOk(db: SupabaseClient, mobile: string, messageId: string) {
  await db.from('whatsapp_confirmations').insert({ phone: mobile, message_id: messageId });
  const today = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  await db.from('daily_work_alert_log').update({ confirmed_at: new Date().toISOString() }).eq('day', today).eq('phone', mobile).is('confirmed_at', null);
}

export default async function handler(req: any, res: any) {
  const db = supabaseAdmin();
  if (!db) return res.status(503).json({ error: 'WHATSAPP_NOT_CONFIGURED' });
  const config = await readAuthkeyConfig(db);
  // No token saved yet means no one can post here (fail closed): open Admin Settings once to create it.
  if (!config.webhookToken) return res.status(503).json({ error: 'WEBHOOK_NOT_CONFIGURED' });
  const query = (req.query ?? {}) as Record<string, unknown>;
  const authHeader = String(req.headers?.authorization ?? '').replace(/^Bearer\s+/i, '');
  const token = firstValue(query['token']) || firstValue(req.headers?.['x-webhook-token']) || authHeader;
  if (!tokenMatches(token, config.webhookToken)) return res.status(401).json({ error: 'UNAUTHORIZED' });
  // Meta-style URL verification, used by some dashboards when the webhook URL is saved.
  if (req.method === 'GET') return res.status(200).send(firstValue(query['hub.challenge']) || 'ok');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const body = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch { return null; } })() : req.body;
  const handled: Reply[] = [];
  const messages = incomingMessages(body, config.brandNumber);
  if (!messages.length && body && typeof body === 'object' && !(body as Record<string, unknown>)['entry']) {
    // Field names only (never values): enough to adjust the parser if Authkey ever sends another shape.
    console.error('[whatsapp-webhook] no message found; payload keys:', Object.keys(body as object).slice(0, 20).join(','));
  }
  try {
    for (const message of messages) {
      const earlier = await db.from('whatsapp_inbound').select('message_id', { count: 'exact', head: true }).eq('phone', message.mobile);
      const kind = classify(message.text, (earlier.count ?? 0) === 0);
      // Every sender's WhatsApp number (and profile name, when WhatsApp shares it) is kept permanently.
      const row = { message_id: message.id, phone: message.mobile, body: message.text, reply_kind: kind };
      const senderName = message.name?.trim().slice(0, 120) || null;
      let logged = await db.from('whatsapp_inbound').insert((senderName ? { ...row, sender_name: senderName } : row) as typeof row);
      // Before migration 0247 adds sender_name, the number alone is still saved.
      if (senderName && logged.error && /sender_name/.test(logged.error.message ?? '')) logged = await db.from('whatsapp_inbound').insert(row);
      // Retried delivery of a message we already handled.
      if (logged.error?.code === '23505') continue;
      if (logged.error) throw logged.error;

      const reply = async (text: string) => {
        // Belt and braces: with auto-replies off nothing is ever sent from here, so no Authkey balance is used.
        if (!AUTO_REPLIES_ENABLED) return;
        const sent = await sendReply(db, message.mobile, withSiteLink(text));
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
      } else if (!AUTO_REPLIES_ENABLED) {
        // Only the free bookkeeping runs: the number and name are already saved above; "OK" still confirms the daily alert.
        if (kind === 'ok') await recordOk(db, message.mobile, message.id);
      } else if (await confirmMemberLogin(db, message.mobile, message.name ?? null, message.text, reply)) {
        // The site's green button: this number becomes a member and that browser signs in.
      } else if (await handleRashiRequest(db, message.mobile, message.text, reply)) {
        // "2027 ధనస్సు రాశి ఫలాలు కావాలి" from the site's rashi button.
      } else if (await deliverWaitingHoroscope(db, message.mobile, reply)) {
        // The details message sent from the AI horoscope form: their report goes back instead of the menu.
      } else if (await handleHoroscopeChat(db, { mobile: message.mobile, text: message.text, image: message.image, followUp: isHoroscopeQuestion(kind) }, reply)) {
        // Remedies screenshot, a fresh report from an unlocked number, or a follow-up question to the astrologer.
      } else if (await answerPlainJathakamRequest(db, message.mobile, message.text, HOROSCOPE_HINT, reply)) {
        // "నా జాతకం పంపండి" without details: their latest report again, or the details to send.
      } else if (kind === 'yes' && await acceptHelp(db, message.mobile, reply)) {
        // Listed in village search.
      } else if (kind === 'referrals' && await saveHelpNumbers(db, message.mobile, message.text, reply)) {
        // Numbers for a community help alert.
      } else if (awaitingNeed && (kind === 'none' || kind === 'yes')) {
        await answerNeed(db, message.mobile, onboarding.data?.town as string | null, message.text, reply);
      } else if (kind === 'ok') {
        await recordOk(db, message.mobile, message.id);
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
        if (kind === 'hi') await reply(HOROSCOPE_HINT);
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
    // 200 so Authkey does not keep retrying a message that already reached our log.
    return res.status(200).json({ received: true, error: 'PROCESSING_FAILED' });
  }
}

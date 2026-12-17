import { createHash, timingSafeEqual } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
// The `.js` extension is required: Vercel runs these functions as plain ES modules.
import { accountForMobile, supabaseAdmin, toIndianMobile } from './send-whatsapp.js';
import { hiReplyText, mainThenBulkKeys, menuReplyText, readTemplates, sendWithFailover, type MenuChoice } from './_whatsapp-config.js';
import { registeredMessage } from './_onboarding.js';

const GREETINGS = new Set(['hi', 'hii', 'hiii', 'hello', 'helo', 'hey', 'namaste', 'namaskaram', 'హాయ్', 'హలో', 'నమస్కారం', 'నమస్తే']);
const OPT_OUT = new Set(['no', 'stop', 'వద్దు']);
const MAX_BODY = 1000;

type Reply = 'hi' | 'menu_1' | 'menu_2' | 'menu_3' | 'ok' | 'opt_out' | 'none';

function verified(header: unknown) {
  const secret = process.env['WASENDER_WEBHOOK_SECRET'];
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
  const word = replyWord(text);
  if (OPT_OUT.has(word)) return 'opt_out';
  if (word === 'ok' || word === 'okay' || word === 'ఓకే' || word.startsWith('ok ')) return 'ok';
  if (word === '1' || word === '2' || word === '3') return `menu_${word}` as Reply;
  if (GREETINGS.has(word) || GREETINGS.has(word.split(' ')[0] ?? '') || firstMessage) return 'hi';
  return 'none';
}

type Stage = 'ask_town' | 'ask_work' | 'registered';
type Send = (text: string) => Promise<void>;

const ASK_TOWN = '👉 మిమ్మల్ని రిజిస్టర్ చేయడానికి — మీ ఊరి పేరు ఏమిటి? (ఉదా: కాకినాడ, రాంనగర్)';
const ASK_WORK = 'ధన్యవాదాలు 🙏 మీరు చేసే పని (వృత్తి) ఏమిటి?\nఉదా: ఎలక్ట్రీషియన్, ప్లంబర్, డ్రైవర్, లారీ ఓనర్, మేసన్, బిజినెస్';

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
  if (stage === 'ask_town' || stage === 'ask_work') { await reply(stage === 'ask_town' ? ASK_TOWN : ASK_WORK); return; }
  const userId = stage === 'registered'
    ? (await db.from('whatsapp_onboarding').select('user_id').eq('phone', mobile).maybeSingle()).data?.user_id as string | null ?? null
    : await existingAccount(db, mobile);
  if (stage === 'registered' || userId) {
    if (!stage) {
      const location = userId ? (await db.from('profiles').select('location').eq('id', userId).maybeSingle()).data?.location as string | null : null;
      await db.from('whatsapp_onboarding').insert({ phone: mobile, user_id: userId, stage: 'registered', registered_at: new Date().toISOString(), town: cleanAnswer(location ?? '') });
    }
    if (!(await hasDevice(db, userId))) await reply(registeredMessage(mobile));
    return;
  }
  await db.from('whatsapp_onboarding').upsert({ phone: mobile, stage: 'ask_town', updated_at: new Date().toISOString() }, { onConflict: 'phone' });
  await reply(ASK_TOWN);
}

/** Town → work → account created (same account type as WhatsApp login) → setup link. */
async function continueOnboarding(db: SupabaseClient, mobile: string, stage: 'ask_town' | 'ask_work', text: string, reply: Send) {
  const answer = cleanAnswer(text);
  if (!answer) { await reply(stage === 'ask_town' ? ASK_TOWN : ASK_WORK); return; }
  if (stage === 'ask_town') {
    await db.from('whatsapp_onboarding').update({ town: answer, stage: 'ask_work', updated_at: new Date().toISOString() }).eq('phone', mobile);
    await reply(ASK_WORK);
    return;
  }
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
  await db.from('whatsapp_onboarding').update({ work: answer, user_id: userId, stage: 'registered', registered_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('phone', mobile);
  await reply(registeredMessage(mobile));
}

type IncomingMessage = { id: string; mobile: string; text: string };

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
    const text = String(message.messageBody ?? message.message?.conversation ?? message.message?.extendedTextMessage?.text ?? '').slice(0, MAX_BODY);
    return [{ id: key.id.slice(0, 128), mobile, text }];
  });
}

/**
 * WaSender webhook for the Main Promotion SIM (7032436036). Replies go back from that same SIM
 * (WASENDER_API_KEY), and only if it is blocked or fails from SIM 2-10: "Hi" or a first message → welcome video,
 * then town → work → automatic registration → app setup link; "1"/"2"/"3" → that
 * category's video, "OK" → recorded, "NO"/"STOP" → opted out at once. Each message is handled once.
 */
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!process.env['WASENDER_WEBHOOK_SECRET']) return res.status(500).json({ error: 'WEBHOOK_NOT_CONFIGURED' });
  if (!verified(req.headers?.['x-webhook-signature'])) return res.status(401).json({ error: 'Invalid signature' });

  const apiKey = process.env['WASENDER_API_KEY'];
  const db = supabaseAdmin();
  if (!apiKey || !db) return res.status(503).json({ error: 'WHATSAPP_NOT_CONFIGURED' });

  const body = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch { return null; } })() : req.body;
  const handled: Reply[] = [];
  try {
    for (const message of incomingMessages(body)) {
      const earlier = await db.from('whatsapp_inbound').select('message_id', { count: 'exact', head: true }).eq('phone', message.mobile);
      const kind = classify(message.text, (earlier.count ?? 0) === 0);
      const logged = await db.from('whatsapp_inbound').insert({ message_id: message.id, phone: message.mobile, body: message.text, reply_kind: kind });
      // Retried delivery of a message we already handled.
      if (logged.error?.code === '23505') continue;
      if (logged.error) throw logged.error;

      // Main SIM first (the person wrote to it); if it is blocked or fails, SIM 2-10 in turn.
      const reply = async (text: string) => {
        const sent = await sendWithFailover(await mainThenBulkKeys(db), message.mobile, text);
        if (!sent.ok) console.error('[whatsapp-webhook] reply failed', sent.error);
      };
      const onboarding = await db.from('whatsapp_onboarding').select('stage').eq('phone', message.mobile).maybeSingle();
      const stage = onboarding.data?.stage as Stage | undefined;

      if (kind === 'opt_out') {
        const saved = await db.from('whatsapp_opt_outs').upsert({ phone: message.mobile }, { onConflict: 'phone', ignoreDuplicates: true });
        if (saved.error) throw saved.error;
      } else if (kind === 'ok') {
        await db.from('whatsapp_confirmations').insert({ phone: message.mobile, message_id: message.id });
        const today = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
        await db.from('daily_work_alert_log').update({ confirmed_at: new Date().toISOString() }).eq('day', today).eq('phone', message.mobile).is('confirmed_at', null);
      } else if (kind === 'hi') {
        await reply(hiReplyText(await readTemplates(db)));
        await startOnboarding(db, message.mobile, stage, reply);
      } else if (kind !== 'none') {
        await reply(menuReplyText(await readTemplates(db), kind.slice(5) as MenuChoice));
      } else if (stage === 'ask_town' || stage === 'ask_work') {
        await continueOnboarding(db, message.mobile, stage, message.text, reply);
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

import { createHash, timingSafeEqual } from 'node:crypto';
// The `.js` extension is required: Vercel runs these functions as plain ES modules.
import { sendOne, supabaseAdmin, toIndianMobile } from './send-whatsapp.js';
import { hiReplyText, menuReplyText, readTemplates, type MenuChoice } from './_whatsapp-config.js';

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
 * WaSender webhook for the Main Promotion SIM (7032436036). Replies always go back from that same SIM
 * (WASENDER_API_KEY), never from the bulk SIMs: "Hi" or a first message → welcome menu, "1"/"2"/"3" → that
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

      if (kind === 'opt_out') {
        const saved = await db.from('whatsapp_opt_outs').upsert({ phone: message.mobile }, { onConflict: 'phone', ignoreDuplicates: true });
        if (saved.error) throw saved.error;
      } else if (kind === 'ok') {
        await db.from('whatsapp_confirmations').insert({ phone: message.mobile, message_id: message.id });
        const today = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
        await db.from('daily_work_alert_log').update({ confirmed_at: new Date().toISOString() }).eq('day', today).eq('phone', message.mobile).is('confirmed_at', null);
      } else if (kind !== 'none') {
        const templates = await readTemplates(db);
        const text = kind === 'hi' ? hiReplyText(templates) : menuReplyText(templates, kind.slice(5) as MenuChoice);
        // Always the Main Promotion SIM: the person wrote to that number, so the answer comes from it.
        const sent = await sendOne(apiKey, message.mobile, text);
        if (!sent.ok) console.error('[whatsapp-webhook] reply failed', sent.error);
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

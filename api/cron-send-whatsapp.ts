import { createHash, timingSafeEqual } from 'node:crypto';
// The `.js` extension is required: Vercel runs these functions as plain ES modules.
import { optedOut, sendAll, supabaseAdmin } from './send-whatsapp.js';

const BATCH_SIZE = 5;
const BATCHES_PER_RUN = 2;

function authorized(header: unknown) {
  const secret = process.env['CRON_SECRET'];
  const token = /^Bearer ([^\s,]+)$/.exec(String(header ?? ''))?.[1];
  if (!secret || !token) return false;
  const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest();
  return timingSafeEqual(digest(token), digest(secret));
}

/**
 * Sends admin WhatsApp campaigns whose scheduled time has come (after 15 / 20 days or a chosen date and time).
 * Called every minute by the database scheduler and daily by Vercel Cron, both with `Bearer $CRON_SECRET`.
 */
export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!process.env['CRON_SECRET']) return res.status(500).json({ error: 'CRON_NOT_CONFIGURED' });
  if (!authorized(req.headers?.authorization)) return res.status(401).json({ error: 'UNAUTHORIZED' });

  const apiKey = process.env['WASENDER_API_KEY'];
  const db = supabaseAdmin();
  if (!apiKey || !db) return res.status(503).json({ error: 'WHATSAPP_NOT_CONFIGURED' });

  const summary = { batches: 0, sent: 0, failed: 0, skipped: 0 };
  try {
    for (let i = 0; i < BATCHES_PER_RUN; i++) {
      const { data, error } = await db.rpc('claim_whatsapp_campaign_batch', { _size: BATCH_SIZE });
      if (error) throw error;
      const batch = (data as { campaign_id: string; message: string; phones: string[] }[] | null)?.[0];
      if (!batch) break;
      const refused = await optedOut(db, batch.phones);
      const results = await sendAll(apiKey, batch.phones.filter(phone => !refused.has(phone)), batch.message);
      const sent = results.filter(r => r.ok).length;
      const failed = results.length - sent;
      const finished = await db.rpc('finish_whatsapp_campaign_batch', { _id: batch.campaign_id, _sent: sent, _failed: failed, _skipped: refused.size });
      if (finished.error) throw finished.error;
      summary.batches++; summary.sent += sent; summary.failed += failed; summary.skipped += refused.size;
    }
    return res.status(200).json({ success: true, ...summary });
  } catch (error) {
    console.error('[cron-send-whatsapp] failed', error instanceof Error ? error.message : error);
    return res.status(500).json({ error: 'CAMPAIGN_SEND_FAILED', ...summary });
  }
}

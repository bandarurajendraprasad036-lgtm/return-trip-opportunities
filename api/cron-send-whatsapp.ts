import { createHash, timingSafeEqual } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
// The `.js` extension is required: Vercel runs these functions as plain ES modules.
import { optedOut, supabaseAdmin } from './send-whatsapp.js';
import { bulkKeys, checkSessions, sendAllRotating } from './_whatsapp-config.js';
import { runReferralInvites } from './_vehicle-referrals.js';
import { runHelpAlerts, runHelpConsentInvites } from './_community-help.js';

const BATCH_SIZE = 5;
const BATCHES_PER_RUN = 2;

export function cronAuthorized(header: unknown) {
  const secret = process.env['CRON_SECRET'];
  const token = /^Bearer ([^\s,]+)$/.exec(String(header ?? ''))?.[1];
  if (!secret || !token) return false;
  const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest();
  return timingSafeEqual(digest(token), digest(secret));
}

/** Sends due batches of scheduled admin campaigns, rotating across the 9 bulk SIMs only. */
export async function runCampaignBatches(db: SupabaseClient) {
  const summary = { batches: 0, sent: 0, failed: 0, skipped: 0 };
  const keys = await bulkKeys(db);
  for (let i = 0; i < BATCHES_PER_RUN; i++) {
    const { data, error } = await db.rpc('claim_whatsapp_campaign_batch', { _size: BATCH_SIZE });
    if (error) throw error;
    const batch = (data as { campaign_id: string; message: string; phones: string[] }[] | null)?.[0];
    if (!batch) break;
    const refused = await optedOut(db, batch.phones);
    const results = await sendAllRotating(keys, batch.phones.filter(phone => !refused.has(phone)), batch.message);
    const sent = results.filter(r => r.ok).length;
    const failed = results.length - sent;
    const finished = await db.rpc('finish_whatsapp_campaign_batch', { _id: batch.campaign_id, _sent: sent, _failed: failed, _skipped: refused.size });
    if (finished.error) throw finished.error;
    summary.batches++; summary.sent += sent; summary.failed += failed; summary.skipped += refused.size;
  }
  return summary;
}

/**
 * Sends admin WhatsApp campaigns whose scheduled time has come (after 15 / 20 days or a chosen date and time).
 * Called every minute by the database scheduler and daily by Vercel Cron, both with `Bearer $CRON_SECRET`.
 */
export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!process.env['CRON_SECRET']) return res.status(500).json({ error: 'CRON_NOT_CONFIGURED' });
  if (!cronAuthorized(req.headers?.authorization)) return res.status(401).json({ error: 'UNAUTHORIZED' });

  const db = supabaseAdmin();
  if (!process.env['WASENDER_API_KEY'] || !db) return res.status(503).json({ error: 'WHATSAPP_NOT_CONFIGURED' });

  try {
    const campaigns = await runCampaignBatches(db);
    // Every minute: referral invitations too (their own failures never block campaigns).
    const referrals = await runReferralInvites(db).catch(error => { console.error('[cron-send-whatsapp] referral invites', error instanceof Error ? error.message : error); return { error: 'REFERRAL_INVITES_FAILED' }; });
    const helpAlerts = await runHelpAlerts(db).catch(error => { console.error('[cron-send-whatsapp] help alerts', error instanceof Error ? error.message : error); return { error: 'HELP_ALERTS_FAILED' }; });
    const helpInvites = await runHelpConsentInvites(db).catch(error => { console.error('[cron-send-whatsapp] help consent', error instanceof Error ? error.message : error); return { error: 'HELP_CONSENT_FAILED' }; });
    // The scheduler calls every minute; the SIM login check runs on every 15th minute.
    const sessions = new Date().getUTCMinutes() % 15 === 0
      ? await checkSessions(db).catch(error => { console.error('[cron-send-whatsapp] session check', error instanceof Error ? error.message : error); return { error: 'SESSION_CHECK_FAILED' }; })
      : null;
    return res.status(200).json({ success: true, ...campaigns, referrals, helpAlerts, helpInvites, sessions });
  } catch (error) {
    console.error('[cron-send-whatsapp] failed', error instanceof Error ? error.message : error);
    return res.status(500).json({ error: 'CAMPAIGN_SEND_FAILED' });
  }
}

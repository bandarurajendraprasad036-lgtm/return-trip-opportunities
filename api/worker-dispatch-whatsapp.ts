// The `.js` extension is required: Vercel runs these functions as plain ES modules.
import { supabaseAdmin } from './send-whatsapp.js';
import { cronAuthorized, runCampaignBatches } from './cron-send-whatsapp.js';
import { runDailyWork } from './cron-daily-work.js';
import { runOnboarding, runPushFallbacks } from './_onboarding.js';
import { runVehicleReminders } from './_vehicle-referrals.js';

/**
 * One call for an outside worker server (e.g. every minute): sends due scheduled campaigns and, between
 * 08:00 and 09:00 IST, the daily work alerts. Bulk SIMs only. Requires `Authorization: Bearer $CRON_SECRET`.
 * Safe to call as often as wanted: the database hands each number out once.
 */
export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!process.env['CRON_SECRET']) return res.status(500).json({ error: 'CRON_NOT_CONFIGURED' });
  if (!cronAuthorized(req.headers?.authorization)) return res.status(401).json({ error: 'UNAUTHORIZED' });

  const db = supabaseAdmin();
  if (!process.env['WASENDER_API_KEY'] || !db) return res.status(503).json({ error: 'WHATSAPP_NOT_CONFIGURED' });

  const result: Record<string, unknown> = {};
  let failed = false;
  try { result['campaigns'] = await runCampaignBatches(db); }
  catch (error) { failed = true; result['campaigns'] = { error: 'CAMPAIGN_SEND_FAILED' }; console.error('[worker-dispatch] campaigns', error instanceof Error ? error.message : error); }
  try { result['dailyWork'] = await runDailyWork(db); }
  catch (error) { failed = true; result['dailyWork'] = { error: 'DAILY_WORK_SEND_FAILED' }; console.error('[worker-dispatch] daily work', error instanceof Error ? error.message : error); }
  try { result['onboarding'] = await runOnboarding(db); }
  catch (error) { failed = true; result['onboarding'] = { error: 'ONBOARDING_SEND_FAILED' }; console.error('[worker-dispatch] onboarding', error instanceof Error ? error.message : error); }
  try { result['fallbacks'] = await runPushFallbacks(db); }
  catch (error) { failed = true; result['fallbacks'] = { error: 'FALLBACK_SEND_FAILED' }; console.error('[worker-dispatch] fallbacks', error instanceof Error ? error.message : error); }
  try { result['vehicles'] = await runVehicleReminders(db); }
  catch (error) { failed = true; result['vehicles'] = { error: 'VEHICLE_REMINDER_FAILED' }; console.error('[worker-dispatch] vehicles', error instanceof Error ? error.message : error); }
  return res.status(failed ? 500 : 200).json({ success: !failed, ...result });
}

import type { SupabaseClient } from '@supabase/supabase-js';
// The `.js` extension is required: Vercel runs these functions as plain ES modules.
import { supabaseAdmin } from './send-whatsapp.js';
import { DAILY_MENU_BLOCK, bulkKeys, sendAllRotating } from './_whatsapp-config.js';
import { cronAuthorized } from './cron-send-whatsapp.js';
import { notifyInApp, runOnboarding, runPushFallbacks } from './_onboarding.js';
import { runVehicleReminders } from './_vehicle-referrals.js';

const PER_RUN = 10;

/** Not subscribed: loving, hopeful, never threatening. */
const NOT_SUBSCRIBED_ALERT =
  'అన్నయ్యా, ఈ రోజు నీ ఊరిలో నీ పనికి సంబంధించిన కొత్త ఇంటి పని వచ్చింది. నువ్వు చందా అయి ఉంటే, ఆ పని ముందు నీకే వచ్చేది. ఈ సారి వేరే వాళ్ళకి వెళ్ళిపోయింది. రేపటి పని నీదే అవ్వాలంటే, ఒక్కసారి గంట నొక్కు.\nhttps://www.gayatrione.com';
/** Subscribed: the work is theirs. */
const SUBSCRIBED_ALERT =
  'అన్నయ్యా, నీ ఊరిలో నీ పనికి సంబంధించిన కొత్త పని వచ్చింది. ఆ పని నీదే. వెంటనే మాట్లాడు.\nhttps://www.gayatrione.com';

// WhatsApp: the alert, then the 1-8 menu with the 1-minute video and the site, then the OK / NO line.
export const NOT_SUBSCRIBED_MESSAGE = `${NOT_SUBSCRIBED_ALERT}\n\n${DAILY_MENU_BLOCK}\n\n(ఈ మెసేజ్ అందిందని OK అని రిప్లై ఇవ్వండి. ఇవి వద్దంటే NO అని రిప్లై ఇవ్వండి.)`;
export const SUBSCRIBED_MESSAGE = `${SUBSCRIBED_ALERT}\n\n${DAILY_MENU_BLOCK}\n\n(ఈ మెసేజ్ అందిందని OK అని రిప్లై ఇవ్వండి. ఇవి వద్దంటే NO అని రిప్లై ఇవ్వండి.)`;

/**
 * Daily 8 AM (IST) work alert. The database picks who is due (same town + same work as yesterday's new work,
 * one message per number per day, NO replies skipped, only between 08:00 and 09:00); sent from the bulk SIMs.
 */
export async function runDailyWork(db: SupabaseClient) {
  const { data, error } = await db.rpc('claim_daily_work_alerts', { _size: PER_RUN });
  if (error) throw error;
  const claimed = (data ?? []) as { phone: string; subscribed: boolean; user_id: string | null; push: boolean }[];
  const today = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  let sent = 0;
  // Bell allowed in the app: app notification first; WhatsApp follows only if Firebase does not accept it.
  const due: typeof claimed = [];
  for (const row of claimed) {
    const whatsappText = row.subscribed ? SUBSCRIBED_MESSAGE : NOT_SUBSCRIBED_MESSAGE;
    // In the app the reply menu cannot be answered, so the notice is the alert alone.
    const notificationId = row.push && row.user_id ? await notifyInApp(db, row.user_id, row.subscribed ? SUBSCRIBED_ALERT : NOT_SUBSCRIBED_ALERT) : null;
    if (!notificationId) { due.push(row); continue; }
    sent++;
    await db.from('daily_work_alert_log').update({ channel: 'app', notification_id: notificationId, message: whatsappText, fallback_checked: false, sent: true }).eq('day', today).eq('phone', row.phone);
  }
  const keys = due.length ? await bulkKeys(db) : [];
  for (const subscribed of [true, false]) {
    const phones = due.filter(row => row.subscribed === subscribed).map(row => row.phone);
    if (!phones.length) continue;
    const results = await sendAllRotating(keys, phones, subscribed ? SUBSCRIBED_MESSAGE : NOT_SUBSCRIBED_MESSAGE);
    for (const [i, phone] of phones.entries()) {
      const ok = Boolean(results[i]?.ok);
      if (ok) sent++;
      await db.from('daily_work_alert_log').update({ sent: ok, channel: 'whatsapp' }).eq('day', today).eq('phone', phone);
    }
  }
  return { due: claimed.length, sent };
}

/** Called every minute (07:30-09:29 IST) by the database scheduler with `Bearer $CRON_SECRET`: work alerts, 5-day onboarding, push fallbacks. */
export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!process.env['CRON_SECRET']) return res.status(500).json({ error: 'CRON_NOT_CONFIGURED' });
  if (!cronAuthorized(req.headers?.authorization)) return res.status(401).json({ error: 'UNAUTHORIZED' });

  const db = supabaseAdmin();
  if (!process.env['WASENDER_API_KEY'] || !db) return res.status(503).json({ error: 'WHATSAPP_NOT_CONFIGURED' });

  try {
    // Work alerts first (a real new job wins the morning), then the 5-day / Sunday messages, then push fallbacks.
    const work = await runDailyWork(db);
    const onboarding = await runOnboarding(db);
    const fallbacks = await runPushFallbacks(db);
    const vehicles = await runVehicleReminders(db);
    return res.status(200).json({ success: true, ...work, onboarding, fallbacks, vehicles });
  } catch (error) {
    console.error('[cron-daily-work] failed', error instanceof Error ? error.message : error);
    return res.status(500).json({ error: 'DAILY_WORK_SEND_FAILED' });
  }
}

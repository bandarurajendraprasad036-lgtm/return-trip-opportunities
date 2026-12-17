import type { SupabaseClient } from '@supabase/supabase-js';
// The `.js` extension is required: Vercel runs these functions as plain ES modules.
import { REFERRAL_INVITE, VEHICLE_REMINDER, bulkKeys, readTemplates, sendWithFailover, sendAllRotating, vehicleReminderPush } from './_whatsapp-config.js';
import { notifyInApp } from './_onboarding.js';

const VEHICLE_PER_RUN = 10;
const INVITES_PER_RUN = 3;
const INVITE_GAP_MS = 15_000;

/**
 * 8 AM (08:00-09:00 IST) "where is your trip today?" reminder for vehicle owners, once per number per day.
 * Bell allowed in the app → app notification (with the guide video); otherwise WhatsApp from the bulk SIMs.
 */
export async function runVehicleReminders(db: SupabaseClient) {
  const { data, error } = await db.rpc('claim_vehicle_reminders', { _size: VEHICLE_PER_RUN });
  if (error) throw error;
  const due = (data ?? []) as { phone: string; user_id: string | null; push: boolean }[];
  if (!due.length) return { due: 0 };
  const templates = await readTemplates(db);
  const today = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const whatsapp: string[] = [];
  let app = 0;
  for (const row of due) {
    const notificationId = row.push && row.user_id ? await notifyInApp(db, row.user_id, vehicleReminderPush(templates)) : null;
    if (notificationId) { app++; await db.from('vehicle_reminder_log').update({ channel: 'app', sent: true }).eq('day', today).eq('phone', row.phone); }
    else whatsapp.push(row.phone);
  }
  let sent = 0;
  if (whatsapp.length) {
    const results = await sendAllRotating(await bulkKeys(db), whatsapp, VEHICLE_REMINDER);
    for (let i = 0; i < whatsapp.length; i++) {
      const ok = results[i]?.ok === true;
      if (ok) sent++;
      await db.from('vehicle_reminder_log').update({ channel: 'whatsapp', sent: ok }).eq('day', today).eq('phone', whatsapp[i]!);
    }
  }
  return { due: due.length, app, whatsapp: sent };
}

/** Referred numbers get their one invitation (daytime only), 15 seconds apart, from the bulk SIMs. */
export async function runReferralInvites(db: SupabaseClient) {
  const { data, error } = await db.rpc('claim_referral_invites', { _size: INVITES_PER_RUN });
  if (error) throw error;
  const due = ((data ?? []) as { phone: string }[]).map(row => row.phone);
  if (!due.length) return { invited: 0 };
  const keys = await bulkKeys(db);
  const dead = new Set<string>();
  let sent = 0;
  for (let i = 0; i < due.length; i++) {
    if (i > 0) await new Promise(resolve => setTimeout(resolve, INVITE_GAP_MS));
    const result = await sendWithFailover(keys, due[i]!, REFERRAL_INVITE, dead);
    if (result.ok) sent++;
    await db.from('whatsapp_referrals').update({ invite_ok: result.ok }).eq('phone', due[i]!);
  }
  return { invited: due.length, sent };
}

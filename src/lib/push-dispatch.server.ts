import { noticeSoundOn, pushFailure, pushPolicy } from './push-rules';
import { phoneNoticeData } from './phone-notice';
import { raiseAdminAlert } from './admin-alerts.server';

export async function dispatchPush() {
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const expiredCalls = await db.rpc('expire_app_calls');
  if (expiredCalls.error) throw expiredCalls.error;
  const {cleanupExpiredEvidence}=await import('./evidence-cleanup.server');
  await cleanupExpiredEvidence().catch(error => console.error('evidence cleanup failed', error instanceof Error ? error.message : error));
  const { firebaseServiceAccount, sendFcm } = await import('./fcm.server');
  const firebase = firebaseServiceAccount();
  const expiredGroups = await db.rpc('cleanup_expired_bell_groups');
  if (expiredGroups.error) throw expiredGroups.error;
  const { cleanupRemovedAccountFiles } = await import('./storage-cleanup.server');
  await cleanupRemovedAccountFiles(db).catch(error => console.error('removed account file cleanup failed', error));
  const mainBell = await db.rpc('dispatch_main_bell_runs');
  if (mainBell.error) throw mainBell.error;
  const dailyBoard = await db.rpc('dispatch_daily_referral_board');
  const freeWork = await db.rpc('dispatch_free_work_notices');
  if (freeWork.error) throw freeWork.error;
  if (dailyBoard.error) throw dailyBoard.error;
  const vip = await db.rpc('vip_daily_reconcile');
  if (vip.error) throw vip.error;
  const requests=await db.rpc('dispatch_program_requests');
  if(requests.error)throw requests.error;
  const released=await db.rpc('dispatch_visible_post_matches');
  if(released.error)throw released.error;
  const { saveVehiclePaths } = await import('./route-paths.server');
  await saveVehiclePaths(db).catch(error => console.error('vehicle paths failed', error instanceof Error ? error.message : error));
  const approximate = await db.rpc('dispatch_approximate_route_alerts');
  if (approximate.error) throw approximate.error;
  const availability = await db.rpc('dispatch_vehicle_availability');
  if (availability.error) throw availability.error;
  const { sendAreaAlerts, sendPaymentReminders, sendPhotoReminders, sendProfileReminders, sendRouteReminders } = await import('./conversion-notices.server');
  await sendPhotoReminders(db).catch(error => console.error('photo reminders failed', error instanceof Error ? error.message : error));
  await sendProfileReminders(db).catch(error => console.error('profile reminders failed', error instanceof Error ? error.message : error));
  await sendRouteReminders(db).catch(error => console.error('route reminders failed', error instanceof Error ? error.message : error));
  await sendAreaAlerts(db).catch(error => console.error('area alerts failed', error instanceof Error ? error.message : error));
  const { sendLiveTripNotices } = await import('./live-notices.server');
  await sendLiveTripNotices(db).catch(error => console.error('live trip notices failed', error instanceof Error ? error.message : error));
  await sendPaymentReminders(db).catch(error => console.error('payment reminders failed', error instanceof Error ? error.message : error));
  const { sendDailyPanchang } = await import('./panchang-notices.server');
  await sendDailyPanchang(db).catch(error => console.error('daily panchang failed', error instanceof Error ? error.message : error));
  for (const job of ['dispatch_award_gap_notices', 'dispatch_award_daily_leader', 'dispatch_award_opportunity_notices'] as const) {
    const result = await db.rpc(job);
    if (result.error) await raiseAdminAlert(db, 'database', job, 'అవార్డు నోటిఫికేషన్ జాబ్ విఫలమైంది', `Award notice job ${job} failed`, result.error.message);
  }
  // In-app notifications are already written by the dispatch steps above. Phone push waits for
  // the owner's own Firebase service account; deliveries stay pending so they are not lost meanwhile.
  if (!firebase) return { processed: 0, push: 'not_configured' as const };
  const claimed = await db.rpc('claim_push_deliveries');
  if (claimed.error) throw claimed.error;
  const rows = claimed.data ?? [];
  for (const row of rows) {
    const [device, prefs, notice, eligibility, sound, urgent] = await Promise.all([
      db.from('push_devices').select('token,sound_enabled').eq('id', row.device_id).maybeSingle(),
      db.from('notification_preferences').select('*').eq('user_id', row.user_id).maybeSingle(),
      db.from('notifications').select('id,is_read,message,vehicle_bell,post_id,community_ask,community_ready,daily_panchang,live_trip,admin_bell,org_chat_member').eq('id', row.notification_id).maybeSingle(),
      db.rpc('notification_delivery_allowed', { _user: row.user_id, _notice: row.notification_id }),
      db.rpc('notice_sound', { _notice: row.notification_id }),
      db.rpc('notice_urgent', { _notice: row.notification_id }),
    ]);
    if (device.error || prefs.error || notice.error || eligibility.error || sound.error || urgent.error) throw device.error ?? prefs.error ?? notice.error ?? eligibility.error ?? sound.error ?? urgent.error;
    // ₹749 owners always hear vehicle bells; ₹349 and others get a silent screen notice unless they chose sound.
    // "Your 3 numbers arrived" rings at any hour (no daytime window / quiet hours) unless the member switched alerts off.
    // Trip departed / stopped / arrived notices are time-critical for a booked customer, so they ring at any hour too.
    const numbersReady = Boolean(notice.data?.community_ready || notice.data?.live_trip);
    // The 5 AM tithi notice was asked for at that hour, so it skips the daytime window; sound follows the phone's choice.
    // A booking, a bell rung on the member's own post or work, a reply or a chat is pushed at once at any hour (only
    // "alerts off" stops it); reminders and promotions keep the daytime window and quiet hours.
    const policy = numbersReady
      ? { allowed: prefs.data?.enabled !== false, silent: false }
      : urgent.data === true
      ? { allowed: prefs.data?.enabled !== false, silent: !noticeSoundOn(sound.data, device.data?.sound_enabled ?? false) }
      : notice.data?.daily_panchang
      ? { allowed: prefs.data?.enabled !== false && prefs.data?.daily_panchang === true, silent: !(device.data?.sound_enabled ?? false) }
      : pushPolicy(new Date(), prefs.data, noticeSoundOn(sound.data, device.data?.sound_enabled ?? false));
    if (!eligibility.data || !device.data || !notice.data || !policy.allowed) {
      const skipped = await db.from('push_deliveries').update({ status: 'skipped', updated_at: new Date().toISOString() }).eq('id', row.id);
      if (skipped.error) throw skipped.error;
      continue;
    }
    const route = notice.data.post_id ? await db.from('posts').select('module,from_place,to_place').eq('id', notice.data.post_id).maybeSingle() : null;
    if (route?.error) throw route.error;
    const safeData = phoneNoticeData(notice.data, route?.data?.module === 'vehicle' ? route.data : null);
    let status = 503, body = '';
    try {
      const response = await sendFcm(firebase, { token: device.data.token, data: { ...safeData, silent: String(policy.silent) }, webpush: { headers: { TTL: numbersReady ? '86400' : '300', Urgency: 'high' } } });
      status = response.status;
      if (!response.ok) { body = await response.text(); console.error(`FCM send failed [${status}]: ${body.replaceAll(device.data.token, '[device]')}`); }
    } catch { body = 'Network unavailable'; }
    const failure = pushFailure(status, body);
    if (!failure.stale && (status === 401 || status === 403 || status === 429 || status >= 500)) {
      await raiseAdminAlert(db, 'push', `fcm-${status}`, `ఫోన్ నోటిఫికేషన్లు వెళ్లడం లేదు (Firebase ${status})`, `Phone push sending is failing (Firebase ${status})`, body.slice(0, 300));
    }
    if (failure.stale) {
      const removed = await db.from('push_devices').delete().eq('id', row.device_id);
      if (removed.error) throw removed.error;
      continue;
    }
    const result = await db.from('push_deliveries').update({ status: status >= 200 && status < 300 ? 'accepted' : failure.retry && row.attempts < 5 ? 'pending' : 'failed', provider_status: status, updated_at: new Date().toISOString(), available_at: new Date(Date.now() + Math.min(3600, 60 * 2 ** row.attempts) * 1000).toISOString() }).eq('id', row.id);
    if (result.error) throw result.error;
  }
  return { processed: rows.length };
}

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { NOTIFICATION_SETTINGS_KEY, parseNotificationSettings } from '@/lib/notification-settings';

type Db = SupabaseClient<Database>;

const STILL_SHARING_MS = 5 * 60_000;

async function customersOf(db: Db, postId: string) {
  const { data, error } = await db.from('post_chat_pairs').select('member_id').eq('post_id', postId);
  if (error) return [];
  return [...new Set((data ?? []).map(row => row.member_id))];
}

function routeText(post: { from_place: string | null; to_place: string | null } | null) {
  return post?.from_place && post.to_place ? ` (${post.from_place} → ${post.to_place})` : '';
}

/**
 * Sends a trip notice once per trip/stop. Notices carry no post link on purpose: the vehicle-bell
 * guard on notifications drops post-linked rows for unpaid or out-of-range users.
 */
async function notifyOnce(db: Db, recipients: string[], message: string, since: string) {
  if (!recipients.length) return 0;
  const told = await db.from('notifications').select('user_id').in('user_id', recipients).eq('message', message).gte('created_at', since);
  if (told.error) return 0;
  const already = new Set((told.data ?? []).map(row => row.user_id));
  const rows = recipients.filter(id => !already.has(id)).map(user_id => ({ user_id, message }));
  if (!rows.length) return 0;
  const sent = await db.from('notifications').insert(rows);
  return sent.error ? 0 : rows.length;
}

async function loadSettings(db: Db) {
  const { data } = await db.from('app_settings').select('value').eq('key', NOTIFICATION_SETTINGS_KEY).maybeSingle();
  return parseNotificationSettings(data?.value);
}

/** Tells booked customers when the vehicle starts, and owner + customers when it stops for 10 minutes. */
export async function sendLiveTripNotices(db: Db, now = new Date(), stillSharingMs = STILL_SHARING_MS) {
  const settings = await loadSettings(db);
  if (!settings.liveTripAlertsEnabled) return { started: 0, stopped: 0 };
  const stopAlertMs = settings.stopAlertMinutes * 60_000;
  let started = 0;
  let stopped = 0;
  const sharingSince = new Date(now.getTime() - stillSharingMs).toISOString();
  const live = await db.from('post_live_locations').select('post_id,driver_id,started_at,moved_at').eq('active', true).gt('updated_at', sharingSince).limit(100);
  if (live.error) throw live.error;

  for (const row of live.data ?? []) {
    const post = await db.from('posts').select('user_id,from_place,to_place').eq('id', row.post_id).maybeSingle();
    const route = routeText(post.data ?? null);
    const customers = await customersOf(db, row.post_id);

    started += await notifyOnce(db, customers, `మీరు బుక్ చేసిన వాహనం${route} బయలుదేరింది. లైవ్ ట్రాకింగ్ చూడండి`, row.started_at);

    if (now.getTime() - new Date(row.moved_at).getTime() >= stopAlertMs) {
      const recipients = [...new Set([post.data?.user_id ?? row.driver_id, ...customers])];
      stopped += await notifyOnce(db, recipients, `వాహనం${route} ${settings.stopAlertMinutes} నిమిషాలుగా ఒకే చోట ఆగి ఉంది`, row.moved_at);
    }
  }
  return { started, stopped };
}

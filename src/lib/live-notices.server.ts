import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { NOTIFICATION_SETTINGS_KEY, parseNotificationSettings } from '@/lib/notification-settings';
import { hasArrived, type Point } from '@/lib/live-trip';

type Db = SupabaseClient<Database>;
type Customer = { user_id: string; to_place: string | null; to_lat: number | null; to_lng: number | null; via: string };

const STILL_SHARING_MS = 5 * 60_000;

/** Post-card chats and Bell Board bookings answered by this driver, each with their own drop point. */
async function customersOf(db: Db, postId: string): Promise<Customer[]> {
  const { data, error } = await db.rpc('live_trip_customers', { _post: postId });
  if (error) return [];
  const seen = new Set<string>();
  return (data ?? []).filter(row => !seen.has(row.user_id) && seen.add(row.user_id));
}

function routeText(post: { from_place: string | null; to_place: string | null } | null) {
  return post?.from_place && post.to_place ? ` (${post.from_place} → ${post.to_place})` : '';
}

const pointOf = (row: { to_lat: number | null; to_lng: number | null } | null | undefined): Point | null =>
  row && row.to_lat != null && row.to_lng != null ? { latitude: row.to_lat, longitude: row.to_lng } : null;

/**
 * Sends a trip notice once per trip/stop. Notices carry `live_trip` (opens the map) but no post link on purpose:
 * the vehicle-bell guard on notifications drops post-linked rows for unpaid or out-of-range users.
 */
async function notifyOnce(db: Db, recipients: string[], message: string, since: string, liveTrip: string) {
  if (!recipients.length) return 0;
  const told = await db.from('notifications').select('user_id').in('user_id', recipients).eq('message', message).gte('created_at', since);
  if (told.error) return 0;
  const already = new Set((told.data ?? []).map(row => row.user_id));
  const rows = recipients.filter(id => !already.has(id)).map(user_id => ({ user_id, message, live_trip: liveTrip }));
  if (!rows.length) return 0;
  const sent = await db.from('notifications').insert(rows);
  return sent.error ? 0 : rows.length;
}

async function loadSettings(db: Db) {
  const { data } = await db.from('app_settings').select('value').eq('key', NOTIFICATION_SETTINGS_KEY).maybeSingle();
  return parseNotificationSettings(data?.value);
}

/**
 * Tells booked customers (post chat or Bell Board) when the vehicle starts, owner + customers when it stops for
 * the admin-set minutes, each Bell Board customer when the vehicle reaches their drop point, and ends the trip
 * once it reaches the trip's destination.
 */
export async function sendLiveTripNotices(db: Db, now = new Date(), stillSharingMs = STILL_SHARING_MS) {
  const settings = await loadSettings(db);
  if (!settings.liveTripAlertsEnabled) return { started: 0, stopped: 0, arrived: 0, ended: 0 };
  const stopAlertMs = settings.stopAlertMinutes * 60_000;
  let started = 0;
  let stopped = 0;
  let arrived = 0;
  let ended = 0;
  const sharingSince = new Date(now.getTime() - stillSharingMs).toISOString();
  const live = await db.from('post_live_locations').select('post_id,driver_id,latitude,longitude,started_at,moved_at').eq('active', true).gt('updated_at', sharingSince).limit(100);
  if (live.error) throw live.error;

  for (const row of live.data ?? []) {
    const [post, postPoint, customers] = await Promise.all([
      db.from('posts').select('user_id,from_place,to_place').eq('id', row.post_id).maybeSingle(),
      db.from('vehicle_post_points').select('to_lat,to_lng').eq('post_id', row.post_id).maybeSingle(),
      customersOf(db, row.post_id),
    ]);
    const route = routeText(post.data ?? null);
    const owner = post.data?.user_id ?? row.driver_id;
    const everyone = customers.map(c => c.user_id);
    const at = { latitude: row.latitude, longitude: row.longitude };

    started += await notifyOnce(db, everyone, `మీరు బుక్ చేసిన వాహనం${route} బయలుదేరింది. లైవ్ ట్రాకింగ్ చూడండి`, row.started_at, row.post_id);

    // A Bell Board customer's own drop point can come before the vehicle's final destination.
    for (const customer of customers) {
      if (customer.via !== 'bell_board' || !hasArrived(at, pointOf(customer), row.started_at, now.getTime())) continue;
      arrived += await notifyOnce(db, [customer.user_id], `మీరు బుక్ చేసిన వాహనం మీ గమ్యం${customer.to_place ? ` (${customer.to_place})` : ''} చేరింది`, row.started_at, row.post_id);
    }

    // The trip ends at the post's destination; a post without one ends at its only Bell Board drop point.
    const bellPoints = customers.filter(c => c.via === 'bell_board').map(pointOf).filter((p): p is Point => !!p);
    const tripEnd = pointOf(postPoint.data) ?? (bellPoints.length === 1 ? bellPoints[0]! : null);
    if (hasArrived(at, tripEnd, row.started_at, now.getTime())) {
      const closed = await db.from('post_live_locations').update({ active: false }).eq('post_id', row.post_id).eq('active', true).select('post_id');
      if (!closed.error && closed.data?.length) {
        ended += 1;
        arrived += await notifyOnce(db, [...new Set([owner, ...everyone])], `వాహనం${route} గమ్యం చేరింది. లైవ్ ట్రాకింగ్ ఆటోమేటిక్‌గా ఆగిపోయింది`, row.started_at, row.post_id);
      }
      continue;
    }

    if (now.getTime() - new Date(row.moved_at).getTime() >= stopAlertMs) {
      stopped += await notifyOnce(db, [...new Set([owner, ...everyone])], `వాహనం${route} ${settings.stopAlertMinutes} నిమిషాలుగా ఒకే చోట ఆగి ఉంది`, row.moved_at, row.post_id);
    }
  }
  return { started, stopped, arrived, ended };
}

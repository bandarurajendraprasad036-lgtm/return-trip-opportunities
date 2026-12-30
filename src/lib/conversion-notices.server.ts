import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { NOTIFICATION_SETTINGS_KEY, parseNotificationSettings } from '@/lib/notification-settings';

type Db = SupabaseClient<Database>;

export { DEFAULT_PAYMENT_REMINDER as PAYMENT_REMINDER } from '@/lib/notification-settings';
const AREA_ALERT_MARK = 'మా గాయత్రి వన్ ద్వారా';
const CURSOR_KEY = 'area_alert_cursor';
const MAX_EVENTS_PER_RUN = 20;
const MAX_RECIPIENTS_PER_EVENT = 200;
const MAX_REMINDERS_PER_RUN = 300;
const IST_OFFSET_MS = 330 * 60_000;

const normalize = (value: string | null | undefined) => (value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/** Start of today in India, as a UTC ISO string. */
function indiaDayStart(now: Date) {
  const india = new Date(now.getTime() + IST_OFFSET_MS);
  india.setUTCHours(0, 0, 0, 0);
  return new Date(india.getTime() - IST_OFFSET_MS).toISOString();
}

function indiaHour(now: Date) {
  return new Date(now.getTime() + IST_OFFSET_MS).getUTCHours();
}

/** Wording follows the owner's request; it is only ever sent for a real customer contact. */
export function areaAlertMessage(kind: 'plumber' | 'electrician' | 'vehicle' | 'other', area: string) {
  const place = area ? `${area} లో ` : '';
  switch (kind) {
    case 'plumber': return `ఇప్పుడే ${place}ఒక కొత్త ఇంటి పని కోసం మరో ప్లంబర్‌కు ${AREA_ALERT_MARK} గిరాకీ లభించింది. మీ సేవలను కూడా యాక్టివేట్ చేసుకోండి`;
    case 'electrician': return `ఇప్పుడే ${place}ఒక కొత్త ఇంటి పని కోసం మరో ఎలక్ట్రీషియన్‌కు ${AREA_ALERT_MARK} పని లభించింది. మీ సేవలను కూడా యాక్టివేట్ చేసుకోండి`;
    case 'vehicle': return `ఇప్పుడే ${AREA_ALERT_MARK} ${place}ఒకరికి రిటర్న్ వెహికల్ బుకింగ్ లభించింది`;
    default: return `ఇప్పుడే ${AREA_ALERT_MARK} ${place}ఒకరికి గిరాకీ లభించింది`;
  }
}

export function workKind(category: string, occupation: string): 'plumber' | 'electrician' | 'other' {
  const text = `${category} ${occupation}`.toLowerCase();
  if (/ప్లంబ|plumb/.test(text)) return 'plumber';
  if (/ఎలక్ట్రి|electric/.test(text)) return 'electrician';
  return 'other';
}

type CustomerEvent = { at: string; ownerId: string; memberId: string; postId: string | null };

async function newEvents(db: Db, since: string): Promise<CustomerEvent[]> {
  const [posts, services] = await Promise.all([
    db.from('post_chat_pairs').select('created_at,owner_id,member_id,post_id').gt('created_at', since).order('created_at').limit(MAX_EVENTS_PER_RUN),
    db.from('service_chat_pairs').select('created_at,owner_id,member_id').gt('created_at', since).order('created_at').limit(MAX_EVENTS_PER_RUN),
  ]);
  if (posts.error) throw posts.error;
  if (services.error) throw services.error;
  return [
    ...(posts.data ?? []).map(row => ({ at: row.created_at, ownerId: row.owner_id, memberId: row.member_id, postId: row.post_id })),
    ...(services.data ?? []).map(row => ({ at: row.created_at, ownerId: row.owner_id, memberId: row.member_id, postId: null })),
  ].sort((a, b) => a.at.localeCompare(b.at)).slice(0, MAX_EVENTS_PER_RUN);
}

async function loadSettings(db: Db) {
  const { data } = await db.from('app_settings').select('value').eq('key', NOTIFICATION_SETTINGS_KEY).maybeSingle();
  return parseNotificationSettings(data?.value);
}

/** Real social proof: when someone actually gets a customer, tell others of that work in the same town. */
export async function sendAreaAlerts(db: Db, now = new Date()) {
  const settings = await loadSettings(db);
  if (!settings.areaAlertsEnabled) return { events: 0, sent: 0 };
  const gapMs = settings.areaAlertGapHours * 60 * 60_000;
  const cursor = await db.from('app_settings').select('value').eq('key', CURSOR_KEY).maybeSingle();
  if (cursor.error) throw cursor.error;
  if (!cursor.data) {
    // First run starts from now so past activity is never announced as new.
    await db.from('app_settings').upsert({ key: CURSOR_KEY, value: now.toISOString() }, { onConflict: 'key' });
    return { events: 0, sent: 0 };
  }
  const events = await newEvents(db, cursor.data.value);
  let sent = 0;
  for (const event of events) {
    const [owner, program, post] = await Promise.all([
      db.from('profiles').select('location').eq('id', event.ownerId).maybeSingle(),
      db.from('account_programs').select('category,occupation,member_kind').eq('user_id', event.ownerId).maybeSingle(),
      event.postId ? db.from('posts').select('module,from_place,location').eq('id', event.postId).maybeSingle() : Promise.resolve({ data: null, error: null }),
    ]);
    if (owner.error || program.error || post.error) continue;
    const vehicle = post.data?.module === 'vehicle';
    const area = (vehicle ? post.data?.from_place : null) || owner.data?.location || post.data?.location || '';
    if (!area.trim() || !program.data) continue;

    const recipients = db.from('account_programs').select('user_id').neq('user_id', event.ownerId).neq('user_id', event.memberId).limit(MAX_RECIPIENTS_PER_EVENT * 3);
    const sameWork = vehicle
      ? await recipients.eq('member_kind', program.data.member_kind)
      : await recipients.eq('category', program.data.category);
    if (sameWork.error || !sameWork.data?.length) continue;
    const ids = sameWork.data.map(row => row.user_id);
    const located = await db.from('profiles').select('id,location').in('id', ids);
    if (located.error) continue;
    const target = normalize(area);
    const nearby = (located.data ?? []).filter(row => normalize(row.location) === target).map(row => row.id).slice(0, MAX_RECIPIENTS_PER_EVENT);
    if (!nearby.length) continue;

    const recent = await db.from('notifications').select('user_id').in('user_id', nearby).like('message', `%${AREA_ALERT_MARK}%`).gt('created_at', new Date(now.getTime() - gapMs).toISOString());
    if (recent.error) continue;
    const alreadyTold = new Set((recent.data ?? []).map(row => row.user_id));
    const message = areaAlertMessage(vehicle ? 'vehicle' : workKind(program.data.category, program.data.occupation), area.trim());
    const rows = nearby.filter(id => !alreadyTold.has(id)).map(user_id => ({ user_id, message }));
    if (rows.length) {
      const inserted = await db.from('notifications').insert(rows);
      if (!inserted.error) sent += rows.length;
    }
  }
  const last = events[events.length - 1];
  if (last) await db.from('app_settings').update({ value: last.at }).eq('key', CURSOR_KEY);
  return { events: events.length, sent };
}

/** One polite activation reminder a day (after 9 AM India time) for users who have not paid. */
export async function sendPaymentReminders(db: Db, now = new Date()) {
  const settings = await loadSettings(db);
  if (!settings.paymentReminderEnabled || indiaHour(now) < settings.paymentReminderHour) return { sent: 0 };
  const message = settings.paymentReminderText;
  const dayStart = indiaDayStart(now);
  const told = await db.from('notifications').select('user_id').eq('message', message).gte('created_at', dayStart);
  if (told.error) throw told.error;
  const alreadyTold = new Set((told.data ?? []).map(row => row.user_id));
  const members = await db.from('account_programs').select('user_id').limit(5000);
  if (members.error) throw members.error;
  let sent = 0;
  for (const { user_id } of members.data ?? []) {
    if (sent >= MAX_REMINDERS_PER_RUN) break;
    if (alreadyTold.has(user_id)) continue;
    const [paid, admin] = await Promise.all([
      db.rpc('has_paid_bell', { _user: user_id }),
      db.rpc('has_role', { _user_id: user_id, _role: 'admin' }),
    ]);
    if (paid.error || admin.error || paid.data || admin.data) continue;
    const inserted = await db.from('notifications').insert({ user_id, message });
    if (!inserted.error) sent += 1;
  }
  return { sent };
}

/** Gentle Telugu + Marathi request, sent once a day for 3 days to members without a profile photo. */
export const PHOTO_REMINDER = 'నమస్కారం అండి, దయచేసి మీ ప్రొఫైల్ ఫోటో పెట్టండి. ఫోటో ఉన్నవారిని కస్టమర్లు ఎక్కువగా నమ్ముతారు, మీకు ఎక్కువ గిరాకీ వస్తుంది.\nनमस्कार, कृपया आपला प्रोफाइल फोटो लावा. फोटो असलेल्यांवर ग्राहक जास्त विश्वास ठेवतात आणि तुम्हाला जास्त काम मिळेल.';
const PHOTO_REMINDER_DAYS = 3;

export async function sendPhotoReminders(db: Db, now = new Date()) {
  const hour = indiaHour(now);
  if (hour < 10 || hour >= 20) return { sent: 0 };
  const members = await db.from('profiles').select('id,photo_path').or('photo_path.is.null,photo_path.eq.').limit(5000);
  if (members.error) throw members.error;
  const ids = (members.data ?? []).map(row => row.id);
  if (!ids.length) return { sent: 0 };
  const history = await db.from('notifications').select('user_id,created_at').eq('message', PHOTO_REMINDER).in('user_id', ids);
  if (history.error) throw history.error;
  const dayStart = indiaDayStart(now);
  const counts = new Map<string, { total: number; today: boolean }>();
  for (const row of history.data ?? []) {
    const entry = counts.get(row.user_id) ?? { total: 0, today: false };
    entry.total += 1; if (row.created_at >= dayStart) entry.today = true;
    counts.set(row.user_id, entry);
  }
  let sent = 0;
  for (const id of ids) {
    if (sent >= MAX_REMINDERS_PER_RUN) break;
    const seen = counts.get(id);
    if (seen && (seen.today || seen.total >= PHOTO_REMINDER_DAYS)) continue;
    const allowed = await db.rpc('account_allowed', { _uid: id });
    if (allowed.error || !allowed.data) continue;
    const inserted = await db.from('notifications').insert({ user_id: id, message: PHOTO_REMINDER });
    if (!inserted.error) sent += 1;
  }
  return { sent };
}

export const ROUTE_REMINDER = 'మీ వ్యాపారం / వెహికల్ రూట్ వివరాలు పూర్తి చేయండి. రూట్ ఇస్తేనే మీ దారిలో వచ్చే బుకింగ్‌ల గంట మీకు వెంటనే వస్తుంది.';

/**
 * Providers who ticked "లోకల్ వెహికల్" (saved without a route) get one notification the next day asking for their
 * business / vehicle route details; anyone who has already saved a route is skipped. Never repeated.
 */
export async function sendRouteReminders(db: Db, now = new Date()) {
  const hour = indiaHour(now);
  if (hour < 8 || hour >= 21) return { sent: 0 };
  const programs = await db.from('account_programs').select('user_id,categories')
    .lte('completed_at', new Date(now.getTime() - DAY_MS).toISOString())
    .gte('completed_at', new Date(now.getTime() - PROFILE_REMINDER_WINDOW_DAYS * DAY_MS).toISOString())
    .limit(5000);
  if (programs.error) throw programs.error;
  const ids = (programs.data ?? [])
    .filter(row => (row.categories ?? []).some(item => item.trim().toLowerCase() === 'local vehicle'))
    .map(row => row.user_id);
  if (!ids.length) return { sent: 0 };
  const [history, routes] = await Promise.all([
    db.from('notifications').select('user_id').eq('message', ROUTE_REMINDER).in('user_id', ids),
    db.from('vehicle_route_preferences').select('user_id').in('user_id', ids),
  ]);
  if (history.error) throw history.error;
  if (routes.error) throw routes.error;
  const skip = new Set([...(history.data ?? []), ...(routes.data ?? [])].map(row => row.user_id));
  let sent = 0;
  for (const id of ids) {
    if (sent >= MAX_REMINDERS_PER_RUN) break;
    if (skip.has(id)) continue;
    const allowed = await db.rpc('account_allowed', { _uid: id });
    if (allowed.error || !allowed.data) continue;
    const inserted = await db.from('notifications').insert({ user_id: id, message: ROUTE_REMINDER });
    if (!inserted.error) sent += 1;
  }
  return { sent };
}

export const PROFILE_REMINDER = 'మీ మొబైల్ నంబర్ & ప్రొఫైల్ (పేరు, ఊరు) ఇంకా పూర్తి కాలేదు. ఒక్క నిమిషంలో పూర్తి చేయండి. మీ ఊరి పనులు, వాహనాలు, జాతకం అప్‌డేట్లు నేరుగా మీకే వస్తాయి.';
const DAY_MS = 86_400_000;
/** Accounts older than this are not chased; the reminder is for new members only. */
const PROFILE_REMINDER_WINDOW_DAYS = 7;
const validMobile = (phone: string | null | undefined) => /^[6-9]\d{9}$/.test(phone ?? '');

/**
 * One-tap Google login never asks for the number. 24 hours after joining, members still missing their mobile
 * number, name or town get one notification (phone push included) asking them to finish; never repeated.
 */
export async function sendProfileReminders(db: Db, now = new Date()) {
  const hour = indiaHour(now);
  if (hour < 8 || hour >= 21) return { sent: 0 };
  const members = await db.from('profiles').select('id,phone')
    .lte('created_at', new Date(now.getTime() - DAY_MS).toISOString())
    .gte('created_at', new Date(now.getTime() - PROFILE_REMINDER_WINDOW_DAYS * DAY_MS).toISOString())
    .limit(5000);
  if (members.error) throw members.error;
  const recent = members.data ?? [];
  if (!recent.length) return { sent: 0 };
  // The 3-step profile: a valid mobile and a saved "మీరు ఎవరు?" (account program). Name and town are optional.
  const saved = await db.from('account_programs').select('user_id').in('user_id', recent.map(row => row.id));
  if (saved.error) throw saved.error;
  const withProfile = new Set((saved.data ?? []).map(row => row.user_id));
  const ids = recent.filter(row => !validMobile(row.phone) || !withProfile.has(row.id)).map(row => row.id);
  if (!ids.length) return { sent: 0 };
  const history = await db.from('notifications').select('user_id').eq('message', PROFILE_REMINDER).in('user_id', ids);
  if (history.error) throw history.error;
  const reminded = new Set((history.data ?? []).map(row => row.user_id));
  let sent = 0;
  for (const id of ids) {
    if (sent >= MAX_REMINDERS_PER_RUN) break;
    if (reminded.has(id)) continue;
    const allowed = await db.rpc('account_allowed', { _uid: id });
    if (allowed.error || !allowed.data) continue;
    const inserted = await db.from('notifications').insert({ user_id: id, message: PROFILE_REMINDER });
    if (!inserted.error) sent += 1;
  }
  return { sent };
}

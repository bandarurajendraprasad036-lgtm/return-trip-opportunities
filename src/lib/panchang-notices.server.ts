import type { SupabaseClient } from '@supabase/supabase-js';
import { indianDay } from './daily-devotional';
import { panchangFor, panchangNotice } from './panchang';

/** 05:00-06:59 IST; a late first visit still delivers the day's notice once, never after 7 AM. */
export function panchangWindowOpen(now: Date) {
  const hour = new Date(now.getTime() + 5.5 * 3_600_000).getUTCHours();
  return hour >= 5 && hour < 7;
}

/** Writes today's tithi / nakshatra notice once per opted-in member; the push step delivers it to their phone. */
export async function sendDailyPanchang(db: SupabaseClient, now = new Date()) {
  if (!panchangWindowOpen(now)) return 0;
  const day = indianDay(now);
  const result = await db.rpc('dispatch_daily_panchang', { _day: day, _message: panchangNotice(panchangFor(day)) });
  if (result.error) throw result.error;
  return (result.data as number | null) ?? 0;
}

import { inQuietHours } from './notification-rules';
import { isBellNight } from './bell-rules';
import { notificationWindowOpen } from './work-notification-rules';

type PushPreference = { enabled?: boolean; timezone?: string; quiet_start?: string | null; quiet_end?: string | null; always_on?: boolean | null };

/** 24-hour bell (vehicle owners): delivered with sound at any hour; otherwise the daytime window and quiet hours apply. */
export function pushPolicy(now: Date, preference: PushPreference | null, sound: boolean) {
  if (preference?.always_on) return { allowed: preference.enabled !== false, silent: !sound };
  return { allowed: notificationWindowOpen(now, preference?.timezone ?? 'Asia/Kolkata') && preference?.enabled !== false && !inQuietHours(now, preference?.timezone ?? 'Asia/Kolkata', preference?.quiet_start ?? null, preference?.quiet_end ?? null), silent: !sound || isBellNight(now) };
}
/** Server sound decision for a notice: 'force' rings (₹749), 'silent' is screen only, 'choice' follows the phone's sound switch. */
export function noticeSoundOn(decision: string | null | undefined, deviceSound: boolean) {
  return decision === 'force' || (decision !== 'silent' && deviceSound);
}
export function pushFailure(status: number, body: string) {
  let code = '';
  try { const data = JSON.parse(body); code = data.error?.details?.find((d: { errorCode?: string }) => d.errorCode)?.errorCode ?? ''; } catch { /* Provider may return plain text. */ }
  return { stale: code === 'UNREGISTERED' || code === 'INVALID_ARGUMENT', retry: status === 429 || status >= 500 };
}
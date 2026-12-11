import { createServerFn } from '@tanstack/react-start';

const LOCK_KEY = 'notification_dispatch_last_run';
const MIN_INTERVAL_MS = 60_000;

/**
 * Runs the bell / match / daily notice dispatch while people use the app, at most once a minute
 * for the whole site. The conditional update is the lock, so concurrent visitors never run it twice.
 */
export const tickNotifications = createServerFn({ method: 'POST' }).handler(async () => {
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const now = new Date();
  const threshold = new Date(now.getTime() - MIN_INTERVAL_MS).toISOString();
  await db.from('app_settings').upsert({ key: LOCK_KEY, value: new Date(0).toISOString() }, { onConflict: 'key', ignoreDuplicates: true });
  const claimed = await db.from('app_settings').update({ value: now.toISOString(), updated_at: now.toISOString() }).eq('key', LOCK_KEY).lt('value', threshold).select('key');
  if (claimed.error) { console.error('notification tick lock failed', claimed.error.message); return { ran: false }; }
  if (!claimed.data?.length) return { ran: false };
  try {
    const { dispatchPush } = await import('@/lib/push-dispatch.server');
    const result = await dispatchPush();
    return { ran: true, ...result };
  } catch (error) {
    console.error('notification dispatch failed', error instanceof Error ? error.message : error);
    return { ran: true, failed: true };
  }
});

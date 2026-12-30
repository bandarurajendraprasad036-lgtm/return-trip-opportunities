import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { browserPermission, rememberBellStatus } from '@/lib/browser-notifications';
import { deviceSound, enablePush, pushDeviceId } from '@/lib/firebase-push';
import { registerPushDevice } from '@/lib/push-client';

const linked = new Set<string>();

async function linkThisPhone() {
  const result = await enablePush();
  if (result.status === 'registered' && result.token) await registerPushDevice({ data: { id: pushDeviceId(), token: result.token, sound: deviceSound() } });
}

/**
 * Notifications belong to the account, not to one phone: every phone that has allowed them adds its own token
 * to the account (push_devices, one row per phone), silently on each visit, so a refreshed or new token is
 * always saved. Allow itself is only ever asked by the temple bell tap, never on page load or another tap.
 */
export function AccountPushLink({ userId }: { userId: string }) {
  useEffect(() => {
    if (linked.has(userId) || browserPermission() !== 'granted') return;
    linked.add(userId);
    rememberBellStatus('granted');
    void (async () => {
      await supabase.from('notification_preferences').upsert({ user_id: userId, enabled: true });
      await linkThisPhone();
    })().catch(error => console.warn('push token link failed', error));
  }, [userId]);
  return null;
}

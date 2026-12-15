import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { browserPermission, requestBrowserPermission, rememberBellStatus } from '@/lib/browser-notifications';
import { deviceSound, enablePush, pushDeviceId } from '@/lib/firebase-push';
import { registerPushDevice } from '@/lib/push-client';

const linked = new Set<string>();

async function linkThisPhone() {
  const result = await enablePush();
  if (result.status === 'registered' && result.token) await registerPushDevice({ data: { id: pushDeviceId(), token: result.token, sound: deviceSound() } });
}

/**
 * Notifications belong to the account (its mobile number), not to one phone: once the member switched them on
 * with the home bell, every phone they log in on joins automatically. Already-allowed phones join silently; a
 * new phone asks once, on the member's next tap anywhere (browsers only allow asking during a tap).
 */
export function AccountPushLink({ userId }: { userId: string }) {
  useEffect(() => {
    if (linked.has(userId)) return;
    let active = true;
    let askOnTap: (() => void) | undefined;
    void (async () => {
      const preferences = await supabase.from('notification_preferences').select('enabled').eq('user_id', userId).maybeSingle();
      if (!active || preferences.error || preferences.data?.enabled !== true) return;
      const permission = browserPermission();
      if (permission === 'granted') { linked.add(userId); await linkThisPhone(); return; }
      if (permission !== 'default') return;
      askOnTap = () => {
        document.removeEventListener('pointerdown', askOnTap!, true);
        linked.add(userId);
        void requestBrowserPermission().then(async result => {
          if (result !== 'granted') return;
          rememberBellStatus('granted');
          await linkThisPhone();
        }).catch(() => {});
      };
      document.addEventListener('pointerdown', askOnTap, { capture: true, once: true });
    })().catch(() => {});
    return () => { active = false; if (askOnTap) document.removeEventListener('pointerdown', askOnTap, true); };
  }, [userId]);
  return null;
}

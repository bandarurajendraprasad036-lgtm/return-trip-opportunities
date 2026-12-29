import { supabase } from '@/integrations/supabase/client';
import { markAccountBellActivated } from '@/lib/bell-activation';
import { rememberBellStatus, type PermissionStatus } from '@/lib/browser-notifications';
import { deviceSound, enablePush, pushDeviceId } from '@/lib/firebase-push';
import { markHomeBellRung } from '@/lib/home-bell';
import { registerPushDevice } from '@/lib/push-client';

/**
 * The same steps as the home bell (BellJoin) for a signed-in account: ring saved, bell activated and, when Chrome
 * said Allow, this phone registered for push so notifications keep coming. Background problems never block the caller.
 */
export async function subscribeAccountToBell(userId: string, permission: PermissionStatus) {
  markHomeBellRung(userId);
  await markAccountBellActivated(userId).catch(() => {});
  try {
    const rung = await supabase.rpc('record_my_bell', {});
    if (rung.error) console.warn('bell ring not recorded', rung.error.message);
  } catch (error) { console.warn('bell ring not recorded', error); }
  if (permission === 'denied') { rememberBellStatus('denied'); return; }
  if (permission !== 'granted') return;
  rememberBellStatus('granted');
  try {
    const result = await enablePush();
    const saved = await supabase.from('notification_preferences').upsert({ user_id: userId, enabled: true });
    if (saved.error) throw saved.error;
    if (result.status === 'registered' && result.token) await registerPushDevice({ data: { id: pushDeviceId(), token: result.token, sound: deviceSound() } });
    await supabase.rpc('ensure_my_referral_code');
  } catch (error) { console.warn('bell background registration incomplete', error); }
}

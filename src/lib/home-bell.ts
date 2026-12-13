import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { safeLocal } from '@/lib/safe-storage';

const KEY = 'gayatri-home-bell-touched';
const EVENT = 'gayatri-home-bell-rung';
const ACCOUNT_BELL_QUERY = 'account-home-bell';

/**
 * Records that the big home bell was rung. For a signed-in user it is also saved on the account,
 * so the bell stays on permanently across phones, browsers and logins.
 */
export function markHomeBellRung(userId?: string) {
  try { safeLocal.setItem(KEY, '1'); } catch { /* The account record below is authoritative. */ }
  window.dispatchEvent(new Event(EVENT));
  if (!userId) return;
  // Saving must never block ringing the bell.
  void Promise.resolve()
    .then(() => supabase.from('notification_preferences').upsert({ user_id: userId, enabled: true }, { onConflict: 'user_id' }))
    .then(saved => { if (saved?.error) console.error('home bell save failed', saved.error.message); })
    .catch(() => { /* Device record still keeps the bell on. */ });
}

/** True once the bell was rung on this device or saved on the signed-in account. */
export function useHomeBellRung() {
  const { data: me } = useMe();
  const [deviceRung, setDeviceRung] = useState(false);
  useEffect(() => {
    const read = () => { try { setDeviceRung(safeLocal.getItem(KEY) === '1'); } catch { setDeviceRung(false); } };
    read();
    window.addEventListener(EVENT, read);
    window.addEventListener('storage', read);
    return () => { window.removeEventListener(EVENT, read); window.removeEventListener('storage', read); };
  }, []);
  const { data: accountRung = false } = useQuery({
    queryKey: [ACCOUNT_BELL_QUERY, me?.id],
    enabled: !!me,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('notification_preferences').select('enabled').eq('user_id', me!.id).maybeSingle();
      if (error) return false;
      return data?.enabled === true;
    },
  });
  useEffect(() => {
    if (!accountRung) return;
    try { safeLocal.setItem(KEY, '1'); } catch { /* Account already keeps it on. */ }
  }, [accountRung]);
  return deviceRung || accountRung;
}

/** Blocks a home option until the big bell is rung and points the user to it. */
export function requireHomeBell(rung: boolean, event: { preventDefault: () => void }) {
  if (rung) return true;
  event.preventDefault();
  toast.info('ముందు పైన పెద్ద గంట కొట్టండి');
  document.querySelector('.home-temple-trigger')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  return false;
}

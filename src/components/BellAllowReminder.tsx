import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { BellRing, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { BlockedNotificationsGuide } from '@/components/BlockedNotificationsGuide';
import { supabase } from '@/integrations/supabase/client';
import { BELL_STATUS_TOAST, browserPermission, rememberBellStatus, requestBrowserPermission } from '@/lib/browser-notifications';
import { deviceSound, enablePush, pushDeviceId } from '@/lib/firebase-push';
import { registerPushDevice } from '@/lib/push-client';

const FIRST_DELAY_MS = 20_000;
const REPEAT_MS = 3 * 60_000;

/**
 * Signed-in members whose phone has not allowed notifications see this again and again (shortly after opening the
 * app, every few minutes and each time they come back to it) until they press Allow. Browsers only show their own
 * permission prompt during a tap, so the popup's button asks; a phone that blocked it gets the unblock guide instead.
 * Browsers without notifications (for example iPhone Safari outside the home-screen app) are never nagged.
 */
export function BellAllowReminder({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [guide, setGuide] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const needsAllow = () => { const permission = browserPermission(); return permission === 'default' || permission === 'denied'; };
    if (!needsAllow()) return;
    const show = () => { if (needsAllow() && document.visibilityState === 'visible') setOpen(true); };
    const first = window.setTimeout(show, FIRST_DELAY_MS);
    const repeat = window.setInterval(show, REPEAT_MS);
    const back = () => { if (document.visibilityState === 'visible') window.setTimeout(show, 3_000); };
    document.addEventListener('visibilitychange', back);
    return () => { window.clearTimeout(first); window.clearInterval(repeat); document.removeEventListener('visibilitychange', back); };
  }, []);

  const allow = async () => {
    if (browserPermission() === 'denied') { setOpen(false); setGuide(true); return; }
    setBusy(true);
    try {
      const permission = await requestBrowserPermission();
      if (permission === 'denied') { rememberBellStatus('denied'); setOpen(false); setGuide(true); return; }
      if (permission !== 'granted') return;
      rememberBellStatus('granted');
      setOpen(false);
      toast.success('నోటిఫికేషన్ ఆన్ అయింది', { id: BELL_STATUS_TOAST });
      await supabase.from('notification_preferences').upsert({ user_id: userId, enabled: true });
      const result = await enablePush();
      if (result.status === 'registered' && result.token) await registerPushDevice({ data: { id: pushDeviceId(), token: result.token, sound: deviceSound() } });
    } catch (error) {
      console.warn('bell allow reminder: registration incomplete', error);
    } finally { setBusy(false); }
  };

  return <>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex max-w-[calc(100%-1.5rem)] flex-col items-center gap-4 p-5 text-center sm:max-w-sm">
        <BellRing className="size-12 text-gold" aria-hidden="true" />
        <DialogTitle className="text-pretty text-xl font-extrabold">నోటిఫికేషన్ బెల్ Allow చేయండి</DialogTitle>
        <DialogDescription className="text-pretty text-[15px] leading-relaxed text-foreground">
          Allow నొక్కితేనే మీకు వచ్చే పనులు, వాహనాలు, గంట కొట్టిన వారి వివరాలు వెంటనే మీ మొబైల్ స్క్రీన్ పైకి వస్తాయి. Allow నొక్కే వరకు ఈ గుర్తు మళ్ళీ మళ్ళీ వస్తుంది.
        </DialogDescription>
        <Button type="button" className="min-h-14 w-full text-lg font-extrabold" disabled={busy} onClick={() => void allow()}>
          {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}Allow చేయండి
        </Button>
        <Button type="button" variant="ghost" className="min-h-11" onClick={() => setOpen(false)}>తర్వాత</Button>
      </DialogContent>
    </Dialog>
    <BlockedNotificationsGuide open={guide} onOpenChange={setGuide} onAllowed={() => void allow()} />
  </>;
}

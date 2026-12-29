import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { LoginChoices } from '@/components/LoginChoices';
import { BlockedNotificationsGuide } from '@/components/BlockedNotificationsGuide';
import { supabase } from '@/integrations/supabase/client';
import { playTapBell } from '@/lib/bell';
import { BELL_STATUS_TOAST, browserPermission, requestBrowserPermission, type PermissionStatus } from '@/lib/browser-notifications';
import { subscribeAccountToBell } from '@/lib/bell-subscribe';
import { useMe } from '@/lib/session';

/** Someone who still needs the bell for jathakam: not signed in, or Chrome has not been asked about notifications yet. */
export function needsBellGate(signedIn: boolean) {
  return !signedIn || browserPermission() === 'default';
}

/**
 * Before the AI jathakam: ring the bell (Chrome's Allow is asked in this tap), sign in with Gmail or WhatsApp OTP,
 * then notifications switch on for that account, so jathakam, panchang and offers keep reaching them.
 */
export function BellGate({ onDone, what = 'జాతకం' }: { onDone: () => void; what?: string }) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [stage, setStage] = useState<'ring' | 'login'>('ring');
  const [busy, setBusy] = useState(false);
  const [blockedGuide, setBlockedGuide] = useState(false);
  const asked = useRef<Promise<PermissionStatus> | null>(null);

  const subscribe = async () => {
    setBusy(true);
    try {
      const userId = (await supabase.auth.getSession()).data.session?.user.id;
      if (!userId) { setStage('login'); return; }
      const permission = await (asked.current ?? requestBrowserPermission());
      await subscribeAccountToBell(userId, permission);
      await qc.invalidateQueries({ queryKey: ['me'] });
      if (permission === 'denied') { setBlockedGuide(true); return; }
      if (permission === 'granted') toast.success('నోటిఫికేషన్ ఆన్ అయింది', { id: BELL_STATUS_TOAST });
      onDone();
    } finally { setBusy(false); }
  };

  const ring = () => {
    playTapBell();
    // Chrome only shows Allow during a tap, so it is asked right here, before the login.
    asked.current = requestBrowserPermission();
    if (!me) { setStage('login'); return; }
    void subscribe();
  };

  return <section aria-label="ముందు గంట కొట్టండి" className="flex flex-col items-center gap-3 text-center">
    {stage === 'ring' ? <>
      <p className="text-pretty text-lg font-extrabold leading-snug text-gold">{what} కోసం ముందు గంట కొట్టండి</p>
      <Button type="button" variant="ghost" onClick={ring} disabled={busy} aria-label="గంట కొట్టండి · Ring the bell"
        className="home-bell grid size-24 place-items-center rounded-full border-2 border-gold text-gold [&_svg:not([class*='size-'])]:size-14 [&_svg]:size-14">
        {busy ? <Loader2 className="size-12 animate-spin" aria-hidden="true" /> : <Bell className="size-14" aria-hidden="true" />}
      </Button>
      <ol className="flex list-decimal flex-col gap-1 pl-5 text-left text-sm leading-relaxed">
        <li className="text-pretty">గంట నొక్కగానే Chrome అడిగే <b>Allow</b> నొక్కండి.</li>
        <li className="text-pretty">Gmail లేదా మొబైల్ నంబర్ + WhatsApp కోడ్‌తో లాగిన్ అవ్వండి.</li>
        <li className="text-pretty">అంతే! మీ {what} వెంటనే, ఆ తర్వాత నిత్య పంచాంగం & ఆఫర్ల నోటిఫికేషన్లు ఎప్పటికీ వస్తాయి.</li>
      </ol>
    </> : <div className="flex w-full flex-col gap-3 text-left">
      <p role="status" className="text-pretty rounded-lg border-2 border-gold p-3 text-base font-extrabold leading-snug text-gold">మీ గంట నమోదు కావడానికి లాగిన్ అవ్వండి. ఆ తర్వాత వెంటనే మీ {what}.</p>
      {busy ? <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="size-4 animate-spin" aria-hidden="true" />నోటిఫికేషన్లు ఆన్ అవుతున్నాయి…</p>
        : <LoginChoices purpose="register" onDone={() => void subscribe()} />}
    </div>}
    <BlockedNotificationsGuide open={blockedGuide} onAllowed={() => void subscribe()}
      onOpenChange={open => { setBlockedGuide(open); if (!open) onDone(); }} />
  </section>;
}

import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { InstallButton } from '@/components/AppHelpers';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useMe } from '@/lib/session';
import { LoginChoices, type LoginMethod } from '@/components/LoginChoices';
import { MyPhoneVerification, useMyMobileVerified } from '@/components/MyPhoneVerification';
import { FoundingOfferBanner } from '@/components/FreeOffers';
import { markAccountBellActivated } from '@/lib/bell-activation';
import { enablePush, pushDeviceId, deviceSound } from '@/lib/firebase-push';
import { registerPushDevice } from '@/lib/push-client';
import { referralLink } from '@/lib/account-program';
import { supabase } from '@/integrations/supabase/client';
import { shareReferralWithImage } from '@/lib/share-referral';
import { markHomeBellRung, useHomeBellRung } from '@/lib/home-bell';
import { requestBrowserPermission, shouldShowDeniedNotice, rememberBellStatus, BELL_STATUS_TOAST } from '@/lib/browser-notifications';
import { bellErrorMessage, isProfileRequired, retryBell } from '@/lib/bell-request';
import { ReferralCodePicker } from '@/components/ReferralCodePicker';
import { BellLiveBadge } from '@/components/BellLiveBadge';
import { playTapBell } from '@/lib/bell';
import { safeLocal } from '@/lib/safe-storage';

type InstallEvent = Event & { prompt: () => Promise<void> };
type Stage = 'login' | 'verify' | 'joined';
const LOGIN_PROMPT = 'గంట కొట్టడానికి మరియు ఓటు వేయడానికి Google తో లేదా మొబైల్ నంబర్ + SMS OTP తో లాగిన్ అవ్వండి.';

/**
 * Bell → mobile number + SMS OTP → bell counted → vote → profile details.
 * The neighbourhood broadcast itself needs a complete profile, so it runs once the details are filled.
 */
export function BellJoin({ children }: { children?: React.ReactNode }) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const verified = useMyMobileVerified();
  const voted = useQuery({
    queryKey: ['award-has-voted', me?.id],
    enabled: !!me,
    queryFn: async () => ((await supabase.from('award_votes').select('category').eq('voter_id', me!.id).limit(1)).data ?? []).length > 0,
  });
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [stage, setStage] = useState<Stage | null>(null);
  const [touched, setTouched] = useState(false);
  const activating = useRef(false);
  const homeRung = useHomeBellRung();
  const code = me?.profile?.referral_code ?? '';

  useEffect(() => {
    setInstalled(safeLocal.getItem('gayatri-installed-confirmed') === '1' || matchMedia('(display-mode: standalone)').matches);
    setTouched(safeLocal.getItem('gayatri-home-bell-touched') === '1');
    const onPrompt = (e: Event) => { e.preventDefault(); setInstall(e as InstallEvent); };
    const onInstalled = () => { safeLocal.setItem('gayatri-installed-confirmed', '1'); setInstalled(true); setInstall(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);

  // Returning from another sign-in path (e.g. an older link) reopens the referral view once.
  useEffect(() => {
    if (me && window.location.hash === '#bell-referral') {
      setStage('joined'); markHomeBellRung(me.id); setTouched(true);
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
  }, [me]);

  const share = () => { if (code) void shareReferralWithImage(`మీ రిఫరల్ కోడ్: ${code}\n${referralLink(code)}`); };

  /** Notifications on + bell counted for the account; background registration problems never block the flow. */
  const activate = async () => {
    if (activating.current) return;
    activating.current = true;
    try {
      // Ask first, while the tap still counts as a user gesture.
      const asked = requestBrowserPermission();
      const userId = me?.id ?? (await supabase.auth.getSession()).data.session?.user.id;
      if (!userId) return;
      await markAccountBellActivated(userId).catch(() => {});
      const permission = await asked;
      if (permission === 'denied') { if (shouldShowDeniedNotice()) toast.info('మీ బ్రౌజర్ సెట్టింగ్స్ లో నోటిఫికేషన్ ఆన్ చేయండి', { id: BELL_STATUS_TOAST }); return; }
      if (permission !== 'granted') return;
      rememberBellStatus('granted');
      toast.success('నోటిఫికేషన్ ఆన్ అయింది', { id: BELL_STATUS_TOAST });
      try {
        const result = await enablePush();
        const saved = await supabase.from('notification_preferences').upsert({ user_id: userId, enabled: true });
        if (saved.error) throw saved.error;
        if (result.status === 'registered' && result.token) await registerPushDevice({ data: { id: pushDeviceId(), token: result.token, sound: deviceSound() } });
        await supabase.rpc('ensure_my_referral_code');
      } catch (error) { console.warn('bell background registration incomplete', error); }
    } finally {
      activating.current = false;
      await qc.invalidateQueries({ queryKey: ['me'] });
    }
  };

  /** Verified mobile: count the ring, then vote (first time) and fill details, or share the referral code. */
  const afterVerified = async (firstVote: boolean) => {
    void activate();
    try { await retryBell(() => supabase.rpc('ring_my_main_bell')); }
    catch (error) { if (!isProfileRequired(error)) toast.error(bellErrorMessage(error)); }
    if (firstVote) {
      setStage(null);
      toast.success('మీ గంట నమోదైంది! ఇప్పుడు మీకు నచ్చిన విజేతకు ఓటు వేయండి');
      window.location.hash = 'awards';
    } else setStage('joined');
  };

  const click = async () => {
    markHomeBellRung(me?.id); setTouched(true); playTapBell();
    if (!installed && install) { try { await install.prompt(); } catch { toast.info('మీ బ్రౌజర్ లో డౌన్లోడ్ ఎంచుకోండి'); } setInstall(null); }
    if (!me) { setStage('login'); return; }
    if (!verified.data) { setStage('verify'); return; }
    await afterVerified(!voted.data);
  };

  const onLoggedIn = async (method: LoginMethod) => {
    // A Google number is not SMS-verified yet: the member is signed in now, and the next ring asks for the code.
    if (method === 'google') { setStage(null); return; }
    const userId = (await supabase.auth.getSession()).data.session?.user.id;
    const hasVote = userId ? ((await supabase.from('award_votes').select('category').eq('voter_id', userId).limit(1)).data ?? []).length > 0 : false;
    await afterVerified(!hasVote);
  };

  return <>
    <Button type="button" variant="ghost" onClick={() => void click()} aria-label="గంట కొట్టండి · Ring the bell"
      className={children ? 'home-temple-trigger' : 'home-bell mx-auto grid size-20 place-items-center text-gold'}>
      {children ?? <Bell className="size-16" />}
    </Button>
    <p className="flex justify-center"><BellLiveBadge /></p>
    <p className="text-center text-2xl font-extrabold text-gold">ఏది కావాలన్నా గంట కొట్టు</p>
    <p className="text-pretty px-2 text-center text-base font-bold leading-relaxed">మీరు ఓటు వేయాలన్నా ముందు గంట కొట్టండి — ఆ తర్వాత మీ మొబైల్ నంబర్ & OTP తో ఎంటర్ అయి ఓటు వేయండి.</p>
    <div className="home-action-row" aria-label="గంట కింద ఎంపికలు">
      <Button variant="outline" className={`home-action ${touched || homeRung ? '' : 'homeRow-reminder'}`} onClick={() => void click()}><Bell className="size-5" /><span>గంట కొట్టండి</span></Button>
      <InstallButton homeRow remind />
    </div>
    {!me && <FoundingOfferBanner />}

    <Dialog open={stage !== null} onOpenChange={value => { if (!value) setStage(null); }}>
      <DialogContent className="top-2 max-h-[min(85svh,calc(var(--keyboard-safe-height,100svh)-1rem))] translate-y-0 overflow-y-auto overscroll-contain pb-40 sm:top-[50%] sm:translate-y-[-50%]">
        {stage === 'joined' ? <>
          <DialogTitle>{'🎉 మీరు ఆల్రెడీ జాయిన్ అయ్యారు!'}</DialogTitle>
          <DialogDescription asChild><div className="flex flex-col gap-3 text-lg">
            <p>మీ రిఫరల్ కోడ్ ద్వారా మరి కొంతమందిని జాయిన్ చేయండి!</p>
            <Button className="w-full" onClick={() => { setStage(null); window.location.hash = 'awards'; }}>మీకు నచ్చిన విజేతకు ఓటు వేయండి</Button>
          </div></DialogDescription>
          <p className="text-xl font-bold">మీ రిఫరల్ కోడ్: <span translate="no">{code || 'వస్తుంది'}</span></p>
          <ReferralCodePicker />
          <Button disabled={!code} onClick={async () => { if (!code) return; try { await navigator.clipboard.writeText(`${code}\n${referralLink(code)}`); toast.success('కాపీ చేశాం'); } catch { share(); } }}>రిఫరల్ కోడ్ షేర్ చేయండి</Button>
          <Button disabled={!code} variant="outline" onClick={share}>వాట్సాప్ లో షేర్ చేయండి</Button>
        </> : <>
          <DialogTitle className="text-pretty leading-snug text-gold">{LOGIN_PROMPT}</DialogTitle>
          <DialogDescription>{stage === 'login' ? 'Gmail తో ఒక్క టచ్‌లో, లేదా 10 అంకెల మొబైల్ నంబర్ + 6 అంకెల SMS కోడ్‌తో.' : '10 అంకెల మొబైల్ నంబర్ ఇవ్వండి, మీ ఫోన్‌కు వచ్చే 6 అంకెల SMS కోడ్ టైప్ చేయండి.'}</DialogDescription>
          <FoundingOfferBanner />
          {stage === 'login'
            ? <LoginChoices purpose="register" onDone={method => void onLoggedIn(method)} />
            : <MyPhoneVerification purpose="vote" onDone={() => void afterVerified(!voted.data)} />}
        </>}
      </DialogContent>
    </Dialog>
  </>;
}

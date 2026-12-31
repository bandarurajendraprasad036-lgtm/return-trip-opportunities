import { useEffect, useId, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Bell, UserRound } from 'lucide-react';
import { OPEN_PROFILE_DETAILS } from '@/lib/focus-empty-field';
import { InstallButton } from '@/components/AppHelpers';
import { promptInstall, useInstallPrompt } from '@/lib/install-prompt';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useMe } from '@/lib/session';
import { LoginChoices } from '@/components/LoginChoices';
import { CompetitionBoxes } from '@/components/CompetitionBoxes';
import { FoundingOfferBanner } from '@/components/FreeOffers';
import { markAccountBellActivated } from '@/lib/bell-activation';
import { enablePush, pushDeviceId, deviceSound } from '@/lib/firebase-push';
import { registerPushDevice } from '@/lib/push-client';
import { supabase } from '@/integrations/supabase/client';
import { markHomeBellRung, useHomeBellRung } from '@/lib/home-bell';
import { browserPermission, requestBrowserPermission, rememberBellStatus, BELL_STATUS_TOAST } from '@/lib/browser-notifications';
import { BlockedNotificationsGuide } from '@/components/BlockedNotificationsGuide';
import { bellErrorMessage, isProfileRequired, retryBell } from '@/lib/bell-request';
import { OrgChatButton } from '@/components/OrgChatButton';
import { playTapBell } from '@/lib/bell';
import { safeLocal } from '@/lib/safe-storage';
import { BELL_SIGNUP_EVENT, clearVoiceSignup, missingSteps, readVoiceSignup, saveSpokenProfile, VOICE_LOGIN_EVENT, VOICE_REGISTERED_EVENT } from '@/lib/voice-signup';
import { useCompetitionEnabled } from '@/lib/use-public-settings';
import { awardErrorMessage } from '@/lib/awards';
import { BELL_VOTE_NOTICE, COMPETITION_BOARD_QUERY, RING_BELL_EVENT } from '@/lib/competition-boxes';
import { typedMobile } from '@/lib/horoscope-offer';

type Stage = 'login' | 'phone' | 'vote';
type BellRecord = { mobile: string | null; verified: boolean };
const LOGIN_PROMPT = 'గంట కొట్టడానికి మరియు ఓటు వేయడానికి Google తో లేదా మొబైల్ నంబర్ + WhatsApp OTP తో లాగిన్ అవ్వండి.';

/** Saves the ring for the signed-in account on the server; with `mobile`, also saves that number when none is saved yet. */
async function recordBell(mobile?: string): Promise<BellRecord> {
  const { data, error } = await supabase.rpc('record_my_bell', mobile ? { _mobile: mobile } : {});
  if (error) throw error;
  return (data as unknown as BellRecord | null) ?? { mobile: null, verified: false };
}

/**
 * Bell → sign in (Gmail or WhatsApp OTP) → ring saved → mobile number (typed number counts straight away,
 * no waiting for an OTP) → voting popup with every competition box.
 */
export function BellJoin({ children, redirectTo, voiceSignup = false, autoRing = false, belowTitle, underChat, actionRow = true, foundingOffer = true, chatBanner = true, profileRow = false }: {
  children?: React.ReactNode;
  /** Home: the row under the bell is "ఫోన్లో పెట్టుకోండి" (left) | gold "మీ వివరాలు నింపండి" (right) instead of the ring button. */
  profileRow?: boolean;
  /** The big "మా సంస్థతో చాట్ చేయండి" banner under the bell; home shows a small Help button at the top instead. */
  chatBanner?: boolean;
  /** Home: the 2027 rashi phalalu box, right under "మా సంస్థతో చాట్ చేయండి" and above "ఏది కావాలన్నా గంట కొట్టు". */
  underChat?: React.ReactNode;
  /**
   * Home page: the tap rings the bell and asks Allow for notifications and the mic, then the avatar below takes
   * name → mobile → work → town by voice and saves the account. Stays on this page (no competition page).
   */
  voiceSignup?: boolean;
  /** The "గంట కొట్టండి / install" button row; the home page follows the admin's switch. */
  actionRow?: boolean;
  /** The founding offer banner for guests; the home page follows the admin's switch. */
  foundingOffer?: boolean;
  /** Home page: the tap rings the bell and goes straight to the competition page, which finishes the flow. */
  redirectTo?: '/competition';
  /** Competition page opened by the home bell: continue (sign in → mobile → vote) here; votes are on the page itself. */
  autoRing?: boolean;
  /** Shown under "ఏది కావాలన్నా నన్ను అడుగు" in place of the vote notice (the home avatar box + quick buttons). */
  belowTitle?: React.ReactNode;
}) {
  const { data: me, isPending: meLoading } = useMe();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const install = useInstallPrompt();
  const [installed, setInstalled] = useState(false);
  const [stage, setStage] = useState<Stage | null>(null);
  const [touched, setTouched] = useState(false);
  const [blockedGuide, setBlockedGuide] = useState(false);
  const afterGuide = useRef<(() => void) | null>(null);
  const activating = useRef(false);
  const homeRung = useHomeBellRung();
  // Competition OFF (admin): no voting popup and no voting text anywhere.
  const competitionOn = useCompetitionEnabled('votePopup');

  useEffect(() => {
    setInstalled(safeLocal.getItem('gayatri-installed-confirmed') === '1' || matchMedia('(display-mode: standalone)').matches);
    setTouched(safeLocal.getItem('gayatri-home-bell-touched') === '1');
    const onInstalled = () => { safeLocal.setItem('gayatri-installed-confirmed', '1'); setInstalled(true); };
    window.addEventListener('appinstalled', onInstalled);
    return () => window.removeEventListener('appinstalled', onInstalled);
  }, []);

  // Returning from another sign-in path (e.g. an older link) reopens the referral view once.
  useEffect(() => {
    if (me && window.location.hash === '#bell-referral') {
      markHomeBellRung(me.id); setTouched(true);
      toast.success('మీ గంట నమోదైంది');
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
  }, [me]);

  /** Notifications on for the account; background registration problems never block the flow. */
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
      // A refusal in this tap's prompt, or an earlier block: the guide popup explains how to allow it.
      if (permission === 'denied') { rememberBellStatus('denied'); return; }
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

  /** Mobile saved: neighbourhood ring (needs a complete profile; skipped quietly otherwise), then the voting popup. */
  const finish = async () => {
    try { await retryBell(() => supabase.rpc('ring_my_main_bell')); }
    catch (error) { if (!isProfileRequired(error)) toast.error(bellErrorMessage(error)); }
    await Promise.all([qc.invalidateQueries({ queryKey: ['me'] }), qc.invalidateQueries({ queryKey: COMPETITION_BOARD_QUERY })]);
    toast.success('మీ గంట నమోదైంది!');
    if (autoRing) {
      // The competition page already lists every box: just bring the voting into view.
      setStage(null);
      document.getElementById('competition-votes')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    setStage(competitionOn ? 'vote' : null);
  };

  /** Signed in: save the ring on the server first, then ask for the mobile only if the account has none. */
  const proceed = async () => {
    try {
      // Name, town and mobile told to the avatar by voice complete the registration with this ring.
      const spoken = readVoiceSignup();
      if (spoken) await saveSpokenProfile(spoken).catch(() => false);
      const saved = await recordBell(spoken?.mobile || undefined);
      if (spoken) { clearVoiceSignup(); void qc.invalidateQueries({ queryKey: ['me'] }); }
      if (!saved.mobile) { setStage('phone'); return; }
      await finish();
    } catch (error) {
      toast.error(awardErrorMessage(error));
    }
  };

  const click = async () => {
    // Once blocked the browser never asks again, so every tap first explains how to unblock it;
    // the usual bell flow (login, details) continues when the guide is closed, so it never hides behind them.
    if (browserPermission() === 'denied') { playTapBell(); afterGuide.current = () => void tap(); setBlockedGuide(true); return; }
    await tap();
  };
  const closeGuide = (open: boolean) => {
    setBlockedGuide(open);
    if (open) return;
    const next = afterGuide.current;
    afterGuide.current = null;
    next?.();
  };
  const tap = async () => {
    markHomeBellRung(me?.id); setTouched(true); playTapBell();
    if (voiceSignup) {
      // Notifications are asked during this tap; the mic only after that answer (Chrome cancels a second prompt shown at once).
      const mic = activate().catch(() => {}).then(() => navigator.mediaDevices?.getUserMedia
        ? navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => stream.getTracks().forEach(track => track.stop())).catch(() => {})
        : undefined);
      if (!me || missingSteps(true, me.profile).length) {
        // Allow pressed (or refused): the avatar opens the mic and asks the details one after another.
        void mic.then(() => window.dispatchEvent(new Event(BELL_SIGNUP_EVENT)));
        return;
      }
      if (competitionOn) toast.info(BELL_VOTE_NOTICE, { id: 'bell-vote-notice', duration: 6000 });
      await proceed();
      return;
    }
    if (redirectTo) {
      // Notifications can only be asked for during this tap; the rest continues on the competition page.
      void activate();
      void navigate({ to: redirectTo, search: { ring: 1 } });
      return;
    }
    if (competitionOn) toast.info(BELL_VOTE_NOTICE, { id: 'bell-vote-notice', duration: 6000 });
    // Notifications switch on with this one tap (the browser only allows asking during a tap).
    void activate();
    if (!installed && install) await promptInstall();
    if (!me) { setStage('login'); return; }
    await proceed();
  };

  const latestClick = useRef(click);
  latestClick.current = click;
  // A vote button tapped by someone not yet signed in / without a mobile starts this same flow.
  useEffect(() => {
    const onRing = () => { void latestClick.current(); };
    window.addEventListener(RING_BELL_EVENT, onRing);
    return () => window.removeEventListener(RING_BELL_EVENT, onRing);
  }, []);

  const latestActivate = useRef(activate);
  latestActivate.current = activate;
  // Voice registration finished: notifications and push for the new account (Allow was already given on the tap).
  // If a new account could not be made, the normal login box finishes it with the spoken details.
  useEffect(() => {
    if (!voiceSignup) return;
    const onRegistered = () => { void latestActivate.current(); void qc.invalidateQueries({ queryKey: ['me'] }); };
    const onLogin = () => setStage('login');
    window.addEventListener(VOICE_REGISTERED_EVENT, onRegistered);
    window.addEventListener(VOICE_LOGIN_EVENT, onLogin);
    return () => { window.removeEventListener(VOICE_REGISTERED_EVENT, onRegistered); window.removeEventListener(VOICE_LOGIN_EVENT, onLogin); };
  }, [voiceSignup, qc]);

  // Arrived from the home bell: once we know who is signed in, continue the same flow (no second tap needed).
  const continued = useRef(false);
  useEffect(() => {
    if (!autoRing || continued.current || meLoading) return;
    continued.current = true;
    if (!me) { setStage('login'); return; }
    void proceed();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when the session is known
  }, [autoRing, meLoading, me]);

  const onLoggedIn = async () => {
    void activate();
    await proceed();
  };

  return <>
    <Button type="button" variant="ghost" onClick={() => void click()} aria-label="గంట కొట్టండి · Ring the bell"
      className={children ? 'home-temple-trigger' : 'home-bell mx-auto grid size-20 place-items-center text-gold'}>
      {children ?? <Bell className="size-16" />}
    </Button>
    <BlockedNotificationsGuide open={blockedGuide} onOpenChange={closeGuide} onAllowed={() => void activate()} />
    {/* The "LIVE ON · 9:00 AM – 8:30 PM" badge is hidden; the bell's sound hours still apply (lib/bell). */}
    {/* In-app chat instead of WhatsApp 917995799088: no Authkey cost, works for everyone. */}
    {chatBanner && <OrgChatButton />}
    {underChat && <div className="w-full px-3">{underChat}</div>}
    {voiceSignup
      ? <h2 className="bell-title text-balance px-3 py-1 text-center font-extrabold text-gold">ఏది కావాలన్నా నన్ను అడుగు</h2>
      : <p className="text-center text-2xl font-extrabold text-gold">ఏది కావాలన్నా గంట కొట్టు</p>}
    {belowTitle ?? (competitionOn && <p className="text-pretty px-2 text-center text-base font-bold leading-relaxed">{BELL_VOTE_NOTICE}</p>)}
    {actionRow && profileRow && <div className="home-action-row" aria-label="గంట కింద ఎంపికలు">
      <InstallButton homeRow remind />
      {/* Opens the same "మీ వివరాలు నింపండి" form in the profile box below (TopProfileBox), unchanged. */}
      <Button variant="outline" className="home-action border-2 border-gold text-gold shadow-md" aria-controls="home-profile-details"
        onClick={() => window.dispatchEvent(new Event(OPEN_PROFILE_DETAILS))}>
        <UserRound className="size-5" aria-hidden="true" />
        <span className="font-extrabold">మీ వివరాలు నింపండి</span>
        <span className="text-pretty text-[11px] font-normal leading-tight text-foreground">మీ పూర్తి వివరాలు నింపితేనే ఏ ఆప్షన్ అయినా పనిచేస్తుంది</span>
      </Button>
    </div>}
    {actionRow && !profileRow && <div className="home-action-row" aria-label="గంట కింద ఎంపికలు">
      <Button variant="outline" className={`home-action ${touched || homeRung ? '' : 'homeRow-reminder'}`} onClick={() => void click()}><Bell className="size-5" /><span>గంట కొట్టండి</span></Button>
      {!voiceSignup && <InstallButton homeRow remind />}
    </div>}
    {foundingOffer && !me && <FoundingOfferBanner />}

    <Dialog open={stage !== null} onOpenChange={value => { if (!value) setStage(null); }}>
      <DialogContent className="top-2 max-h-[min(85svh,calc(var(--keyboard-safe-height,100svh)-1rem))] translate-y-0 overflow-y-auto overscroll-contain pb-40 sm:top-[50%] sm:translate-y-[-50%]">
        {stage === 'vote' ? <>
          <DialogTitle className="text-pretty text-2xl leading-snug text-gold">ఓటింగ్ · Voting</DialogTitle>
          <DialogDescription className="text-base leading-relaxed text-foreground">మీ గంట నమోదైంది. మీకు నచ్చినదాన్ని టచ్ చేసి ఇప్పుడే ఓటు వేయండి — ఓట్లు లైవ్‌లో కనిపిస్తాయి.</DialogDescription>
          <CompetitionBoxes />
          <div className="flex flex-col gap-2">
            <Button variant="outline" className="min-h-12 whitespace-normal text-base" onClick={() => { setStage(null); window.location.hash = 'awards'; }}>అవార్డుల కేటగిరీల్లో ఓటు వేయండి</Button>
            <Button variant="ghost" className="min-h-12 text-base" onClick={() => { setStage(null); toast.info('సరే! హోమ్ పేజీలో ఎప్పుడైనా ఓటు వేయవచ్చు'); }}>తర్వాత ఓటు వేస్తాను · Vote Later</Button>
          </div>
        </> : stage === 'phone' ? <>
          <DialogTitle className="text-pretty leading-snug text-gold">{BELL_VOTE_NOTICE}</DialogTitle>
          <DialogDescription>మీ 10 అంకెల మొబైల్ నంబర్ టైప్ చేయండి — వెంటనే మీ గంట & ఓటు కౌంట్ అవుతాయి (1 మొబైల్ నంబర్ = 1 ఓటు).</DialogDescription>
          <MobileFallbackForm onSaved={() => void finish()} />
        </> : <>
          <p role="status" className="rounded-lg border-2 border-gold p-3 text-pretty text-lg font-extrabold leading-snug text-gold">{competitionOn ? BELL_VOTE_NOTICE : 'మీ గంట నమోదు కావడానికి లాగిన్ అవ్వండి.'}</p>
          <DialogTitle className="text-pretty leading-snug">{competitionOn ? LOGIN_PROMPT : LOGIN_PROMPT.replace(' మరియు ఓటు వేయడానికి', '')}</DialogTitle>
          <DialogDescription>Gmail తో ఒక్క టచ్‌లో, లేదా 10 అంకెల మొబైల్ నంబర్ + WhatsApp కోడ్‌తో. WhatsApp కోడ్ రాకపోతే Gmail తో లాగిన్ అయి మీ నంబర్ టైప్ చేయండి — మీ గంట & ఓటు వెంటనే కౌంట్ అవుతాయి.</DialogDescription>
          <FoundingOfferBanner />
          <LoginChoices purpose="register" onDone={() => void onLoggedIn()} />
        </>}
      </DialogContent>
    </Dialog>
  </>;
}

/** The typed number is saved directly (no OTP wait); it never replaces a saved number or takes another account's. */
function MobileFallbackForm({ onSaved }: { onSaved: () => void }) {
  const id = useId();
  const [mobile, setMobile] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const valid = /^[6-9][0-9]{9}$/.test(mobile);
  const submit = async () => {
    if (!valid) { setError('6, 7, 8 లేదా 9 తో మొదలయ్యే 10 అంకెల నంబర్ ఇవ్వండి'); return; }
    setBusy(true); setError('');
    try {
      const saved = await recordBell(mobile);
      if (!saved.mobile) throw new Error('MOBILE_REQUIRED');
      onSaved();
    } catch (failure) {
      setError(awardErrorMessage(failure));
    } finally { setBusy(false); }
  };
  return <form className="flex flex-col gap-2" onSubmit={event => { event.preventDefault(); void submit(); }}>
    <Label htmlFor={`${id}-mobile`} className="text-base font-bold">మొబైల్ నంబర్</Label>
    <Input id={`${id}-mobile`} type="tel" inputMode="tel" autoComplete="tel-national" maxLength={18} value={mobile}
      aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}
      onChange={event => setMobile(typedMobile(event.target.value))} placeholder="9876543210" className="min-h-12 text-lg" />
    {error && <p id={`${id}-error`} role="alert" className="text-sm font-bold text-destructive">{error}</p>}
    <Button type="submit" className="min-h-12 text-base" disabled={busy || mobile.length !== 10}>{busy ? 'సేవ్ చేస్తున్నాం…' : 'నంబర్ సేవ్ చేసి ఓటు వేయండి'}</Button>
  </form>;
}

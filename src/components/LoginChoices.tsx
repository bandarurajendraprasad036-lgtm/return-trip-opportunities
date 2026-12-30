import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { FirebaseSmsLogin } from '@/components/FirebaseSmsLogin';
import { WhatsAppOtp } from '@/components/WhatsAppOtp';
import { GOOGLE_NEW_TAB_NOTICE, IN_APP_NOTICE, OpenInBrowserHelp, inAppBrowser, startGoogleOAuth } from '@/components/GoogleSignInButton';
import { supabase } from '@/integrations/supabase/client';
import { firebaseErrorCode, GOOGLE_POPUP_CANCELLED, googlePopupIdToken, warmGooglePopup } from '@/lib/firebase-google';
import type { OtpPurpose } from '@/lib/firebase-phone';
import { useHoldLoginFlow } from '@/lib/login-flow';
import { FALLBACK_PHONE_KEY, reportLoginProblem } from '@/lib/login-issues';
import { googleLogin } from '@/lib/phone-auth.functions';
import { safeSession } from '@/lib/safe-storage';
import { useLoginConfig } from '@/lib/use-public-settings';

export type LoginMethod = 'google' | 'phone' | 'whatsapp';

/**
 * Login with automatic fallback:
 *   1. WhatsApp code (Authkey) — "sent" only after Authkey accepts it.
 *   2. Not delivered / 5 s timeout → the admin's bell rings and Google sign-in opens by itself.
 *   3. Google fails or is cancelled → Firebase SMS code.
 */
export function LoginChoices({ onDone, startWith = 'whatsapp' }: { purpose: OtpPurpose; onDone: (method: LoginMethod) => void; startWith?: 'whatsapp' | 'sms' }) {
  const qc = useQueryClient();
  const login = useLoginConfig();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [smsOpen, setSmsOpen] = useState(startWith === 'sms');
  const [lastPhone, setLastPhone] = useState('');
  useHoldLoginFlow(busy);
  useEffect(() => { void warmGooglePopup().catch(() => {}); }, []);
  useEffect(() => { setLastPhone(current => current || (safeSession.getItem(FALLBACK_PHONE_KEY) ?? '')); }, []);

  /** Tier 3. */
  const openSms = (why: string) => {
    if (!login.enable_otp_login) { setError(`${why} దయచేసి కొద్దిసేపటి తర్వాత మళ్ళీ ప్రయత్నించండి.`); return; }
    setError('');
    setNotice(`${why} కింద SMS కోడ్‌తో లాగిన్ అవ్వండి.`);
    setSmsOpen(true);
  };

  /** Tier 2, started automatically: no tap to open a popup with, so the page-based Google sign-in is used. */
  const autoGoogle = async (phone: string) => {
    setLastPhone(phone);
    safeSession.setItem(FALLBACK_PHONE_KEY, phone);
    if (!login.enable_google_login || inAppBrowser()) { openSms('WhatsApp కోడ్ వెళ్లలేదు.'); return; }
    setNotice('WhatsApp కోడ్ వెళ్లలేదు. Google లాగిన్ తెరుస్తున్నాం…');
    setBusy(true);
    try {
      const result = await startGoogleOAuth();
      if (result === 'new-tab') setNotice(GOOGLE_NEW_TAB_NOTICE);
      else if (result !== 'redirecting') { reportLoginProblem('google', 'auto-start-failed', { phone }); openSms('Google లాగిన్ మొదలు కాలేదు.'); }
    } finally { setBusy(false); }
  };

  /** Tier 2, tapped by the member: Google popup first, page-based sign-in if the popup cannot open. */
  const google = async () => {
    if (busy) return;
    setError(''); setNotice('');
    if (inAppBrowser()) { setError(IN_APP_NOTICE); openSms('ఈ బ్రౌజర్‌లో Google లాగిన్ పనిచేయదు.'); return; }
    setBusy(true);
    try {
      let idToken: string;
      try { idToken = await googlePopupIdToken(); }
      catch (failure) {
        const code = firebaseErrorCode(failure) || 'unknown';
        if (GOOGLE_POPUP_CANCELLED.has(code)) { reportLoginProblem('google', `cancelled:${code}`, { phone: lastPhone }); openSms('Google లాగిన్ రద్దయింది.'); return; }
        // Unlisted reasons (e.g. a domain Firebase does not allow, like the v0 preview) are reported for the admin.
        if (code !== 'auth/unauthorized-domain') reportLoginProblem('google', `popup:${code}`, { phone: lastPhone });
        const result = await startGoogleOAuth();
        if (result === 'new-tab') setNotice(GOOGLE_NEW_TAB_NOTICE);
        else if (result !== 'redirecting') { setError(result.error); openSms('Google లాగిన్ కాలేదు.'); }
        return;
      }
      try {
        const { tokenHash } = await googleLogin({ data: { idToken } });
        const { error: sessionError } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
        if (sessionError) throw sessionError;
        await qc.invalidateQueries();
        safeSession.removeItem(FALLBACK_PHONE_KEY);
        // Logged in either way; without a number the app-wide popup asks for it, with a "Later" choice.
        toast.success('లాగిన్ అయ్యారు');
        onDone('google');
      } catch (failure) {
        const code = failure instanceof Error ? failure.message : 'unknown';
        reportLoginProblem('google', `server:${code}`, { phone: lastPhone });
        openSms(code.includes('GOOGLE_LOGIN_DISABLED') ? 'Google లాగిన్ ప్రస్తుతం ఆఫ్‌లో ఉంది.' : 'Google లాగిన్ కాలేదు.');
      }
    } finally { setBusy(false); }
  };

  const status = <>
    {notice && <p role="status" className="rounded-md border border-gold p-2 text-base leading-relaxed">{notice}</p>}
    {error && <p role="alert" className="rounded-md border border-destructive p-2 text-base leading-relaxed">{error}</p>}
    {error === IN_APP_NOTICE && <OpenInBrowserHelp />}
  </>;

  if (smsOpen) return <div className="flex flex-col gap-4">
    {status}
    <FirebaseSmsLogin initialPhone={lastPhone} onDone={() => { safeSession.removeItem(FALLBACK_PHONE_KEY); onDone('phone'); }} />
    <Button type="button" variant="ghost" className="min-h-11" onClick={() => { setSmsOpen(false); setNotice(''); setError(''); }}>ఇతర లాగిన్ పద్ధతులు · Other ways to log in</Button>
  </div>;

  // Google first: one tap, no phone number asked. The number and profile are asked later (a reminder after 24 hours).
  return <div className="flex flex-col gap-4">
    {login.enable_google_login && <Button type="button" translate="no" onClick={() => void google()} disabled={busy}
      className="h-auto min-h-14 w-full whitespace-normal border-2 border-foreground bg-foreground text-lg font-bold text-background hover:bg-foreground">
      {busy ? 'Google కి వెళ్తోంది…' : 'Continue with Google · గూగుల్‌తో లాగిన్ అవ్వండి'}
    </Button>}
    {status}
    {login.enable_whatsapp_otp_login && login.enable_google_login && <OrDivider />}
    {login.enable_whatsapp_otp_login && <WhatsAppOtp onDone={() => { safeSession.removeItem(FALLBACK_PHONE_KEY); onDone('whatsapp'); }} onDeliveryFailed={phone => void autoGoogle(phone)} />}
    {login.enable_otp_login && <Button type="button" variant="ghost" className="min-h-11" onClick={() => setSmsOpen(true)}>SMS కోడ్‌తో లాగిన్ · Login with SMS code</Button>}
  </div>;
}

function OrDivider() {
  return <p className="flex items-center gap-3 text-sm font-bold text-muted-foreground" aria-hidden="true">
    <span className="h-px flex-1 bg-border" />లేదా · or<span className="h-px flex-1 bg-border" />
  </p>;
}

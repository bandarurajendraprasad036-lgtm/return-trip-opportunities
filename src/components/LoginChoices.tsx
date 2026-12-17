import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { PhoneOtp } from '@/components/PhoneOtp';
import { WhatsAppOtp } from '@/components/WhatsAppOtp';
import { GOOGLE_NEW_TAB_NOTICE, IN_APP_NOTICE, OpenInBrowserHelp, inAppBrowser, startGoogleOAuth } from '@/components/GoogleSignInButton';
import { supabase } from '@/integrations/supabase/client';
import { firebaseErrorCode, GOOGLE_POPUP_CANCELLED, googlePopupIdToken, warmGooglePopup } from '@/lib/firebase-google';
import type { OtpPurpose } from '@/lib/firebase-phone';
import { useHoldLoginFlow } from '@/lib/login-flow';
import { googleLogin, reportGoogleFailure } from '@/lib/phone-auth.functions';
import { useLoginConfig } from '@/lib/use-public-settings';

export type LoginMethod = 'google' | 'phone' | 'whatsapp';

/**
 * Login modal body: "Continue with Google" on top, mobile number + SMS code below. Google logs in straight away;
 * a missing mobile number is asked by the app-wide popup (with "Later"). The SMS path continues once the code is accepted.
 */
export function LoginChoices({ purpose, onDone }: { purpose: OtpPurpose; onDone: (method: LoginMethod) => void }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const login = useLoginConfig();
  useHoldLoginFlow(busy);
  useEffect(() => { void warmGooglePopup().catch(() => {}); }, []);

  const google = async () => {
    if (busy) return;
    setError(''); setNotice('');
    // Google blocks sign-in inside WhatsApp/Instagram browsers; offer Chrome/Safari instead of a dead popup.
    if (inAppBrowser()) { setError(IN_APP_NOTICE); return; }
    setBusy(true);
    const report = (stage: 'popup' | 'server', code: string) =>
      void reportGoogleFailure({ data: { stage, code: code.replace(/[^A-Za-z0-9/_-]/g, '_').slice(0, 60) || 'unknown', host: window.location.hostname.slice(0, 80) } }).catch(() => {});
    try {
      let idToken: string;
      try { idToken = await googlePopupIdToken(); }
      catch (failure) {
        const code = firebaseErrorCode(failure) || 'unknown';
        if (GOOGLE_POPUP_CANCELLED.has(code)) return;
        // Unlisted reasons (e.g. a domain Firebase does not allow, like the v0 preview) are reported for the admin.
        if (code !== 'auth/unauthorized-domain') report('popup', code);
        // Any popup problem: use the page-based Google sign-in instead. It returns through /auth/callback, and the
        // app-wide mobile gate then asks for the number.
        const result = await startGoogleOAuth();
        if (result === 'new-tab') setNotice(GOOGLE_NEW_TAB_NOTICE);
        else if (result !== 'redirecting') setError(result.error);
        return;
      }
      try {
        const { tokenHash } = await googleLogin({ data: { idToken } });
        const { error: sessionError } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
        if (sessionError) throw sessionError;
        await qc.invalidateQueries();
        // Logged in either way; without a number the app-wide popup asks for it, with a "Later" choice.
        toast.success('లాగిన్ అయ్యారు');
        onDone('google');
      } catch (failure) {
        const code = failure instanceof Error ? failure.message : 'unknown';
        report('server', code);
        setError(code.includes('GOOGLE_LOGIN_DISABLED')
          ? 'Google లాగిన్ ప్రస్తుతం ఆఫ్‌లో ఉంది. కింద మొబైల్ నంబర్‌తో లాగిన్ అవ్వండి.'
          : `Google లాగిన్ కాలేదు. మళ్ళీ ప్రయత్నించండి లేదా కింద మొబైల్ నంబర్‌తో లాగిన్ అవ్వండి. (${code.slice(0, 40)})`);
      }
    } finally { setBusy(false); }
  };

  return <div className="flex flex-col gap-4">
    {login.enable_whatsapp_otp_login && <WhatsAppOtp onDone={() => onDone('whatsapp')} />}
    {login.enable_whatsapp_otp_login && (login.enable_google_login || login.enable_otp_login) && <OrDivider />}
    {login.enable_google_login && <>
    <Button type="button" translate="no" onClick={() => void google()} disabled={busy}
      className="h-auto min-h-14 w-full whitespace-normal border-2 border-foreground bg-foreground text-lg font-bold text-background hover:bg-foreground">
      {busy ? 'Google కి వెళ్తోంది…' : 'Continue with Google · గూగుల్‌తో లాగిన్ అవ్వండి'}
    </Button>
    {notice && <p role="status" className="text-base leading-relaxed">{notice}</p>}
    {error && <p role="alert" className="rounded-md border border-destructive p-2 text-base leading-relaxed">{error}</p>}
    {error === IN_APP_NOTICE && <OpenInBrowserHelp />}
    </>}
    {login.enable_google_login && login.enable_otp_login && <OrDivider />}
    {login.enable_otp_login && <PhoneOtp mode="login" purpose={purpose} title="మొబైల్ నంబర్ + SMS కోడ్‌తో లాగిన్" onDone={() => onDone('phone')} />}
  </div>;
}

function OrDivider() {
  return <p className="flex items-center gap-3 text-sm font-bold text-muted-foreground" aria-hidden="true">
    <span className="h-px flex-1 bg-border" />లేదా · or<span className="h-px flex-1 bg-border" />
  </p>;
}

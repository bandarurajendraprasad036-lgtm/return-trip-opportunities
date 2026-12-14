import { useEffect, useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PhoneOtp } from '@/components/PhoneOtp';
import { WhatsAppOtp } from '@/components/WhatsAppOtp';
import { GOOGLE_NEW_TAB_NOTICE, startGoogleOAuth } from '@/components/GoogleSignInButton';
import { supabase } from '@/integrations/supabase/client';
import { firebaseErrorCode, GOOGLE_POPUP_CANCELLED, googlePopupIdToken, warmGooglePopup } from '@/lib/firebase-google';
import type { OtpPurpose } from '@/lib/firebase-phone';
import { useHoldLoginFlow } from '@/lib/login-flow';
import { googleLogin, reportGoogleFailure } from '@/lib/phone-auth.functions';
import { rememberMobile } from '@/lib/phone';
import { useLoginConfig } from '@/lib/use-public-settings';

export type LoginMethod = 'google' | 'phone' | 'whatsapp';

/**
 * Login modal body: "Continue with Google" on top, mobile number + SMS code below. A Google account without a
 * mobile number must save one here before continuing (the admin calls it to verify); the SMS path continues on
 * its own once the code is accepted.
 */
export function LoginChoices({ purpose, onDone }: { purpose: OtpPurpose; onDone: (method: LoginMethod) => void }) {
  const qc = useQueryClient();
  const [step, setStep] = useState<'choose' | 'mobile'>('choose');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const login = useLoginConfig();
  useHoldLoginFlow(busy || step === 'mobile');
  useEffect(() => { void warmGooglePopup().catch(() => {}); }, []);

  const google = async () => {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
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
        const { tokenHash, hasMobile } = await googleLogin({ data: { idToken } });
        const { error: sessionError } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
        if (sessionError) throw sessionError;
        await qc.invalidateQueries();
        if (hasMobile) { toast.success('లాగిన్ అయ్యారు'); onDone('google'); }
        else setStep('mobile');
      } catch (failure) {
        const code = failure instanceof Error ? failure.message : 'unknown';
        report('server', code);
        setError(code.includes('GOOGLE_LOGIN_DISABLED')
          ? 'Google లాగిన్ ప్రస్తుతం ఆఫ్‌లో ఉంది. కింద మొబైల్ నంబర్‌తో లాగిన్ అవ్వండి.'
          : `Google లాగిన్ కాలేదు. మళ్ళీ ప్రయత్నించండి లేదా కింద మొబైల్ నంబర్‌తో లాగిన్ అవ్వండి. (${code.slice(0, 40)})`);
      }
    } finally { setBusy(false); }
  };

  if (step === 'mobile') return <GoogleMobileStep onSaved={() => onDone('google')} />;

  return <div className="flex flex-col gap-4">
    {login.enable_google_login && <>
    <Button type="button" translate="no" onClick={() => void google()} disabled={busy}
      className="h-auto min-h-14 w-full whitespace-normal border-2 border-foreground bg-foreground text-lg font-bold text-background hover:bg-foreground">
      {busy ? 'Google కి వెళ్తోంది…' : 'Continue with Google · గూగుల్‌తో లాగిన్ అవ్వండి'}
    </Button>
    {notice && <p role="status" className="text-base leading-relaxed">{notice}</p>}
    {error && <p role="alert" className="rounded-md border border-destructive p-2 text-base leading-relaxed">{error}</p>}
    </>}
    {login.enable_google_login && (login.enable_otp_login || login.enable_whatsapp_otp_login) && <OrDivider />}
    {login.enable_otp_login && <PhoneOtp mode="login" purpose={purpose} title="మొబైల్ నంబర్ + SMS కోడ్‌తో లాగిన్" onDone={() => onDone('phone')} />}
    {login.enable_otp_login && login.enable_whatsapp_otp_login && <OrDivider />}
    {login.enable_whatsapp_otp_login && <WhatsAppOtp onDone={() => onDone('whatsapp')} />}
  </div>;
}

function OrDivider() {
  return <p className="flex items-center gap-3 text-sm font-bold text-muted-foreground" aria-hidden="true">
    <span className="h-px flex-1 bg-border" />లేదా · or<span className="h-px flex-1 bg-border" />
  </p>;
}

/** Required after Google sign-in when the profile has no mobile number; saved for the admin's phone check, no SMS. */
function GoogleMobileStep({ onSaved }: { onSaved: () => void }) {
  const qc = useQueryClient();
  const id = `gm${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!/^[6-9]\d{9}$/.test(phone)) { setError('సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి'); return; }
    setBusy(true); setError('');
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error('NO_USER');
      const free = await supabase.rpc('check_my_new_mobile', { _phone: phone });
      if (free.error || !free.data) {
        setError(free.error?.message.includes('MOBILE_ALREADY_REGISTERED') ? 'ఈ నంబర్ ఇంకో ఖాతాలో ఉంది. వేరే నంబర్ ఇవ్వండి' : 'నంబర్ సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి');
        return;
      }
      const saved = await supabase.from('profiles').update({ phone }).eq('id', data.user.id).select('phone').single();
      if (saved.error || saved.data.phone !== phone) throw saved.error ?? new Error('PHONE_NOT_SAVED');
      rememberMobile(phone);
      await qc.invalidateQueries();
      toast.success('మొబైల్ నంబర్ సేవ్ అయింది · లాగిన్ అయ్యారు');
      onSaved();
    } catch { setError('నంబర్ సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); }
    finally { setBusy(false); }
  };

  return <form onSubmit={save} className="flex flex-col gap-3 rounded-lg border-2 border-primary p-3">
    <Label translate="no" htmlFor={`${id}-phone`} className="text-lg font-bold leading-relaxed text-pretty">మీ మొబైల్ నంబర్ నమోదు చేయండి (అడ్మిన్ వెరిఫికేషన్ కోసం తప్పనిసరి)</Label>
    <div className="flex items-center gap-2">
      <span className="flex h-12 items-center rounded-md border px-3 text-lg" aria-hidden="true">+91</span>
      <Input id={`${id}-phone`} type="tel" inputMode="numeric" autoComplete="tel-national" autoFocus required maxLength={10} value={phone} disabled={busy}
        onChange={event => { setPhone(event.target.value.replace(/\D/g, '').slice(0, 10)); setError(''); }} placeholder="9XXXXXXXXX" className="h-12 text-lg" />
    </div>
    <Button type="submit" translate="no" disabled={busy} className="min-h-12 text-base">{busy ? 'వేచి ఉండండి…' : 'సేవ్ చేసి కొనసాగండి · Save & Continue'}</Button>
    {error && <p role="alert" className="text-base">{error}</p>}
  </form>;
}

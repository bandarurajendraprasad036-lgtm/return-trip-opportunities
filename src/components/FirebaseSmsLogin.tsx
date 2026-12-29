import { useEffect, useId, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { firebaseErrorCode } from '@/lib/firebase-google';
import { firebaseAuth } from '@/lib/firebase-phone';
import { isFakeMobile, reportLoginProblem } from '@/lib/login-issues';
import { rememberMobile } from '@/lib/phone';
import { phoneLogin } from '@/lib/phone-auth.functions';
import { typedMobile } from '@/lib/horoscope-offer';

const SMS_MESSAGES: Record<string, string> = {
  'auth/invalid-phone-number': 'సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి',
  'auth/too-many-requests': 'చాలా సార్లు ప్రయత్నించారు. కొద్దిసేపటి తర్వాత మళ్ళీ ప్రయత్నించండి',
  'auth/quota-exceeded': 'ఈరోజు SMS కోడ్‌ల పరిమితి ముగిసింది. నిర్వాహకుడికి తెలియజేశాం',
  'auth/invalid-verification-code': 'కోడ్ తప్పు. మళ్ళీ చూసి ఇవ్వండి',
  'auth/code-expired': 'కోడ్ గడువు ముగిసింది. కొత్త కోడ్ అడగండి',
  OTP_LOGIN_DISABLED: 'SMS లాగిన్ ప్రస్తుతం ఆఫ్‌లో ఉంది. నిర్వాహకుడికి తెలియజేశాం',
};

/**
 * Last login fallback: Firebase sends a 6-digit SMS code; the verified Firebase token is exchanged on the server
 * (phoneLogin) for the member's normal Supabase session — same account as WhatsApp login for that number.
 */
export function FirebaseSmsLogin({ initialPhone = '', onDone }: { initialPhone?: string; onDone: (phone: string) => void }) {
  const qc = useQueryClient();
  const id = `sms${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [phone, setPhone] = useState(initialPhone.replace(/\D/g, '').slice(-10));
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirmation = useRef<ConfirmationResult | null>(null);
  const verifier = useRef<RecaptchaVerifier | null>(null);
  const [sent, setSent] = useState(false);
  useEffect(() => () => { verifier.current?.clear(); verifier.current = null; }, []);

  const fail = (failure: unknown, stage: 'send' | 'verify') => {
    const reason = firebaseErrorCode(failure) || (failure instanceof Error ? failure.message : 'unknown');
    setError(SMS_MESSAGES[reason] ?? `SMS లాగిన్ కాలేదు. మళ్ళీ ప్రయత్నించండి (${reason.slice(0, 40)})`);
    // A wrong code is the member's typo, not a system problem.
    if (reason !== 'auth/invalid-verification-code') reportLoginProblem('firebase_sms', `${stage}:${reason}`, { phone });
  };

  const send = async () => {
    if (!/^[6-9]\d{9}$/.test(phone)) { setError('సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి'); return; }
    if (isFakeMobile(phone)) { setError('ఈ నంబర్ నిజమైన మొబైల్ నంబర్‌లా లేదు. మీ సొంత నంబర్ ఇవ్వండి'); return; }
    setBusy(true); setError('');
    try {
      const [auth, { RecaptchaVerifier: Verifier, signInWithPhoneNumber }] = await Promise.all([firebaseAuth(), import('firebase/auth')]);
      verifier.current ??= new Verifier(auth, `${id}-captcha`, { size: 'invisible' });
      confirmation.current = await signInWithPhoneNumber(auth, `+91${phone}`, verifier.current);
      setSent(true);
      toast.success(`+91 ${phone} కు SMS కోడ్ పంపాం`);
    } catch (failure) {
      verifier.current?.clear(); verifier.current = null;
      fail(failure, 'send');
    } finally { setBusy(false); }
  };

  const confirm = async (typed = code) => {
    if (busy || !confirmation.current) return;
    if (!/^\d{6}$/.test(typed)) { setError('6 అంకెల కోడ్ ఇవ్వండి'); return; }
    setBusy(true); setError('');
    try {
      const credential = await confirmation.current.confirm(typed);
      const idToken = await credential.user.getIdToken();
      const { tokenHash } = await phoneLogin({ data: { idToken } });
      const { error: sessionError } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
      if (sessionError) throw sessionError;
      void (await firebaseAuth()).signOut().catch(() => {});
      rememberMobile(phone);
      await qc.invalidateQueries();
      toast.success('లాగిన్ అయ్యారు');
      onDone(phone);
    } catch (failure) { setCode(''); fail(failure, 'verify'); }
    finally { setBusy(false); }
  };

  return <form className="flex flex-col gap-3 rounded-lg border-2 border-gold p-3" onSubmit={event => { event.preventDefault(); void (sent ? confirm() : send()); }}>
    <p className="font-bold text-gold">SMS కోడ్‌తో లాగిన్ · Login with SMS code</p>
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-phone`}>మొబైల్ నంబర్ · Mobile number</Label>
      <div className="flex items-center gap-2">
        <span className="text-base" aria-hidden="true">+91</span>
        <Input id={`${id}-phone`} type="tel" inputMode="tel" autoComplete="tel-national" value={phone} maxLength={18} disabled={busy || sent}
          onChange={event => { setPhone(typedMobile(event.target.value)); setError(''); }} className="h-12 text-lg" placeholder="9XXXXXXXXX" />
      </div>
    </div>
    {sent && <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-code`}>SMS కోడ్ · 6-digit code</Label>
      <Input id={`${id}-code`} inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={6} disabled={busy} autoFocus
        onChange={event => {
          const typed = event.target.value.replace(/\D/g, '').slice(0, 6);
          setCode(typed); setError('');
          if (typed.length === 6 && typed !== code) void confirm(typed);
        }} className="h-12 text-lg tracking-widest" />
    </div>}
    <Button type="submit" disabled={busy} className="h-12 text-base">
      {busy ? 'వేచి ఉండండి…' : sent ? 'కోడ్ సరిచూడండి · Verify' : 'SMS కోడ్ పంపండి · Send SMS code'}
    </Button>
    {sent && <Button type="button" variant="ghost" disabled={busy} onClick={() => { setSent(false); setCode(''); setError(''); confirmation.current = null; }}>నంబర్ మార్చండి</Button>}
    <div id={`${id}-captcha`} />
    {error && <p role="alert" className="rounded-md border border-destructive p-2 text-sm leading-relaxed">{error}</p>}
  </form>;
}

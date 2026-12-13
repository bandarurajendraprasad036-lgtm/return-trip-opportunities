import { useEffect, useId, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ConfirmationResult } from 'firebase/auth';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { confirmPhoneCode, phoneErrorCode, phoneErrorMessage, sendPhoneCode, type OtpPurpose } from '@/lib/firebase-phone';
import { phoneLogin, verifyMyPhone } from '@/lib/phone-auth.functions';
import { rememberMobile } from '@/lib/phone';

/**
 * One flow for mobile login, registration and vote verification: number → SMS code → done.
 * `mode="login"` creates the session; `mode="verify"` confirms the signed-in member's own number.
 */
export function PhoneOtp({ mode, purpose, initialPhone = '', onDone, title }: {
  mode: 'login' | 'verify'; purpose: OtpPurpose; initialPhone?: string; onDone?: ((phone: string) => void) | undefined; title?: string;
}) {
  const qc = useQueryClient();
  const id = `otp${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [phone, setPhone] = useState(initialPhone.replace(/\D/g, '').slice(-10));
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const confirmation = useRef<ConfirmationResult | null>(null);
  const [sent, setSent] = useState(false);
  const submitRef = useRef<HTMLButtonElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const fail = (failure: unknown) => { setError(phoneErrorMessage(failure)); setErrorCode(phoneErrorCode(failure)); };
  const clearError = () => { setError(''); setErrorCode(''); };

  // The phone keyboard covers the lower half of the screen: keep the button (and any message) just above it.
  const revealSubmit = () => window.setTimeout(() => (alertRef.current ?? submitRef.current)?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }), 300);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const sync = () => {
      document.documentElement.style.setProperty('--keyboard-safe-height', `${Math.round(viewport.height)}px`);
      if (formHasFocus()) revealSubmit();
    };
    const formHasFocus = () => !!document.activeElement && !!submitRef.current?.form?.contains(document.activeElement);
    sync();
    viewport.addEventListener('resize', sync);
    return () => viewport.removeEventListener('resize', sync);
  }, []);
  useEffect(() => { if (error) alertRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }); }, [error]);

  const send = async () => {
    if (!/^[6-9]\d{9}$/.test(phone)) { fail('VALID_MOBILE_REQUIRED'); return; }
    setBusy(true); clearError();
    try {
      confirmation.current = await sendPhoneCode(phone, purpose, `${id}-recaptcha`);
      setSent(true);
      toast.success(`+91 ${phone} కు 6 అంకెల కోడ్ పంపాం`);
    } catch (failure) { fail(failure); }
    finally { setBusy(false); }
  };

  const confirm = async (typed = code) => {
    if (busy) return;
    if (!confirmation.current || !/^\d{6}$/.test(typed)) { setError('6 అంకెల కోడ్ ఇవ్వండి'); setErrorCode(''); return; }
    setBusy(true); clearError();
    try {
      const idToken = await confirmPhoneCode(confirmation.current, typed);
      if (mode === 'login') {
        const { tokenHash } = await phoneLogin({ data: { idToken } });
        const { error: sessionError } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
        if (sessionError) throw sessionError;
      } else {
        await verifyMyPhone({ data: { idToken } });
      }
      // The server already saved the verified number on the profile.
      rememberMobile(phone);
      await qc.invalidateQueries();
      toast.success(mode === 'login' ? 'లాగిన్ అయ్యారు' : 'మీ మొబైల్ నంబర్ ధృవీకరించాం');
      onDone?.(phone);
    } catch (failure) { fail(failure); }
    finally { setBusy(false); }
  };

  return <form className="flex flex-col gap-3 rounded-lg border p-3" onSubmit={event => { event.preventDefault(); void (sent ? confirm() : send()); }}>
    {title && <p className="font-bold text-gold">{title}</p>}
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-phone`}>మొబైల్ నంబర్ · Mobile number</Label>
      <div className="flex items-center gap-2">
        <span className="text-base" aria-hidden="true">+91</span>
        <Input id={`${id}-phone`} type="tel" inputMode="numeric" autoComplete="tel-national" value={phone} maxLength={10} disabled={busy || sent} onFocus={revealSubmit}
          onChange={event => { setPhone(event.target.value.replace(/\D/g, '').slice(0, 10)); clearError(); }} className="h-12 text-lg" placeholder="9XXXXXXXXX" />
      </div>
    </div>
    {sent && <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-code`}>SMS కోడ్ · 6-digit code</Label>
      <Input id={`${id}-code`} inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={6} disabled={busy} autoFocus onFocus={revealSubmit}
        onChange={event => {
          const typed = event.target.value.replace(/\D/g, '').slice(0, 6);
          setCode(typed); clearError();
          // The sixth digit (typed or auto-filled from the SMS) verifies straight away; no extra tap.
          if (typed.length === 6 && typed !== code) void confirm(typed);
        }} className="h-12 text-lg tracking-widest" />
    </div>}
    <Button ref={submitRef} type="submit" disabled={busy} className="h-12 scroll-mb-8 text-base">
      {busy ? 'వేచి ఉండండి…' : sent ? 'కోడ్ సరిచూడండి · Verify' : 'కోడ్ పంపండి · Send code'}
    </Button>
    {sent && <Button type="button" variant="ghost" disabled={busy} onClick={() => { setSent(false); setCode(''); confirmation.current = null; }}>నంబర్ మార్చండి</Button>}
    {error && <div ref={alertRef} role="alert" className="flex scroll-mb-8 flex-col gap-1 rounded-md border border-destructive p-2 text-sm leading-relaxed">
      <p>{error}</p>
      {errorCode && <p>కారణం · Reason: <code translate="no" className="font-mono font-bold break-all">{errorCode}</code></p>}
    </div>}
    <div id={`${id}-recaptcha`} aria-hidden="true" />
    <p className="text-xs leading-relaxed">
      This site is protected by reCAPTCHA and the Google{' '}
      <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer" className="underline">Privacy Policy</a> and{' '}
      <a href="https://policies.google.com/terms" target="_blank" rel="noreferrer" className="underline">Terms of Service</a> apply.
    </p>
  </form>;
}

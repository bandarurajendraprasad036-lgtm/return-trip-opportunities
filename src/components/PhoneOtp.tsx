import { useId, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ConfirmationResult } from 'firebase/auth';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { confirmPhoneCode, phoneErrorMessage, sendPhoneCode, type OtpPurpose } from '@/lib/firebase-phone';
import { phoneLogin, verifyMyPhone } from '@/lib/phone-auth.functions';

/**
 * One flow for mobile login, registration and vote verification: number → SMS code → done.
 * `mode="login"` creates the session; `mode="verify"` confirms the signed-in member's own number.
 */
export function PhoneOtp({ mode, purpose, initialPhone = '', onDone, title }: {
  mode: 'login' | 'verify'; purpose: OtpPurpose; initialPhone?: string; onDone?: ((phone: string) => void) | undefined; title?: string;
}) {
  const qc = useQueryClient();
  const id = useId().replace(/:/g, '');
  const [phone, setPhone] = useState(initialPhone.replace(/\D/g, '').slice(-10));
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirmation = useRef<ConfirmationResult | null>(null);
  const [sent, setSent] = useState(false);

  const send = async () => {
    if (!/^[6-9]\d{9}$/.test(phone)) { setError(phoneErrorMessage('VALID_MOBILE_REQUIRED')); return; }
    setBusy(true); setError('');
    try {
      confirmation.current = await sendPhoneCode(phone, purpose, `${id}-send`);
      setSent(true);
      toast.success(`+91 ${phone} కు 6 అంకెల కోడ్ పంపాం`);
    } catch (failure) { setError(phoneErrorMessage(failure)); }
    finally { setBusy(false); }
  };

  const confirm = async () => {
    if (!confirmation.current || !/^\d{6}$/.test(code)) { setError('6 అంకెల కోడ్ ఇవ్వండి'); return; }
    setBusy(true); setError('');
    try {
      const idToken = await confirmPhoneCode(confirmation.current, code);
      if (mode === 'login') {
        const { tokenHash } = await phoneLogin({ data: { idToken } });
        const { error: sessionError } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
        if (sessionError) throw sessionError;
      } else {
        await verifyMyPhone({ data: { idToken } });
      }
      await qc.invalidateQueries();
      toast.success(mode === 'login' ? 'లాగిన్ అయ్యారు' : 'మీ మొబైల్ నంబర్ ధృవీకరించాం');
      onDone?.(phone);
    } catch (failure) { setError(phoneErrorMessage(failure)); }
    finally { setBusy(false); }
  };

  return <form className="flex flex-col gap-3 rounded-lg border p-3" onSubmit={event => { event.preventDefault(); void (sent ? confirm() : send()); }}>
    {title && <p className="font-bold text-gold">{title}</p>}
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-phone`}>మొబైల్ నంబర్ · Mobile number</Label>
      <div className="flex items-center gap-2">
        <span className="text-base" aria-hidden="true">+91</span>
        <Input id={`${id}-phone`} type="tel" inputMode="numeric" autoComplete="tel-national" value={phone} maxLength={10} disabled={busy || sent}
          onChange={event => { setPhone(event.target.value.replace(/\D/g, '').slice(0, 10)); setError(''); }} className="h-12 text-lg" placeholder="9XXXXXXXXX" />
      </div>
    </div>
    {sent && <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-code`}>SMS కోడ్ · 6-digit code</Label>
      <Input id={`${id}-code`} inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={6} disabled={busy} autoFocus
        onChange={event => { setCode(event.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }} className="h-12 text-lg tracking-widest" />
    </div>}
    <Button id={`${id}-send`} type="submit" disabled={busy} className="h-12 text-base">
      {busy ? 'వేచి ఉండండి…' : sent ? 'కోడ్ సరిచూడండి · Verify' : 'కోడ్ పంపండి · Send code'}
    </Button>
    {sent && <Button type="button" variant="ghost" disabled={busy} onClick={() => { setSent(false); setCode(''); confirmation.current = null; }}>నంబర్ మార్చండి</Button>}
    {error && <p role="alert" className="text-sm leading-relaxed">{error}</p>}
  </form>;
}

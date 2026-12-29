import { useEffect, useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { rememberMobile } from '@/lib/phone';
import { savedSetupPhone } from '@/lib/setup-link';
import { isWhatsAppDeliveryFailure, sendWhatsAppLoginCode, sendWhatsAppVerifyCode, verifyWhatsAppLoginCode, verifyWhatsAppVerifyCode, WhatsAppOtpError, whatsAppOtpMessage } from '@/lib/whatsapp-login';
import { isFakeMobile, reportLoginProblem } from '@/lib/login-issues';
import { typedMobile } from '@/lib/horoscope-offer';

/**
 * Mobile number → 6-digit code sent on WhatsApp (Authkey OTP template, 917995799088) → signed in.
 * `mode="verify"`: a signed-in member confirms their own mobile with the same code instead.
 */
export function WhatsAppOtp({ onDone, onDeliveryFailed, mode = 'login', initialPhone = '', title }: {
  onDone?: ((phone: string) => void) | undefined; mode?: 'login' | 'verify'; initialPhone?: string; title?: string;
  /** The code could not be delivered (verified with Authkey): the caller moves on to the next login method. */
  onDeliveryFailed?: ((phone: string, code: string) => void) | undefined;
}) {
  const qc = useQueryClient();
  const id = `wa${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [phone, setPhone] = useState(() => initialPhone.replace(/\D/g, '').slice(-10));
  // A signed-in member's saved number is never typed again: it is shown and the code goes straight to it.
  const knownPhone = mode === 'verify' && /^[6-9]\d{9}$/.test(initialPhone.replace(/\D/g, '').slice(-10));
  // Opened from a WhatsApp setup link: the number is filled in (after hydration); the code still proves it.
  useEffect(() => { if (mode === 'login') setPhone(current => current || savedSetupPhone()); }, [mode]);
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const send = async () => {
    if (!/^[6-9]\d{9}$/.test(phone)) { setError('సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి'); return; }
    if (isFakeMobile(phone)) { setError(whatsAppOtpMessage(new WhatsAppOtpError('FAKE_MOBILE', null))); return; }
    setBusy(true); setError('');
    try {
      // Resolves only after the server confirmed Authkey accepted the message; only then say "sent".
      await (mode === 'verify' ? sendWhatsAppVerifyCode(phone) : sendWhatsAppLoginCode(phone));
      setSent(true);
      toast.success(`+91 ${phone} WhatsApp కు 6 అంకెల కోడ్ పంపాం`);
    } catch (failure) {
      setSent(false);
      setError(whatsAppOtpMessage(failure));
      if (isWhatsAppDeliveryFailure(failure)) {
        const code = failure instanceof WhatsAppOtpError ? failure.code : 'unknown';
        // Server-side failures already rang the bell; a timeout or lost connection is only seen here.
        if (code === 'WHATSAPP_TIMEOUT' || code === 'NETWORK_ERROR') reportLoginProblem('whatsapp_otp', code, { phone });
        onDeliveryFailed?.(phone, code);
      }
    }
    finally { setBusy(false); }
  };

  const confirm = async (typed = code) => {
    if (busy) return;
    if (!/^\d{6}$/.test(typed)) { setError('6 అంకెల కోడ్ ఇవ్వండి'); return; }
    setBusy(true); setError('');
    try {
      if (mode === 'verify') {
        await verifyWhatsAppVerifyCode(phone, typed);
      } else {
        const tokenHash = await verifyWhatsAppLoginCode(phone, typed);
        const { error: sessionError } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
        if (sessionError) throw sessionError;
      }
      rememberMobile(phone);
      await qc.invalidateQueries();
      toast.success(mode === 'verify' ? `+91 ${phone} ధృవీకరించబడింది` : 'లాగిన్ అయ్యారు');
      onDone?.(phone);
    } catch (failure) { setError(whatsAppOtpMessage(failure)); setCode(''); }
    finally { setBusy(false); }
  };

  return <form className="flex flex-col gap-3 rounded-lg border p-3" onSubmit={event => { event.preventDefault(); void (sent ? confirm() : send()); }}>
    <p className="font-bold text-gold">{title ?? (mode === 'verify' ? 'WhatsApp కోడ్‌తో మీ నంబర్ ధృవీకరించండి · Verify on WhatsApp' : 'WhatsApp కోడ్‌తో లాగిన్ · WhatsApp OTP')}</p>
    {knownPhone
      ? <p className="text-base">మీ నంబర్: <span translate="no" className="font-bold">+91 {phone}</span></p>
      : <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-phone`}>WhatsApp నంబర్ · WhatsApp number</Label>
        <div className="flex items-center gap-2">
          <span className="text-base" aria-hidden="true">+91</span>
          <Input id={`${id}-phone`} type="tel" inputMode="tel" autoComplete="tel-national" value={phone} maxLength={18} disabled={busy || sent}
            onChange={event => { setPhone(typedMobile(event.target.value)); setError(''); }} className="h-12 text-lg" placeholder="9XXXXXXXXX" />
        </div>
      </div>}
    {sent && <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-code`}>WhatsApp కోడ్ · 6-digit code</Label>
      <Input id={`${id}-code`} inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={6} disabled={busy} autoFocus
        onChange={event => {
          const typed = event.target.value.replace(/\D/g, '').slice(0, 6);
          setCode(typed); setError('');
          if (typed.length === 6 && typed !== code) void confirm(typed);
        }} className="h-12 text-lg tracking-widest" />
    </div>}
    <Button type="submit" disabled={busy} className="h-12 text-base">
      {busy ? 'వేచి ఉండండి…' : sent ? 'కోడ్ సరిచూడండి · Verify' : 'WhatsApp కోడ్ పంపండి · Send code'}
    </Button>
    {sent && <div className="flex flex-wrap gap-2">
      <Button type="button" variant="ghost" disabled={busy} onClick={() => void send()}>కోడ్ మళ్ళీ పంపండి</Button>
      {!knownPhone && <Button type="button" variant="ghost" disabled={busy} onClick={() => { setSent(false); setCode(''); setError(''); }}>నంబర్ మార్చండి</Button>}
    </div>}
    {error && <p role="alert" className="rounded-md border border-destructive p-2 text-sm leading-relaxed">{error}</p>}
  </form>;
}

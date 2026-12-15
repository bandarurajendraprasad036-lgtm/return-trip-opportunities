import { useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { whatsappLogin } from '@/lib/phone-auth.functions';
import { rememberMobile } from '@/lib/phone';

const SEND_MESSAGES: Record<string, string> = {
  WAIT: 'కోడ్ ఇప్పుడే పంపాం. 1 నిమిషం తర్వాత మళ్ళీ అడగండి',
  LIMIT: 'చాలాసార్లు అడిగారు. ఒక గంట తర్వాత ప్రయత్నించండి లేదా SMS కోడ్ వాడండి',
  DISABLED: 'WhatsApp లాగిన్ ప్రస్తుతం ఆఫ్‌లో ఉంది. కింద వేరే పద్ధతి వాడండి',
  NOT_CONFIGURED: 'WhatsApp లాగిన్ ఇంకా సెట్ కాలేదు. కింద SMS కోడ్ వాడండి',
  SEND_FAILED: 'WhatsApp కోడ్ వెళ్లలేదు. మళ్ళీ ప్రయత్నించండి లేదా SMS కోడ్ వాడండి',
  INVALID_MOBILE: 'సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి',
};

function verifyMessage(code: string) {
  if (code.includes('CODE_WRONG')) return 'కోడ్ తప్పు. మళ్ళీ చూసి టైప్ చేయండి';
  if (code.includes('CODE_TOO_MANY')) return 'చాలాసార్లు తప్పు కోడ్. కొత్త కోడ్ అడగండి';
  if (code.includes('CODE_EXPIRED')) return 'కోడ్ గడువు ముగిసింది. కొత్త కోడ్ అడగండి';
  if (code.includes('MOBILE_ON_OTHER_ACCOUNT') || code.includes('MOBILE_ALREADY_REGISTERED')) return 'ఈ నంబర్ ఇంకో ఖాతాలో ఉంది. Google తో లాగిన్ అవ్వండి';
  if (code.includes('WHATSAPP_LOGIN_DISABLED')) return SEND_MESSAGES['DISABLED']!;
  return 'లాగిన్ కాలేదు. మళ్ళీ ప్రయత్నించండి';
}

/** Mobile number, then the 6-digit code that arrives in the person's own WhatsApp chat. */
export function WhatsAppOtp({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const id = `wa${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const sendCode = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (busy) return;
    if (!/^[6-9]\d{9}$/.test(phone)) { setError(SEND_MESSAGES['INVALID_MOBILE']!); return; }
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/send-whatsapp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone }) });
      const { result } = await response.json().catch(() => ({ result: 'SEND_FAILED' })) as { result: string };
      if (result === 'SENT') { setSentTo(phone); setCode(''); toast.success('WhatsApp లో కోడ్ పంపాం'); return; }
      setError(SEND_MESSAGES[result] ?? SEND_MESSAGES['SEND_FAILED']!);
    } catch { setError(SEND_MESSAGES['SEND_FAILED']!); }
    finally { setBusy(false); }
  };

  const verify = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!/^\d{6}$/.test(code)) { setError('6 అంకెల కోడ్ టైప్ చేయండి'); return; }
    setBusy(true); setError('');
    try {
      const { tokenHash } = await whatsappLogin({ data: { phone: sentTo, code } });
      const { error: sessionError } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
      if (sessionError) throw sessionError;
      rememberMobile(sentTo);
      await qc.invalidateQueries();
      toast.success('లాగిన్ అయ్యారు');
      onDone();
    } catch (failure) { setError(verifyMessage(failure instanceof Error ? failure.message : '')); }
    finally { setBusy(false); }
  };

  return <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-lg border-2 border-primary p-3">
    <h2 id={`${id}-title`} translate="no" className="flex items-center gap-2 text-lg font-bold">
      <MessageCircle className="size-6 shrink-0 text-primary" aria-hidden="true" />WhatsApp కోడ్‌తో లాగిన్ · WhatsApp OTP
    </h2>
    {!sentTo ? <form onSubmit={sendCode} className="flex flex-col gap-3">
      <Label htmlFor={`${id}-phone`} className="text-base">మీ WhatsApp మొబైల్ నంబర్</Label>
      <div className="flex items-center gap-2">
        <span className="flex h-12 items-center rounded-md border px-3 text-lg" aria-hidden="true">+91</span>
        <Input id={`${id}-phone`} type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={phone} disabled={busy}
          onChange={event => { setPhone(event.target.value.replace(/\D/g, '').slice(0, 10)); setError(''); }} placeholder="9XXXXXXXXX" className="h-12 text-lg" />
      </div>
      <Button type="submit" disabled={busy} className="min-h-12 text-base">{busy ? 'పంపుతున్నాం…' : 'WhatsApp లో కోడ్ పంపండి'}</Button>
    </form> : <form onSubmit={verify} className="flex flex-col gap-3">
      <Label htmlFor={`${id}-code`} className="text-base leading-relaxed">+91 {sentTo} WhatsApp చాట్‌లో వచ్చిన 6 అంకెల కోడ్</Label>
      <Input id={`${id}-code`} inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} value={code} disabled={busy}
        onChange={event => { setCode(event.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }} placeholder="123456" className="h-12 text-center text-2xl tracking-widest" />
      <Button type="submit" disabled={busy} className="min-h-12 text-base">{busy ? 'చూస్తున్నాం…' : 'లాగిన్ అవ్వండి · Verify'}</Button>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={() => void sendCode()}>మళ్ళీ కోడ్ పంపండి</Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={() => { setSentTo(''); setCode(''); setError(''); }}>నంబర్ మార్చండి</Button>
      </div>
    </form>}
    {error && <p role="alert" className="rounded-md border border-destructive p-2 text-base leading-relaxed">{error}</p>}
  </section>;
}

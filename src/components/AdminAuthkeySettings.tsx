import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Copy, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useMe } from '@/lib/session';
import { authkeySettings, type AuthkeySettings } from '@/lib/whatsapp-notify';

const QUERY = ['admin-authkey-settings'];
const WID = /^\d{1,12}$/;

const ERRORS: Record<string, string> = {
  INVALID_API_KEY: 'API Key సరిగ్గా లేదు (ఖాళీలు లేకుండా పూర్తిగా పేస్ట్ చేయండి).',
  INVALID_WID: 'WID లో అంకెలు మాత్రమే ఉండాలి.',
  ADMIN_ONLY: 'అడ్మిన్ మాత్రమే మార్చగలరు.',
};

/**
 * Official WhatsApp (Authkey.io, 917995799088): API key, OTP template and the Service / Vehicle notice templates,
 * plus the incoming webhook URL to paste into Authkey. All values are kept server-side; the key never comes back.
 */
export function AdminAuthkeySettings() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const saved = useQuery({ queryKey: QUERY, enabled: !!me?.isAdmin, queryFn: () => authkeySettings(), staleTime: 60_000 });
  const [apiKey, setApiKey] = useState('');
  const [draft, setDraft] = useState<Pick<AuthkeySettings, 'otpWid' | 'serviceWid' | 'vehicleWid'> | null>(null);
  const [busy, setBusy] = useState(false);
  if (!me?.isAdmin) return null;

  const current = saved.data;
  const form = draft ?? (current ? { otpWid: current.otpWid, serviceWid: current.serviceWid, vehicleWid: current.vehicleWid } : null);
  const invalid = !!form && (!WID.test(form.serviceWid) || !WID.test(form.vehicleWid) || (form.otpWid !== '' && !WID.test(form.otpWid)));

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form || busy || invalid) return;
    setBusy(true);
    try {
      const next = await authkeySettings({ ...form, ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}) });
      qc.setQueryData(QUERY, next);
      setApiKey('');
      setDraft(null);
      toast.success('Authkey సెట్టింగ్స్ సేవ్ అయ్యాయి');
    } catch (error) {
      toast.error(ERRORS[error instanceof Error ? error.message : ''] ?? 'సేవ్ కాలేదు, మళ్ళీ ప్రయత్నించండి');
    } finally { setBusy(false); }
  };

  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); toast.success('కాపీ అయింది'); }
    catch { toast.error('కాపీ కాలేదు, చేతితో సెలెక్ట్ చేసి కాపీ చేయండి'); }
  };

  return <section className="flex flex-col gap-4 rounded-xl border bg-card p-4" aria-labelledby={`${id}-title`}>
    <div className="flex flex-col gap-1">
      <h3 id={`${id}-title`} className="text-xl font-bold">అధికారిక WhatsApp API (Authkey.io) · 917995799088</h3>
      <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
        OTP, నోటిఫికేషన్లు, 24/7 AI జాతకం & మెనూ రిప్లైలు ఈ నంబర్ నుండి వెళ్తాయి. యాప్ తానే పంపే మెసేజ్‌లు టెంప్లేట్ {'{{1}}'} లో ఒకే లైన్‌గా వెళ్తాయి.
      </p>
    </div>
    {saved.isPending && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="size-4 animate-spin" aria-hidden="true" />లోడ్ అవుతోంది…</p>}
    {saved.isError && <p role="alert" className="text-sm text-destructive">సెట్టింగ్స్ రాలేదు. పేజీ రీఫ్రెష్ చేయండి.</p>}
    {form && current && <form className="flex flex-col gap-4" onSubmit={save}>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-key`}>Authkey API Key</Label>
        <Input id={`${id}-key`} type="password" autoComplete="off" spellCheck={false} value={apiKey} onChange={event => setApiKey(event.target.value)} maxLength={200} className="h-11"
          placeholder={current.hasApiKey ? `సేవ్ అయింది ${current.apiKeyHint} · మార్చాలంటే మాత్రమే కొత్తది పెట్టండి` : 'Authkey → My Account → Profile లోని authkey'} disabled={current.apiKeyFromEnv} />
        <p className="text-xs text-muted-foreground">
          {current.apiKeyFromEnv ? `Vercel లో AUTHKEY_API_KEY (${current.apiKeyHint}) వాడుతున్నాం; అదే ముందు వస్తుంది.` : current.hasApiKey ? `సేవ్ అయిన key: ${current.apiKeyHint}` : 'ఇంకా key సేవ్ కాలేదు: OTP, మెసేజ్‌లు వెళ్ళవు.'}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {([
          ['otpWid', 'OTP WID', 'ఉదా: 12345 (OTP టెంప్లేట్)'],
          ['serviceWid', 'Service WID', '60026'],
          ['vehicleWid', 'Vehicle WID', '60025'],
        ] as const).map(([field, label, placeholder]) => <div key={field} className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-${field}`}>{label}</Label>
          <Input id={`${id}-${field}`} inputMode="numeric" value={form[field]} placeholder={placeholder} maxLength={12} className="h-11"
            aria-invalid={form[field] !== '' && !WID.test(form[field])} onChange={event => setDraft({ ...form, [field]: event.target.value.replace(/\D/g, '') })} />
        </div>)}
      </div>
      {!form.otpWid && <p className="text-sm text-destructive">OTP WID పెట్టే వరకు WhatsApp OTP లాగిన్ పనిచేయదు (Google లాగిన్ పనిచేస్తుంది).</p>}
      <Button type="submit" className="min-h-11" disabled={busy || invalid}>{busy ? 'సేవ్ అవుతోంది…' : 'Authkey సెట్టింగ్స్ సేవ్ చేయండి'}</Button>
    </form>}
    {current && <div className="flex flex-col gap-2 rounded-lg border p-3">
      <p className="text-sm font-semibold">Authkey → WhatsApp → Incoming Webhook URL లో ఇది పెట్టండి:</p>
      <code className="break-all rounded-md bg-muted p-2 text-xs">{current.webhookUrl}</code>
      <Button type="button" variant="outline" className="min-h-11 self-start" onClick={() => copy(current.webhookUrl)}><Copy aria-hidden="true" />URL కాపీ చేయండి</Button>
      <p className="text-xs leading-relaxed text-muted-foreground">ఈ URL లో ఉన్న token రహస్యం: ఎవరికీ షేర్ చేయకండి. ఇది లేకుండా వచ్చే మెసేజ్‌లను యాప్ తిరస్కరిస్తుంది.</p>
    </div>}
  </section>;
}

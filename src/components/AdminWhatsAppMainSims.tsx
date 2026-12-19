import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { DEFAULT_SECOND_SIM_PHONE, MAIN_SIM_PHONE, SECOND_SIM_KEY, SECOND_SIM_WEBHOOK_URL, maskKey, parseJson } from '@/lib/whatsapp-settings';

const QUERY = ['admin-whatsapp-second-sim'];
type SecondSim = { phone: string; apiKey: string; webhookSecret: string };
const EMPTY: SecondSim = { phone: '', apiKey: '', webhookSecret: '' };

/**
 * Main SIM (7032436036, key in Vercel) and the New SIM: both answer "Hi" with the 1-8 menu and 1-8 with that
 * option's video, each reply from the SIM the person wrote to. Saved keys show only their last 4 characters.
 */
export function AdminWhatsAppMainSims() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const [phone, setPhone] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const saved = useQuery({
    queryKey: QUERY,
    enabled: !!me?.isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', SECOND_SIM_KEY).maybeSingle();
      if (error) throw error;
      const value = parseJson<Partial<SecondSim>>(data?.value, {});
      return { phone: String(value.phone ?? ''), apiKey: String(value.apiKey ?? ''), webhookSecret: String(value.webhookSecret ?? '') };
    },
  });
  const current = saved.data ?? EMPTY;
  const shownPhone = phone ?? (current.phone || DEFAULT_SECOND_SIM_PHONE);

  const store = async (next: SecondSim, done: string) => {
    setBusy(true);
    const { error } = await supabase.from('app_settings').upsert({ key: SECOND_SIM_KEY, value: JSON.stringify(next), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return; }
    qc.setQueryData(QUERY, next);
    setPhone(null); setApiKey(''); setSecret('');
    toast.success(done);
  };

  const save = () => {
    const digits = shownPhone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(digits)) { toast.error('SIM నంబర్ 10 అంకెలు ఉండాలి'); return; }
    if (apiKey.trim() && apiKey.trim().length < 10) { toast.error('API key సరిగ్గా లేదు (చాలా చిన్నది)'); return; }
    if (!apiKey.trim() && !current.apiKey) { toast.error('కొత్త SIM API key పెట్టండి'); return; }
    void store({ phone: digits, apiKey: apiKey.trim() || current.apiKey, webhookSecret: secret.trim() || current.webhookSecret }, `కొత్త SIM (${digits}) సేవ్ అయింది`);
  };

  const copyUrl = async () => {
    try { await navigator.clipboard.writeText(SECOND_SIM_WEBHOOK_URL); toast.success('Webhook లింక్ కాపీ అయింది'); }
    catch { toast.error('కాపీ కాలేదు. లింక్‌ను చేత్తో సెలెక్ట్ చేసి కాపీ చేయండి'); }
  };

  return <section className="flex flex-col gap-3 rounded-xl border bg-card p-4" aria-labelledby={`${id}-title`}>
    <h3 id={`${id}-title`} className="text-xl font-bold">వాట్సాప్ SIM లు · Main SIM & New SIM</h3>
    <p className="text-sm leading-relaxed text-muted-foreground">
      ఈ రెండు నంబర్లకు ఎవరైనా &quot;Hi&quot; పంపితే 1-8 మెనూ వెళ్తుంది. 1 నుండి 8 లో ఏ నంబర్ టైప్ చేస్తే ఆ YouTube వీడియో లింక్, gayatrione.com లింక్ వెళ్తాయి. యూజర్ ఏ SIM కి మెసేజ్ చేశాడో అదే SIM నుండి రిప్లై వెళ్తుంది. NO / STOP అంటే మళ్ళీ మెసేజ్‌లు వెళ్ళవు.
    </p>

    <div className="flex flex-col gap-1 rounded-lg border p-3">
      <p className="font-semibold">SIM 1 · మెయిన్ SIM</p>
      <p className="text-sm" translate="no">+91 {MAIN_SIM_PHONE}</p>
      <p className="text-sm text-muted-foreground">దీని API key Vercel సెట్టింగ్స్‌లో (WASENDER_API_KEY) ఉంది. ఇక్కడ మార్చనవసరం లేదు.</p>
    </div>

    {saved.isPending && <p role="status">చూస్తున్నాం…</p>}
    {saved.isError && <p role="alert">సెట్టింగ్ రాలేదు</p>}
    {saved.data && <form className="flex flex-col gap-3 rounded-lg border p-3" onSubmit={event => { event.preventDefault(); save(); }}>
      <p className="font-semibold">కొత్త SIM · New SIM {current.apiKey ? '· సేవ్ అయింది' : '· ఇంకా సెట్ కాలేదు'}</p>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-phone`}>కొత్త SIM నంబర్ · New SIM Number</Label>
        <Input id={`${id}-phone`} type="tel" inputMode="numeric" autoComplete="off" maxLength={14} value={shownPhone}
          onChange={event => setPhone(event.target.value)} className="h-11" />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-key`}>కొత్త SIM API Key {current.apiKey ? `· ${maskKey(current.apiKey)}` : ''}</Label>
        <Input id={`${id}-key`} type="password" autoComplete="off" spellCheck={false} value={apiKey}
          placeholder={current.apiKey ? 'మార్చాలంటే మాత్రమే కొత్త key పెట్టండి' : 'WaSender API key'} onChange={event => setApiKey(event.target.value)} className="h-11" />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-secret`}>Webhook Secret {current.webhookSecret ? `· ${maskKey(current.webhookSecret)}` : '(ఐచ్ఛికం)'}</Label>
        <Input id={`${id}-secret`} type="password" autoComplete="off" spellCheck={false} value={secret}
          placeholder="WaSender లో ఈ SIM కి ఇచ్చిన Webhook Secret" onChange={event => setSecret(event.target.value)} className="h-11" />
        <p className="text-sm text-muted-foreground">ఖాళీగా ఉంచితే మెయిన్ SIM Webhook Secret నే వాడతాం.</p>
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold">WaSender లో ఈ SIM &quot;Webhook URL&quot; లో ఇది పెట్టండి:</p>
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 break-all rounded bg-muted px-2 py-2 text-sm" translate="no">{SECOND_SIM_WEBHOOK_URL}</code>
          <Button type="button" variant="outline" className="h-11 shrink-0" onClick={() => void copyUrl()}><Copy aria-hidden="true" />కాపీ</Button>
        </div>
        <p className="text-sm text-muted-foreground">అక్కడ &quot;messages.received&quot; / &quot;messages.upsert&quot; ఈవెంట్‌లు ఆన్ చేయండి.</p>
      </div>
      <Button type="submit" className="h-12" disabled={busy}>{busy ? 'సేవ్ చేస్తున్నాం…' : 'కొత్త SIM సేవ్ చేయి'}</Button>
    </form>}
  </section>;
}

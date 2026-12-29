import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { HOROSCOPE_OFFER_KEY, PRICE_PRESETS, QUESTIONS_PER_PACK, useHoroscopeOffer, type HoroscopeOffer } from '@/lib/horoscope-offer';
import { openHoroscopeScreenshot } from '@/lib/horoscope.functions';
import { listHoroscopeMemberships, openMembershipScreenshot } from '@/lib/horoscope-membership.functions';
import { paymentDestination } from '@/lib/payment-destination';

const STATUS: Record<string, string> = { waiting_hi: 'WhatsApp మెసేజ్ కోసం ఎదురుచూపు', sending: 'తయారవుతోంది', sent: 'రిపోర్ట్ ఇచ్చాం', failed: 'విఫలం (మళ్ళీ మెసేజ్‌తో)' };
const REMEDIES: Record<string, string> = { offered: 'ఆఫర్ చేశాం', sending: 'తయారవుతోంది', sent: 'చెల్లించారు · ఇచ్చాం', failed: 'విఫలం' };
const ACCESS: Record<string, string> = { free: 'ఉచితం', free_code: 'పాస్‌వర్డ్ ₹0', repeat: 'WhatsApp లో మళ్ళీ' };

/** Admin: Payment Mode, the three horoscope prices with their QR, and the latest requests. */
export function AdminHoroscopeSettings() {
  const { data } = useHoroscopeOffer();
  const qc = useQueryClient();
  const [form, setForm] = useState<HoroscopeOffer | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setForm(data); }, [data]);

  const save = async (next: HoroscopeOffer) => {
    setBusy(true);
    const result = await supabase.from('app_settings').upsert({ key: HOROSCOPE_OFFER_KEY, value: JSON.stringify(next), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    setBusy(false);
    if (result.error) { toast.error('సేవ్ కాలేదు · Not saved'); return; }
    setForm(next);
    await qc.invalidateQueries({ queryKey: ['horoscope-offer'] });
    toast.success('జాతకం ధరలు సేవ్ అయ్యాయి · Saved');
  };

  if (!form) return null;
  const prices: { key: 'yearly' | 'report' | 'remedies' | 'questions'; label: string; hint: string }[] = [
    { key: 'yearly', label: 'వార్షిక సభ్యత్వం ధర (365 రోజులు)', hint: 'ఒకసారి చెల్లిస్తే 365 రోజులు: దోషాలు & పరిహారాలు, ప్రశ్నలు, నిత్య తిథి-వారం-నక్షత్రం, పెళ్లి పొంతన (36 గుణాలు) అన్నీ ఉచితం. ₹0 పెడితే సభ్యత్వం ఉచితం.' },
    { key: 'report', label: 'సాధారణ 2027 జాతకం ధర', hint: form.paymentMode ? 'Payment Mode ON: ఈ ధర అడుగుతుంది (jaivaasavi పాస్‌వర్డ్‌తో ఉచితం)' : 'Payment Mode OFF: అందరికీ ఉచితం' },
    { key: 'remedies', label: 'గ్రహ దోషాలు & నివారణ పరిహారాల ధర', hint: 'ఎప్పుడూ ఉచితం కాదు (పాస్‌వర్డ్ ఉన్నా సరే)' },
    { key: 'questions', label: `ప్రత్యేక ప్రశ్నల ధర (${QUESTIONS_PER_PACK} ప్రశ్నలకు)`, hint: 'ఒక్కరి జాతకానికి; వేరే వారికి మళ్ళీ కొత్తగా' },
  ];
  return <section className="flex flex-col gap-4 rounded-xl border bg-card p-4">
    <h3 className="text-xl font-bold">AI జాతకం · ధరలు & Payment Mode</h3>
    <form className="flex flex-col gap-4" onSubmit={event => { event.preventDefault(); void save(form); }}>
      <label className="flex min-h-12 items-center justify-between gap-3 rounded-lg border p-3">
        <span className="flex flex-col">
          <span className="font-bold">Payment Mode: {form.paymentMode ? 'ON' : 'OFF'}</span>
          <span className="text-pretty text-xs text-muted-foreground">ON చేస్తే సాధారణ జాతకానికి కూడా ధర అడుగుతుంది. దోషాలు & ప్రశ్నలు ఎప్పుడూ పేమెంట్‌తోనే.</span>
        </span>
        <Switch checked={form.paymentMode} onCheckedChange={checked => setForm({ ...form, paymentMode: checked })} aria-label="Payment Mode" />
      </label>
      {prices.map(item => <PriceField key={item.key} id={`h-${item.key}`} label={item.label} hint={item.hint} value={form[item.key]}
        onChange={value => setForm({ ...form, [item.key]: value })} />)}
      <Button type="submit" className="min-h-11" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : null}ధరలు సేవ్ · Save prices</Button>
    </form>
    <YearlyMembers />
    <HoroscopeRequests />
  </section>;
}

function YearlyMembers() {
  const { data: rows = [], isPending } = useQuery({ queryKey: ['admin-horoscope-members'], queryFn: () => listHoroscopeMemberships(), refetchInterval: 60_000 });
  const open = async (id: string) => {
    try { const { url } = await openMembershipScreenshot({ data: { id } }); window.open(url, '_blank', 'noopener'); }
    catch { toast.error('స్క్రీన్‌షాట్ తెరవలేకపోయాం'); }
  };
  const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
  return <div className="flex flex-col gap-2 border-t pt-3">
    <h4 className="font-bold">వార్షిక సభ్యులు · Yearly members</h4>
    {isPending ? <p className="text-sm text-muted-foreground">వస్తోంది…</p>
      : !rows.length ? <p className="text-sm text-muted-foreground">ఇంకా ఎవరూ లేరు.</p>
      : <ul className="flex flex-col divide-y">{rows.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <span className="min-w-0"><b>{row.phone}</b> · ₹{row.price} · {day(row.startsAt)} నుండి {day(row.expiresAt)} వరకు
            {Date.parse(row.expiresAt) < Date.now() && <> · గడువు ముగిసింది</>}</span>
          {row.hasScreenshot && <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => void open(row.id)}>స్క్రీన్‌షాట్ ₹</Button>}
        </li>)}</ul>}
  </div>;
}

/** One price with quick picks and a preview of the UPI QR the member will scan for exactly that amount. */
function PriceField({ id, label, hint, value, onChange }: { id: string; label: string; hint: string; value: number; onChange: (value: number) => void }) {
  const [qr, setQr] = useState('');
  useEffect(() => {
    let active = true;
    if (value > 0) QRCode.toDataURL(paymentDestination(value), { width: 200, margin: 2 }).then(url => { if (active) setQr(url); }, () => {});
    else setQr('');
    return () => { active = false; };
  }, [value]);
  return <div className="flex flex-col gap-2 rounded-lg border p-3">
    <Label htmlFor={id} className="font-bold">{label} ₹</Label>
    <div className="flex flex-wrap gap-2" role="group" aria-label={`${label} త్వరిత ఎంపికలు`}>
      {PRICE_PRESETS.map(preset => <Button key={preset} type="button" size="sm" variant={value === preset ? 'default' : 'outline'} className="min-h-11 min-w-14"
        aria-pressed={value === preset} onClick={() => onChange(preset)}>₹{preset}</Button>)}
    </div>
    <div className="flex items-center gap-3">
      <Input id={id} type="number" inputMode="numeric" min={0} max={10000} value={value} className="min-h-11 max-w-32"
        onChange={event => onChange(Math.max(0, Math.min(10000, Math.trunc(Number(event.target.value)) || 0)))} />
      {qr && <img src={qr} alt={`₹${value} UPI QR`} className="size-20 rounded-md border bg-scanner-paper object-contain p-1" />}
    </div>
    <p className="text-pretty text-xs text-muted-foreground">{hint}</p>
  </div>;
}

function HoroscopeRequests() {
  const { data: rows = [], isPending } = useQuery({
    queryKey: ['admin-horoscope-requests'],
    refetchInterval: 30_000,
    queryFn: async () => {
      const r = await supabase.from('horoscope_requests')
        .select('id,created_at,full_name,phone,access,price,status,screenshot_path,question,remedies_status,remedies_price,remedies_screenshot_path,question_packs,question_credits,question_screenshot_path,followups')
        .order('created_at', { ascending: false }).limit(20);
      if (r.error) throw r.error;
      return r.data;
    },
  });
  const open = async (id: string, kind: 'report' | 'remedies' | 'questions') => {
    try { const { url } = await openHoroscopeScreenshot({ data: { id, kind } }); window.open(url, '_blank', 'noopener'); }
    catch { toast.error('స్క్రీన్‌షాట్ తెరవలేకపోయాం'); }
  };
  return <div className="flex flex-col gap-2 border-t pt-3">
    <h4 className="font-bold">ఇటీవలి జాతకం అభ్యర్థనలు · Recent requests</h4>
    {isPending ? <p className="text-sm text-muted-foreground">వస్తోంది…</p>
      : !rows.length ? <p className="text-sm text-muted-foreground">ఇంకా ఎవరూ లేరు.</p>
      : <ul className="flex flex-col divide-y">{rows.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <span className="min-w-0"><b>{row.full_name}</b> · {row.phone} · {ACCESS[row.access] ?? `₹${row.price}`} · {STATUS[row.status] ?? row.status}
            {row.remedies_status !== 'none' && <> · దోషాలు: {REMEDIES[row.remedies_status] ?? row.remedies_status}{row.remedies_price != null ? ` ₹${row.remedies_price}` : ''}</>}
            {row.question_packs > 0 && <> · ప్రశ్నల ప్యాక్‌లు {row.question_packs} (మిగిలినవి {row.question_credits})</>}
            {row.followups > 0 && <> · {row.followups} ప్రశ్నలు అడిగారు</>}
            {row.question && <span className="block text-pretty text-xs">ప్రశ్న: {row.question}</span>}
            <span className="block text-xs text-muted-foreground">{new Date(row.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</span></span>
          <span className="flex flex-wrap gap-1">
            {row.screenshot_path && <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => void open(row.id, 'report')}>జాతకం ₹</Button>}
            {row.remedies_screenshot_path && <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => void open(row.id, 'remedies')}>దోషాలు ₹</Button>}
            {row.question_screenshot_path && <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => void open(row.id, 'questions')}>ప్రశ్నలు ₹</Button>}
          </span>
        </li>)}</ul>}
  </div>;
}

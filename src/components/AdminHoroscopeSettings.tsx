import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ImageUp, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { HOROSCOPE_OFFER_KEY, useHoroscopeOffer, type HoroscopeOffer } from '@/lib/horoscope-offer';
import { openHoroscopeScreenshot } from '@/lib/horoscope.functions';

const MAX_QR_BYTES = 1_000_000;
const STATUS: Record<string, string> = { waiting_hi: 'WhatsApp మెసేజ్ కోసం ఎదురుచూపు', sending: 'పంపుతోంది', sent: 'పంపాం', failed: 'విఫలం (మళ్ళీ మెసేజ్‌తో)' };
/** The ₹-remedies screenshot arrives in the WhatsApp chat itself, so it can be seen on that SIM's WhatsApp. */
const REMEDIES: Record<string, string> = { offered: 'ఆఫర్ చేశాం', sending: 'పంపుతోంది', sent: 'స్క్రీన్‌షాట్ వచ్చింది · పంపాం', failed: 'విఫలం' };

/** Admin: horoscope prices (₹50 default / ₹20 outside offer), the QR image, and the latest requests. */
export function AdminHoroscopeSettings() {
  const { data } = useHoroscopeOffer();
  const qc = useQueryClient();
  const [form, setForm] = useState<HoroscopeOffer | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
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

  const pickQr = (chosen: File | undefined) => {
    if (!chosen || !form) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(chosen.type) || chosen.size > MAX_QR_BYTES) { toast.error('1MB లోపు PNG/JPG QR ఇవ్వండి'); return; }
    const reader = new FileReader();
    reader.onload = () => { if (typeof reader.result === 'string') void save({ ...form, qr: reader.result }); };
    reader.readAsDataURL(chosen);
  };

  if (!form) return null;
  return <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
    <h3 className="text-xl font-bold">AI జాతకం · Horoscope prices & QR</h3>
    <form className="grid grid-cols-2 gap-3" onSubmit={event => { event.preventDefault(); void save(form); }}>
      <div className="flex flex-col gap-1.5"><Label htmlFor="h-local">మంచిర్యాల ధర ₹ (default)</Label>
        <Input id="h-local" type="number" inputMode="numeric" min={0} max={10000} value={form.local} onChange={e => setForm({ ...form, local: Math.max(0, Math.min(10000, Number(e.target.value) || 0)) })} className="min-h-11" /></div>
      <div className="flex flex-col gap-1.5"><Label htmlFor="h-outside">బయటి వాళ్ల ఆఫర్ ₹ (?offer=20)</Label>
        <Input id="h-outside" type="number" inputMode="numeric" min={0} max={10000} value={form.outside} onChange={e => setForm({ ...form, outside: Math.max(0, Math.min(10000, Number(e.target.value) || 0)) })} className="min-h-11" /></div>
      <div className="col-span-2 flex flex-col gap-1.5"><Label htmlFor="h-remedies">పూర్తి పంచాంగ పరిహారాల ధర ₹ (రిపోర్ట్ తర్వాత ఐచ్ఛికం)</Label>
        <Input id="h-remedies" type="number" inputMode="numeric" min={0} max={10000} value={form.remedies} onChange={e => setForm({ ...form, remedies: Math.max(0, Math.min(10000, Number(e.target.value) || 0)) })} className="min-h-11" /></div>
      <Button type="submit" className="col-span-2 min-h-11" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : null}ధరలు సేవ్ · Save prices</Button>
    </form>
    <div className="flex items-center gap-3">
      {form.qr ? <img src={form.qr} alt="జాతకం QR" className="size-24 rounded-md border bg-scanner-paper object-contain p-1" />
        : <p className="text-sm text-muted-foreground">QR లేకపోతే ధరతో UPI QR ఆటోమేటిక్‌గా వస్తుంది.</p>}
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={e => pickQr(e.target.files?.[0])} />
      <div className="flex flex-col gap-2">
        <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => file.current?.click()}><ImageUp aria-hidden="true" />QR అప్‌లోడ్</Button>
        {form.qr && <Button type="button" variant="ghost" className="min-h-11" disabled={busy} onClick={() => void save({ ...form, qr: '' })}>QR తీసేయండి</Button>}
      </div>
    </div>
    <HoroscopeRequests />
  </section>;
}

function HoroscopeRequests() {
  const { data: rows = [], isPending } = useQuery({
    queryKey: ['admin-horoscope-requests'],
    refetchInterval: 30_000,
    queryFn: async () => {
      const r = await supabase.from('horoscope_requests').select('id,created_at,full_name,phone,access,price,status,screenshot_path,question,remedies_status,remedies_price,followups').order('created_at', { ascending: false }).limit(20);
      if (r.error) throw r.error;
      return r.data;
    },
  });
  const open = async (id: string) => {
    try { const { url } = await openHoroscopeScreenshot({ data: { id } }); window.open(url, '_blank', 'noopener'); }
    catch { toast.error('స్క్రీన్‌షాట్ తెరవలేకపోయాం'); }
  };
  return <div className="flex flex-col gap-2 border-t pt-3">
    <h4 className="font-bold">ఇటీవలి జాతకం అభ్యర్థనలు · Recent requests</h4>
    {isPending ? <p className="text-sm text-muted-foreground">వస్తోంది…</p>
      : !rows.length ? <p className="text-sm text-muted-foreground">ఇంకా ఎవరూ లేరు.</p>
      : <ul className="flex flex-col divide-y">{rows.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <span className="min-w-0"><b>{row.full_name}</b> · {row.phone} · {row.access === 'free_code' ? 'పాస్‌వర్డ్ ₹0' : row.access === 'repeat' ? 'మళ్ళీ (ముందే అన్‌లాక్)' : `₹${row.price}`} · {STATUS[row.status] ?? row.status}
            {row.remedies_status !== 'none' && <> · పరిహారాలు: {REMEDIES[row.remedies_status] ?? row.remedies_status}{row.remedies_price != null ? ` ₹${row.remedies_price}` : ''}</>}
            {row.followups > 0 && <> · {row.followups} ప్రశ్నలు</>}
            {row.question && <span className="block text-pretty text-xs">ప్రశ్న: {row.question}</span>}
            <span className="block text-xs text-muted-foreground">{new Date(row.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</span></span>
          {row.screenshot_path && <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => void open(row.id)}>స్క్రీన్‌షాట్</Button>}
        </li>)}</ul>}
  </div>;
}

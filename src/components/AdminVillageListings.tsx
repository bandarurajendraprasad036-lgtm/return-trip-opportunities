import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { dedupeByMobile, duplicateSummary } from '@/lib/phone-dedupe';

type Row = { name: string; phone: string; category: string };
const blank = (): Row => ({ name: '', phone: '', category: '' });
type Listing = { id: string; town: string; kind: string; category: string; name: string; phone: string };

/** Quickly onboard the first 10 auto / goods drivers and service providers of a village. */
export function AdminVillageListings() {
  const qc = useQueryClient();
  const [town, setTown] = useState('');
  const [kind, setKind] = useState<'vehicle' | 'service'>('vehicle');
  const [rows, setRows] = useState<Row[]>(() => Array.from({ length: 5 }, blank));
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data: listings = [] } = useQuery({
    queryKey: ['admin-village-listings'],
    queryFn: async () => {
      const { data, error } = await supabase.from('village_listings').select('id,town,kind,category,name,phone').eq('active', true).order('created_at', { ascending: false }).limit(200);
      if (error) throw error;
      return data as Listing[];
    },
  });
  const filled = rows.filter(r => r.name.trim() || r.phone.trim());

  const save = async () => {
    if (town.trim().length < 2) { toast.error('ఊరి పేరు రాయండి'); return; }
    if (!consent) { toast.error('వారి అనుమతి తీసుకున్నట్లు టిక్ చేయండి'); return; }
    const bad = filled.find(r => r.name.trim().length < 2 || !/^[6-9]\d{9}$/.test(r.phone) || r.category.trim().length < 2);
    if (!filled.length || bad) { toast.error('ప్రతి వరుసలో పేరు, సరైన 10 అంకెల నంబర్, వృత్తి/వాహనం నింపండి'); return; }
    setBusy(true);
    const { unique, duplicates } = dedupeByMobile(filled, r => r.phone, (r, phone) => ({ ...r, phone }));
    const payload = unique.map(r => ({ town: town.trim(), kind, category: r.category.trim(), name: r.name.trim(), phone: r.phone, consent: true }));
    const { data, error } = await supabase.rpc('admin_add_village_listings', { _rows: payload });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు'); return; }
    // Numbers already listed anywhere are skipped by the database too.
    toast.success(`${town}: ${duplicateSummary(data ?? 0, duplicates + (payload.length - (data ?? 0)))}`);
    setRows(Array.from({ length: 5 }, blank)); setConsent(false);
    await Promise.all([qc.invalidateQueries({ queryKey: ['admin-village-listings'] }), qc.invalidateQueries({ queryKey: ['village-top'] })]);
  };
  const remove = async (id: string) => {
    if (!window.confirm('ఈ వ్యక్తిని లిస్ట్ నుండి తీసేయాలా?')) return;
    const { error } = await supabase.rpc('admin_remove_village_listing', { _id: id });
    if (error) { toast.error('తీసేయలేకపోయాం'); return; }
    await qc.invalidateQueries({ queryKey: ['admin-village-listings'] });
  };
  const update = (index: number, patch: Partial<Row>) => setRows(list => list.map((r, i) => (i === index ? { ...r, ...patch } : r)));

  return <section aria-labelledby="admin-village" className="flex flex-col gap-3 rounded-xl border bg-card p-3">
    <h2 id="admin-village" className="text-lg font-bold text-gold">ఊరి డ్రైవర్లు / సర్వీస్ ప్రొవైడర్లను చేర్చండి · Village Bulk Add</h2>
    <div className="grid grid-cols-2 gap-2">
      <div className="flex flex-col gap-1"><Label htmlFor="village-town">ఊరు</Label><Input id="village-town" value={town} maxLength={80} onChange={e => setTown(e.target.value)} placeholder="Mancherial" /></div>
      <div className="flex flex-col gap-1"><Label htmlFor="village-kind">రకం</Label>
        <select id="village-kind" value={kind} onChange={e => setKind(e.target.value as 'vehicle' | 'service')} className="h-9 rounded-md border border-input bg-background px-2 text-foreground">
          <option value="vehicle">ఆటో / గూడ్స్ వాహనం</option><option value="service">సర్వీస్ ప్రొవైడర్</option>
        </select></div>
    </div>
    <div className="flex flex-col gap-2">
      {rows.map((row, index) => <fieldset key={index} className="grid grid-cols-3 gap-1.5">
        <legend className="sr-only">వరుస {index + 1}</legend>
        <Input aria-label={`పేరు ${index + 1}`} placeholder="పేరు" value={row.name} maxLength={60} onChange={e => update(index, { name: e.target.value })} />
        <Input aria-label={`మొబైల్ ${index + 1}`} placeholder="మొబైల్" inputMode="numeric" value={row.phone} maxLength={10} onChange={e => update(index, { phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} />
        <Input aria-label={`వృత్తి ${index + 1}`} placeholder={kind === 'vehicle' ? 'Auto / Tata Ace' : 'Plumber'} value={row.category} maxLength={40} onChange={e => update(index, { category: e.target.value })} />
      </fieldset>)}
      <Button type="button" size="sm" variant="outline" className="self-start" disabled={rows.length >= 20} onClick={() => setRows(list => [...list, blank()])}><Plus aria-hidden="true" />మరో వరుస</Button>
    </div>
    <label className="flex items-start gap-2 text-sm leading-relaxed">
      <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-1 size-4" />
      వీరి పేరు, నంబర్ ఊరి లిస్ట్‌లో చూపించడానికి వారి అనుమతి తీసుకున్నాను
    </label>
    <Button type="button" disabled={busy} onClick={() => void save()}>{busy ? 'సేవ్ చేస్తున్నాం…' : `${filled.length} మందిని సేవ్ చేయండి`}</Button>
    {listings.length > 0 && <ul className="flex flex-col gap-1.5 border-t pt-3">
      {listings.map(l => <li key={l.id} className="flex items-center justify-between gap-2 text-sm">
        <span className="min-w-0 break-words">{l.town} · {l.kind === 'vehicle' ? 'వాహనం' : 'సర్వీస్'} · {l.category} · {l.name} · {l.phone}</span>
        <Button type="button" size="icon" variant="ghost" aria-label={`${l.name} తీసేయండి`} onClick={() => void remove(l.id)}><Trash2 /></Button>
      </li>)}
    </ul>}
  </section>;
}

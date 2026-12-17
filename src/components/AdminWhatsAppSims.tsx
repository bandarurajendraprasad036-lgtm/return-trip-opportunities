import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { BULK_SIMS_KEY, MAX_BULK_SIMS, maskKey, parseJson } from '@/lib/whatsapp-settings';

const QUERY = ['admin-whatsapp-bulk-sims'];

/**
 * WaSender API keys of the 9 bulk SIMs. Bulk campaigns and 8 AM alerts rotate across these only; the Main
 * Promotion SIM (7032436036) keeps OTPs, welcome messages and auto-replies. Saved keys show only their last 4.
 */
export function AdminWhatsAppSims() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const [drafts, setDrafts] = useState<string[]>(() => Array(MAX_BULK_SIMS).fill(''));
  const [busy, setBusy] = useState(false);
  const saved = useQuery({
    queryKey: QUERY,
    enabled: !!me?.isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', BULK_SIMS_KEY).maybeSingle();
      if (error) throw error;
      const keys = parseJson<{ keys?: unknown }>(data?.value, {}).keys;
      return Array.from({ length: MAX_BULK_SIMS }, (_, i) => Array.isArray(keys) && typeof keys[i] === 'string' ? keys[i] as string : '');
    },
  });

  const store = async (keys: string[]) => {
    setBusy(true);
    const { error } = await supabase.from('app_settings').upsert({ key: BULK_SIMS_KEY, value: JSON.stringify({ keys }), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return false; }
    qc.setQueryData(QUERY, keys);
    return true;
  };

  const save = async () => {
    const current = saved.data ?? Array(MAX_BULK_SIMS).fill('');
    const next = current.map((key, i) => drafts[i]!.trim() || key);
    if (drafts.some(draft => draft.trim() && draft.trim().length < 10)) { toast.error('API key సరిగ్గా లేదు (చాలా చిన్నది)'); return; }
    if (await store(next)) { setDrafts(Array(MAX_BULK_SIMS).fill('')); toast.success(`${next.filter(Boolean).length} బల్క్ SIM లు సేవ్ అయ్యాయి`); }
  };

  const remove = async (index: number) => {
    const next = (saved.data ?? []).map((key, i) => i === index ? '' : key);
    if (await store(next)) toast.success(`SIM ${index + 2} తీసేశాం`);
  };

  const count = saved.data?.filter(Boolean).length ?? 0;
  return <section className="flex flex-col gap-3 rounded-xl border bg-card p-4" aria-labelledby={`${id}-title`}>
    <h3 id={`${id}-title`} className="text-xl font-bold">బల్క్ వాట్సాప్ SIM లు · SIM 2-10</h3>
    <p className="text-sm leading-relaxed text-muted-foreground">
      బల్క్ మెసేజ్‌లు, ఉదయం 8 గంటల పని అలర్ట్స్ ఈ SIM ల మధ్య సమానంగా తిరుగుతూ వెళ్తాయి. మెయిన్ SIM 1 (7032436036) నుండి కేవలం OTP, వెల్‌కమ్ & ఆటో-రిప్లైలు; అది బ్లాక్ అయినా, ఫెయిల్ అయినా ఆ మెసేజ్ తర్వాతి SIM నుండి ఆటోమేటిక్‌గా వెళ్తుంది.
      {count === 0 && ' ఇంకా బల్క్ SIM ఏదీ లేదు కాబట్టి ఇప్పుడు మెయిన్ SIM నుండే వెళ్తాయి.'}
    </p>
    {saved.isPending && <p role="status">చూస్తున్నాం…</p>}
    {saved.isError && <p role="alert">సెట్టింగ్ రాలేదు</p>}
    {saved.data && <form className="flex flex-col gap-2" onSubmit={event => { event.preventDefault(); void save(); }}>
      {saved.data.map((key, i) => <div key={i} className="flex flex-col gap-1">
        <Label htmlFor={`${id}-sim-${i}`}>SIM {i + 2} {key ? `· ${maskKey(key)}` : '· ఖాళీ'}</Label>
        <div className="flex gap-2">
          <Input id={`${id}-sim-${i}`} type="password" autoComplete="off" spellCheck={false} value={drafts[i]} placeholder={key ? 'కొత్త key తో మార్చాలంటే ఇక్కడ పెట్టండి' : 'WaSender API key'}
            onChange={event => setDrafts(current => current.map((value, j) => j === i ? event.target.value : value))} className="h-11 min-w-0 flex-1" />
          {key && <Button type="button" variant="outline" className="h-11 shrink-0" disabled={busy} onClick={() => void remove(i)}>తీసేయి</Button>}
        </div>
      </div>)}
      <Button type="submit" className="h-12" disabled={busy || drafts.every(draft => !draft.trim())}>{busy ? 'సేవ్ చేస్తున్నాం…' : 'SIM keys సేవ్ చేయి'}</Button>
    </form>}
  </section>;
}

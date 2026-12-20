import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { AdminPrizeEditor } from '@/components/AdminPrizeEditor';

type Category = { key: string; label: string; note: string | null; sort: number; active: boolean; prize_enabled: boolean; prize_text: string | null };
const EMPTY = { key: '', label: '', note: '', sort: 100 };

/** Award categories: a plain list with + Add Category, Edit and Delete. */
export function AdminAwardCategories() {
  const qc = useQueryClient();
  const { data: rows = [] } = useQuery({
    queryKey: ['admin-award-categories'],
    queryFn: async () => {
      const { data, error } = await supabase.from('award_categories').select('key,label,note,sort,active,prize_enabled,prize_text').order('sort');
      if (error) throw error;
      return data as Category[];
    },
  });
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => Promise.all(['admin-award-categories', 'award-categories', 'award-leaders'].map(key => qc.invalidateQueries({ queryKey: [key] })));

  const save = async () => {
    if (!form || form.label.trim().length < 2) { toast.error('పేరు రాయండి'); return; }
    setBusy(true);
    const { error } = await supabase.rpc('admin_save_award_category', { _key: form.key, _label: form.label, _note: form.note, _sort: form.sort });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు'); return; }
    toast.success('కేటగిరీ సేవ్ అయింది'); setForm(null); await refresh();
  };
  const remove = async (row: Category) => {
    if (!window.confirm(`"${row.label}" తొలగించాలా?`)) return;
    const { data, error } = await supabase.rpc('admin_delete_award_category', { _key: row.key });
    if (error) { toast.error(error.message.includes('CATEGORY_REQUIRED') ? 'Other Profession తప్పనిసరి, తొలగించలేము' : 'తొలగించలేకపోయాం'); return; }
    toast.success(data === 'hidden' ? 'ఈ కేటగిరీలో పోటీదారులు ఉన్నారు, అందుకే దాచాం (ఓట్లు భద్రం)' : 'తొలగించాం');
    await refresh();
  };

  const editor = form && <form className="flex flex-col gap-2 rounded-lg border p-3" onSubmit={event => { event.preventDefault(); void save(); }}>
    <Input aria-label="కేటగిరీ పేరు (English)" placeholder="Best Doctor" value={form.label} maxLength={60} onChange={e => setForm({ ...form, label: e.target.value })} />
    <Input aria-label="చిన్న వివరణ" placeholder="(ఐచ్ఛికం) ఉదా: Plumber / Electrician" value={form.note} maxLength={80} onChange={e => setForm({ ...form, note: e.target.value })} />
    <Input aria-label="క్రమ సంఖ్య" type="number" min={1} max={999} value={form.sort} onChange={e => setForm({ ...form, sort: Number(e.target.value) || 100 })} />
    <div className="flex gap-2"><Button type="submit" size="sm" disabled={busy}>సేవ్</Button><Button type="button" size="sm" variant="outline" onClick={() => setForm(null)}>రద్దు</Button></div>
  </form>;

  return <section aria-labelledby="admin-award-categories" className="flex flex-col gap-3 rounded-xl border bg-card p-3">
    <div className="flex items-center justify-between gap-2">
      <h2 id="admin-award-categories" className="text-lg font-bold text-gold">అవార్డు కేటగిరీల నిర్వహణ · Awards Categories</h2>
      <Button type="button" size="sm" onClick={() => setForm({ ...EMPTY, sort: rows.length + 1 })}><Plus aria-hidden="true" />Add Category</Button>
    </div>
    {form && !form.key && editor}
    <ul className="flex flex-col gap-2">
      {rows.map(row => <li key={row.key} className="rounded-lg border bg-background p-2">
        {form?.key === row.key ? editor : <div className="flex items-center justify-between gap-2">
          <p className={`min-w-0 text-sm ${row.active ? '' : 'line-through opacity-60'}`}><span className="font-bold">{row.sort}. {row.label}</span>{row.note ? ` · ${row.note}` : ''}{row.active ? '' : ' (దాచబడింది)'}</p>
          <div className="flex shrink-0 gap-1">
            <Button type="button" size="icon" variant="ghost" aria-label={`${row.label} Edit`} onClick={() => setForm({ key: row.key, label: row.label, note: row.note ?? '', sort: row.sort })}><Pencil /></Button>
            <Button type="button" size="icon" variant="ghost" aria-label={`${row.label} Delete`} onClick={() => void remove(row)}><Trash2 /></Button>
          </div>
        </div>}
        {form?.key !== row.key && <div className="mt-2">
          <AdminPrizeEditor key={`${row.key}-${row.prize_enabled}-${row.prize_text ?? ''}`} kind="category" id={row.key} name={row.label}
            enabled={row.prize_enabled} text={row.prize_text} onSaved={refresh} />
        </div>}
      </li>)}
    </ul>
  </section>;
}

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ListPlus, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ADMIN_LISTS_KEY, mergeList, type AdminListEdit, type AdminListName, type AdminLists } from '@/lib/admin-lists-schema';
import { ADMIN_LISTS_QUERY, useAdminLists } from '@/lib/admin-lists';
import { CAR_NAMES, GOODS_NAMES } from '@/lib/load-options';

const LISTS: { name: AdminListName; title: string; defaults: readonly string[] }[] = [
  { name: 'car_names', title: 'కార్ల పేర్లు · Car names', defaults: CAR_NAMES },
  { name: 'goods_names', title: 'సరుకు పేర్లు · Goods names', defaults: GOODS_NAMES },
];

export function AdminListsEditor() {
  const qc = useQueryClient();
  const { data: lists = {}, isPending } = useAdminLists();
  const [active, setActive] = useState<AdminListName>('car_names');
  const [draft, setDraft] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const current = LISTS.find(list => list.name === active) ?? LISTS[0]!;
  const items = mergeList(current.defaults, lists[active]);

  const save = async (edit: AdminListEdit) => {
    setBusy(true);
    const next: AdminLists = { ...lists, [active]: edit };
    const { error } = await supabase.from('app_settings').upsert({ key: ADMIN_LISTS_KEY, value: JSON.stringify(next), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు · Not saved'); return false; }
    qc.setQueryData(ADMIN_LISTS_QUERY, next);
    toast.success('సేవ్ అయింది · Saved');
    return true;
  };

  const edit = lists[active] ?? { added: [], removed: [] };
  const remove = (item: string) => save({ added: edit.added.filter(value => value !== item), removed: current.defaults.includes(item) ? [...new Set([...edit.removed, item])] : edit.removed });
  const add = async (value: string) => {
    const text = value.replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!text) return;
    const base = renaming ? { added: edit.added.filter(item => item !== renaming), removed: current.defaults.includes(renaming) ? [...new Set([...edit.removed, renaming])] : edit.removed } : edit;
    const ok = await save({ added: base.added.includes(text) ? base.added : [...base.added, text], removed: base.removed.filter(item => item !== text) });
    if (ok) { setDraft(''); setRenaming(null); }
  };

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-3" aria-labelledby="admin-lists-title">
      <h2 id="admin-lists-title" className="flex items-center gap-2 font-bold"><ListPlus className="size-4" aria-hidden="true" />జాబితాలు మార్చండి · Edit lists</h2>
      <div className="flex flex-wrap gap-2" role="tablist">
        {LISTS.map(list => (
          <Button key={list.name} type="button" role="tab" aria-selected={active === list.name} variant={active === list.name ? 'default' : 'outline'} size="sm" onClick={() => { setActive(list.name); setDraft(''); setRenaming(null); }}>
            {list.title}
          </Button>
        ))}
      </div>
      <form className="flex gap-2" onSubmit={event => { event.preventDefault(); void add(draft); }}>
        <label htmlFor="admin-list-item" className="sr-only">{renaming ? 'కొత్త పేరు' : 'కొత్తది జోడించండి'}</label>
        <Input id="admin-list-item" value={draft} maxLength={80} disabled={busy} placeholder={renaming ? `"${renaming}" కి కొత్త పేరు` : 'కొత్తది జోడించండి · Add new'} onChange={event => setDraft(event.target.value)} />
        <Button type="submit" disabled={busy || !draft.trim()}>{renaming ? 'మార్చు' : 'జోడించు'}</Button>
        {renaming && <Button type="button" variant="ghost" onClick={() => { setRenaming(null); setDraft(''); }}>రద్దు</Button>}
      </form>
      {isPending ? <p className="text-sm">వస్తోంది…</p> : (
        <ul className="flex max-h-72 flex-col overflow-y-auto rounded-md border" aria-label={current.title}>
          {items.map(item => (
            <li key={item} className="flex items-center gap-2 border-b px-2 py-1 last:border-b-0">
              <span className="min-w-0 flex-1 truncate text-sm" translate="no">{item}</span>
              <Button type="button" size="icon" variant="ghost" disabled={busy} aria-label={`${item} పేరు మార్చండి`} onClick={() => { setRenaming(item); setDraft(item); }}><Pencil aria-hidden="true" /></Button>
              <Button type="button" size="icon" variant="ghost" disabled={busy} aria-label={`${item} తీసేయండి`} onClick={() => void remove(item)}><Trash2 aria-hidden="true" /></Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

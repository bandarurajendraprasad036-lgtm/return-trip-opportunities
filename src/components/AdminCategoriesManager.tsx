import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Eye, EyeOff, FolderTree, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  APP_CATEGORIES_QUERY, CATEGORY_KIND_LABELS, categoryLabel, mainCategories, subCategories, useAppCategories,
  type AppCategory, type CategoryKind,
} from '@/lib/app-categories';

type Draft = { id?: string; parent_id: string | null; kind: CategoryKind; name_te: string; name_en: string; icon: string };
const KINDS = Object.keys(CATEGORY_KIND_LABELS) as CategoryKind[];

const errorText = (message: string) =>
  message.includes('BUILTIN_CATEGORY_CANNOT_BE_DELETED') ? 'ఈ ప్రధాన కేటగిరీ యాప్ పేజీకి అవసరం; తీసేయలేం, దాచవచ్చు (Hide).'
    : message.includes('name_te') || message.includes('check') ? 'తెలుగు పేరు 1 నుంచి 60 అక్షరాలు, ఐకాన్ 8 అక్షరాల లోపు ఇవ్వండి.'
      : 'సేవ్ కాలేదు · Not saved';

function CategoryForm({ draft, onChange, onSubmit, onCancel, busy }: {
  draft: Draft; onChange: (draft: Draft) => void; onSubmit: () => void; onCancel: () => void; busy: boolean;
}) {
  const key = draft.id ?? `new-${draft.parent_id ?? 'main'}`;
  return <form className="flex flex-col gap-2 rounded-lg border border-primary/50 p-3" onSubmit={event => { event.preventDefault(); onSubmit(); }}>
    <div className="grid grid-cols-[4rem_1fr] gap-2">
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${key}-icon`}>ఐకాన్</Label>
        <Input id={`${key}-icon`} value={draft.icon} maxLength={8} placeholder="🚗" onChange={event => onChange({ ...draft, icon: event.target.value })} />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${key}-te`}>తెలుగు పేరు</Label>
        <Input id={`${key}-te`} value={draft.name_te} maxLength={60} required onChange={event => onChange({ ...draft, name_te: event.target.value })} />
      </div>
    </div>
    <Label htmlFor={`${key}-en`}>English name</Label>
    <Input id={`${key}-en`} value={draft.name_en} maxLength={60} onChange={event => onChange({ ...draft, name_en: event.target.value })} />
    {!draft.parent_id && !draft.id && <>
      <Label htmlFor={`${key}-kind`}>ఏ గంట మోగాలి? · Bell type</Label>
      <select id={`${key}-kind`} className="h-11 rounded-md border bg-card px-3 text-base" value={draft.kind} onChange={event => onChange({ ...draft, kind: event.target.value as CategoryKind })}>
        {KINDS.map(kind => <option key={kind} value={kind}>{CATEGORY_KIND_LABELS[kind]}</option>)}
      </select>
    </>}
    <div className="flex gap-2">
      <Button type="submit" size="sm" disabled={busy}>సేవ్ · Save</Button>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onCancel}>రద్దు</Button>
    </div>
  </form>;
}

/** Admin: add, edit, reorder, show/hide and delete every main category and sub-category. */
export function AdminCategoriesManager() {
  const qc = useQueryClient();
  const { data: rows = [], isPending } = useAppCategories();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mains = mainCategories(rows);

  const run = async (action: () => PromiseLike<{ error: { message: string } | null }>, message: string) => {
    setBusy(true);
    try {
      const { error } = await action();
      if (error) { toast.error(errorText(error.message)); return false; }
      toast.success(message);
      await qc.invalidateQueries({ queryKey: APP_CATEGORIES_QUERY });
      return true;
    } finally { setBusy(false); }
  };

  const save = async () => {
    if (!draft) return;
    const fields = { name_te: draft.name_te.trim(), name_en: draft.name_en.trim(), icon: draft.icon.trim() };
    if (!fields.name_te) { toast.error('తెలుగు పేరు ఇవ్వండి'); return; }
    const siblings = draft.parent_id ? subCategories(rows, draft.parent_id) : mains;
    const ok = draft.id
      ? await run(() => supabase.from('app_categories').update(fields).eq('id', draft.id!), 'మార్చాం · Updated')
      : await run(() => supabase.from('app_categories').insert({ ...fields, parent_id: draft.parent_id, kind: draft.kind, sort_order: Math.max(0, ...siblings.map(row => row.sort_order)) + 10 }), 'జోడించాం · Added');
    if (ok) { if (draft.parent_id) setOpen(draft.parent_id); setDraft(null); }
  };

  const move = (row: AppCategory, direction: -1 | 1) => {
    const siblings = row.parent_id ? subCategories(rows, row.parent_id) : mains;
    const index = siblings.findIndex(item => item.id === row.id);
    const other = siblings[index + direction];
    if (!other) return;
    // Distinct orders make the swap stable even if two rows shared a number.
    const [a, b] = other.sort_order === row.sort_order ? [row.sort_order + direction, row.sort_order] : [other.sort_order, row.sort_order];
    void run(async () => {
      const first = await supabase.from('app_categories').update({ sort_order: a }).eq('id', row.id);
      if (first.error) return first;
      return supabase.from('app_categories').update({ sort_order: b }).eq('id', other.id);
    }, 'క్రమం మార్చాం · Reordered');
  };

  const toggle = (row: AppCategory) => void run(() => supabase.from('app_categories').update({ visible: !row.visible }).eq('id', row.id), row.visible ? 'దాచాం · Hidden' : 'చూపిస్తున్నాం · Shown');
  const remove = (row: AppCategory) => {
    const count = row.parent_id ? 0 : subCategories(rows, row.id).length;
    if (!window.confirm(`"${categoryLabel(row)}" తీసేయాలా?${count ? ` దీనిలోని ${count} ఉప కేటగిరీలు కూడా పోతాయి.` : ''}`)) return;
    void run(() => supabase.from('app_categories').delete().eq('id', row.id), 'తీసేశాం · Deleted');
  };

  const actions = (row: AppCategory, siblings: AppCategory[]) => {
    const index = siblings.findIndex(item => item.id === row.id);
    const name = categoryLabel(row);
    return <div className="flex flex-wrap gap-1">
      <Button type="button" size="icon" variant="ghost" disabled={busy || index === 0} aria-label={`${name} పైకి`} onClick={() => move(row, -1)}><ArrowUp aria-hidden="true" /></Button>
      <Button type="button" size="icon" variant="ghost" disabled={busy || index === siblings.length - 1} aria-label={`${name} కిందికి`} onClick={() => move(row, 1)}><ArrowDown aria-hidden="true" /></Button>
      <Button type="button" size="icon" variant="ghost" disabled={busy} aria-label={`${name} మార్చండి`} onClick={() => setDraft({ id: row.id, parent_id: row.parent_id, kind: row.kind, name_te: row.name_te, name_en: row.name_en, icon: row.icon })}><Pencil aria-hidden="true" /></Button>
      <Button type="button" size="icon" variant="ghost" disabled={busy} aria-label={row.visible ? `${name} దాచండి` : `${name} చూపించండి`} onClick={() => toggle(row)}>{row.visible ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}</Button>
      {!row.builtin_key && <Button type="button" size="icon" variant="ghost" disabled={busy} aria-label={`${name} తీసేయండి`} onClick={() => remove(row)}><Trash2 aria-hidden="true" /></Button>}
    </div>;
  };

  const form = (target: Draft) => <CategoryForm draft={target} onChange={setDraft} onSubmit={() => void save()} onCancel={() => setDraft(null)} busy={busy} />;

  return <section aria-labelledby="admin-categories-title" className="flex flex-col gap-3 rounded-xl border bg-card p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="admin-categories-title" className="flex items-center gap-2 text-lg font-bold text-gold">
        <FolderTree className="size-4" aria-hidden="true" />అన్ని కేటగిరీల నిర్వహణ (Full Categories & Sub-Categories Manager)
      </h2>
      <Button type="button" size="sm" disabled={busy} onClick={() => setDraft({ parent_id: null, kind: 'service', name_te: '', name_en: '', icon: '' })}><Plus aria-hidden="true" />Add Category</Button>
    </div>
    <p className="text-sm leading-relaxed">మార్పులు హోమ్ పేజీ, వాహనాలు, సర్వీసులు, గంట కార్డులలో వెంటనే కనిపిస్తాయి. యాప్ పేజీలకు అవసరమైన 4 ప్రధాన కేటగిరీలను దాచవచ్చు, పేరు మార్చవచ్చు.</p>
    {draft && !draft.id && !draft.parent_id && form(draft)}
    {isPending && !rows.length ? <p role="status">వస్తున్నాయి…</p> : <ul className="flex flex-col gap-2">
      {mains.map(main => {
        const subs = subCategories(rows, main.id);
        const expanded = open === main.id;
        return <li key={main.id} className={`flex flex-col gap-2 rounded-lg border p-2 ${main.visible ? '' : 'opacity-60'}`}>
          {draft?.id === main.id ? form(draft) : <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" className="min-w-0 flex-1 text-left" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : main.id)}>
              <span className="block font-bold">{main.icon && <span aria-hidden="true">{main.icon} </span>}{categoryLabel(main)}</span>
              <span className="block text-xs">{subs.length} ఉప కేటగిరీలు · {CATEGORY_KIND_LABELS[main.kind]}{main.visible ? '' : ' · Hidden'}</span>
            </button>
            {actions(main, mains)}
          </div>}
          {expanded && <div className="flex flex-col gap-2 border-l-2 border-gold/50 pl-3">
            <ul className="flex flex-col gap-1">
              {subs.map(sub => <li key={sub.id} className={sub.visible ? '' : 'opacity-60'}>
                {draft?.id === sub.id ? form(draft) : <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 flex-1 text-sm" translate="no">{sub.icon && <span aria-hidden="true">{sub.icon} </span>}{categoryLabel(sub)}{sub.visible ? '' : ' · Hidden'}</span>
                  {actions(sub, subs)}
                </div>}
              </li>)}
            </ul>
            {draft && !draft.id && draft.parent_id === main.id ? form(draft)
              : <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setDraft({ parent_id: main.id, kind: main.kind, name_te: '', name_en: '', icon: '' })}><Plus aria-hidden="true" />ఉప కేటగిరీ జోడించండి · Add Sub-Category</Button>}
          </div>}
        </li>;
      })}
    </ul>}
  </section>;
}

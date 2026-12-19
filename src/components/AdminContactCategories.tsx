import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { DraftForm, type Draft } from '@/components/AdminProfileOptions';
import {
  CONTACT_CATEGORIES_QUERY, CONTACT_KIND_LABELS, newContactCategoryKey, useContactCategories, type ContactCategoryRow,
} from '@/lib/contact-categories';

const KIND_OPTIONS = (Object.keys(CONTACT_KIND_LABELS) as (keyof typeof CONTACT_KIND_LABELS)[]).map(value => ({ value, label: CONTACT_KIND_LABELS[value] }));

/**
 * Admin: add, edit and delete the విభాగం · Category list used by Village Bulk Add and WhatsApp invites.
 * The 7 built-in categories drive the WhatsApp menu, so "delete" hides them instead and they can be shown again.
 */
export function AdminContactCategories() {
  const qc = useQueryClient();
  const query = useContactCategories();
  const rows = query.data ?? [];
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = !query.isPlaceholderData && rows.every(row => row.fromDatabase);

  const run = async (work: () => PromiseLike<{ error: { message: string } | null }>, success: string) => {
    setBusy(true);
    try {
      const { error } = await work();
      if (error) {
        toast.error(error.message.includes('duplicate') || error.message.includes('unique') ? 'ఈ విభాగం ఆల్రెడీ ఉంది' : 'సేవ్ కాలేదు · Not saved');
        return false;
      }
      toast.success(success);
      await qc.invalidateQueries({ queryKey: CONTACT_CATEGORIES_QUERY });
      return true;
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!draft) return;
    const te = draft.te.trim().slice(0, 60);
    const en = draft.en.trim().slice(0, 60);
    const kind = draft.extra === 'vehicle' ? 'vehicle' : 'service';
    if (rows.some(row => row.key !== draft.id && row.te.trim().toLowerCase() === te.toLowerCase())) { toast.info('ఈ విభాగం ఆల్రెడీ ఉంది'); return; }
    const ok = draft.id
      ? await run(() => supabase.from('contact_categories').update({ label_te: te, label_en: en, kind }).eq('key', draft.id!), 'విభాగం మార్చాం')
      : await run(() => supabase.from('contact_categories').insert({
          key: newContactCategoryKey(en || te), label_te: te, label_en: en, kind, sort_order: (rows.at(-1)?.sort_order ?? 0) + 10,
        }), 'కొత్త విభాగం యాడ్ అయింది');
    if (ok) setDraft(null);
  };

  const remove = async (row: ContactCategoryRow) => {
    if (rows.filter(item => item.visible).length <= 1 && row.visible) { toast.info('కనీసం ఒక విభాగం ఉండాలి'); return; }
    if (row.builtin) {
      if (!confirm(`"${row.te}" లిస్ట్ నుండి దాచాలా? ఇది వాట్సాప్ మెనూకు కనెక్ట్ అయి ఉంది కాబట్టి పూర్తిగా తొలగించం; ఎప్పుడైనా మళ్లీ చూపించవచ్చు.`)) return;
      await run(() => supabase.from('contact_categories').update({ visible: false }).eq('key', row.key), 'విభాగం దాచాం');
      return;
    }
    if (!confirm(`"${row.te}" విభాగం తొలగించాలా? ఇప్పటికే సేవ్ చేసిన నంబర్లు మారవు.`)) return;
    await run(() => supabase.from('contact_categories').delete().eq('key', row.key), 'విభాగం తొలగించాం');
  };

  const show = (row: ContactCategoryRow) => run(() => supabase.from('contact_categories').update({ visible: true }).eq('key', row.key), 'విభాగం మళ్లీ చూపిస్తున్నాం');

  if (query.isError) return <p role="alert">విభాగాల లిస్ట్ రాలేదు. పేజీ రీఫ్రెష్ చేయండి.</p>;

  const form = (idPrefix: string) => draft && (
    <DraftForm idPrefix={idPrefix} draft={draft} onChange={setDraft} onCancel={() => setDraft(null)} onSubmit={() => void save()} busy={busy}
      kindPicker kindOptions={KIND_OPTIONS} kindLabel="ఈ నంబర్లు ఎక్కడ కనిపించాలి? · Shown as" />
  );

  return (
    <section className="flex flex-col gap-2 rounded-lg border p-3 text-sm" aria-labelledby="admin-contact-categories-title">
      <div className="flex items-center justify-between gap-2">
        <h4 id="admin-contact-categories-title" className="text-base font-bold">విభాగాల లిస్ట్ · Categories</h4>
        <Button type="button" size="sm" className="min-h-10" disabled={busy || !ready} onClick={() => setDraft({ te: '', en: '', extra: 'service' })}>
          <Plus aria-hidden="true" />యాడ్
        </Button>
      </div>
      <p className="text-muted-foreground">మొదటి 7 విభాగాలు వాట్సాప్ మెనూకు కనెక్ట్ అయి ఉన్నాయి: వాటి పేరు మార్చవచ్చు, తొలగిస్తే లిస్ట్ నుండి దాగుతాయి. ఇప్పటికే సేవ్ చేసిన నంబర్లు మారవు.</p>
      {draft && !draft.id && form('contact-category-new')}
      <ul className="flex flex-col gap-2">
        {rows.map(row => draft?.id === row.key
          ? <li key={row.key}>{form(`contact-category-${row.key}`)}</li>
          : <li key={row.key} className="flex items-center justify-between gap-2 rounded-lg border bg-card p-2">
              <div className="min-w-0">
                <p className={`break-words font-bold ${row.visible ? '' : 'text-muted-foreground line-through'}`} translate="no">{row.label}</p>
                <p className="text-xs text-muted-foreground">{CONTACT_KIND_LABELS[row.kind]}{row.visible ? '' : ' · దాచబడింది'}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button type="button" size="icon" variant="outline" className="size-10" aria-label={`${row.te} మార్చండి`} disabled={busy || !ready}
                  onClick={() => setDraft({ id: row.key, te: row.te, en: row.en, extra: row.kind })}><Pencil aria-hidden="true" /></Button>
                {row.visible
                  ? <Button type="button" size="icon" variant="outline" className="size-10" aria-label={`${row.te} తొలగించండి`} disabled={busy || !ready} onClick={() => void remove(row)}><Trash2 aria-hidden="true" /></Button>
                  : <Button type="button" size="icon" variant="outline" className="size-10" aria-label={`${row.te} మళ్లీ చూపించండి`} disabled={busy || !ready} onClick={() => void show(row)}><Eye aria-hidden="true" /></Button>}
              </div>
            </li>)}
      </ul>
    </section>
  );
}

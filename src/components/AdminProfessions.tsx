import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { DraftForm, ItemRow, type Draft } from '@/components/AdminProfileOptions';
import { PROFESSIONS_QUERY, useProfessions } from '@/lib/professions';

/** Admin: add, edit and delete the వృత్తి · Profession list used by Village Bulk Add and WhatsApp invites. */
export function AdminProfessions() {
  const qc = useQueryClient();
  const professions = useProfessions();
  const rows = professions.data ?? [];
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (work: () => PromiseLike<{ error: { message: string } | null }>, success: string) => {
    setBusy(true);
    try {
      const { error } = await work();
      if (error) {
        toast.error(error.message.includes('duplicate') || error.message.includes('unique') ? 'ఈ వృత్తి ఆల్రెడీ లిస్ట్‌లో ఉంది' : 'సేవ్ కాలేదు · Not saved');
        return false;
      }
      toast.success(success);
      await qc.invalidateQueries({ queryKey: PROFESSIONS_QUERY });
      return true;
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!draft) return;
    const fields = { name_te: draft.te.trim().slice(0, 40), name_en: draft.en.trim().slice(0, 40) };
    const ok = draft.id
      ? await run(() => supabase.from('directory_professions').update(fields).eq('id', draft.id!), 'వృత్తి మార్చాం')
      : await run(() => supabase.from('directory_professions').insert({ ...fields, sort_order: (rows.at(-1)?.sort_order ?? 0) + 10 }), 'కొత్త వృత్తి యాడ్ అయింది');
    if (ok) setDraft(null);
  };

  const remove = async (id: string, title: string) => {
    if (rows.length <= 1) { toast.info('కనీసం ఒక వృత్తి ఉండాలి'); return; }
    if (!confirm(`"${title}" వృత్తి తొలగించాలా? ఇప్పటికే సేవ్ చేసిన నంబర్లు మారవు.`)) return;
    await run(() => supabase.from('directory_professions').delete().eq('id', id), 'వృత్తి తొలగించాం');
  };

  if (professions.isError) return <p role="alert">వృత్తుల లిస్ట్ రాలేదు. పేజీ రీఫ్రెష్ చేయండి.</p>;

  return (
    <section className="flex flex-col gap-2 rounded-lg border p-3 text-sm" aria-labelledby="admin-professions-title">
      <div className="flex items-center justify-between gap-2">
        <h4 id="admin-professions-title" className="text-base font-bold">వృత్తుల లిస్ట్ · Professions</h4>
        <Button type="button" size="sm" className="min-h-10" disabled={busy || professions.isPlaceholderData} onClick={() => setDraft({ te: '', en: '', extra: '' })}>
          <Plus aria-hidden="true" />యాడ్
        </Button>
      </div>
      <p className="text-muted-foreground">ఇక్కడ మార్చినవి వెంటనే వృత్తి లిస్ట్‌లో కనిపిస్తాయి. ఇప్పటికే సేవ్ చేసిన నంబర్లు మారవు.</p>
      {draft && !draft.id && <DraftForm idPrefix="profession-new" draft={draft} onChange={setDraft} onCancel={() => setDraft(null)} onSubmit={() => void save()} busy={busy} kindPicker={false} />}
      <ul className="flex flex-col gap-2">
        {rows.map(item => draft?.id && draft.id === item.id
          ? <li key={item.label}><DraftForm idPrefix={`profession-${item.id}`} draft={draft} onChange={setDraft} onCancel={() => setDraft(null)} onSubmit={() => void save()} busy={busy} kindPicker={false} /></li>
          : <ItemRow key={item.label} title={item.label} busy={busy || !item.id}
              onEdit={() => setDraft({ id: item.id, te: item.te, en: item.en, extra: '' })} onDelete={() => void remove(item.id!, item.te)} />)}
      </ul>
    </section>
  );
}

import { useMemo, useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { interfaceTexts } from '@/lib/language';
import { currentTextOverrides, seenTexts, setTextOverrides, useTextOverrides } from '@/lib/text-overrides';
import { MAX_TEXT_LENGTH, normalizeText, TEXT_OVERRIDES_KEY, type TextOverride, type TextOverrides } from '@/lib/text-overrides-schema';

type Row = { source: string; en: string };

/** Every text the admin has changed or hidden, listed directly (no search box). */
function useChangedRows(overrides: TextOverrides): Row[] {
  return useMemo(() => {
    const english = new Map(interfaceTexts().map(row => [normalizeText(row.source), row.en]));
    return Object.keys(overrides).sort().map(source => ({ source, en: english.get(source) ?? '' }));
  }, [overrides]);
}

async function saveOverrides(next: TextOverrides) {
  const { error } = await supabase.from('app_settings').upsert({ key: TEXT_OVERRIDES_KEY, value: JSON.stringify(next) }, { onConflict: 'key' });
  if (error) throw error;
  setTextOverrides(next);
}

function TextRow({ row, override }: { row: Row; override: TextOverride | undefined }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(override?.text ?? row.source);
  const [busy, setBusy] = useState(false);

  const update = async (change: TextOverride | null, message: string) => {
    setBusy(true);
    const next = { ...currentTextOverrides() };
    if (change) next[row.source] = change; else delete next[row.source];
    try {
      await saveOverrides(next);
      toast.success(message);
      setEditing(false);
    } catch {
      toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి.');
    } finally {
      setBusy(false);
    }
  };

  const saveDraft = () => {
    const text = draft.trim();
    if (!text) { toast.error('ఖాళీగా ఉంచలేరు. తీసేయాలంటే "దాచు" నొక్కండి.'); return; }
    if (text.length > MAX_TEXT_LENGTH) { toast.error('రాత చాలా పొడవుగా ఉంది.'); return; }
    void update(text === row.source ? null : { text }, 'మార్పు సేవ్ అయింది');
  };

  return (
    <li className="flex flex-col gap-2 rounded-lg border bg-background p-3">
      <p className="text-base leading-relaxed text-pretty">{row.source}</p>
      {row.en && <p className="text-sm text-muted-foreground">{row.en}</p>}
      {override?.hidden && <p className="text-sm font-bold text-destructive">యూజర్లకు కనిపించదు (దాచారు)</p>}
      {override?.text && !editing && (
        <p className="rounded-md bg-primary/10 p-2 text-base leading-relaxed">
          <span className="font-bold">ఇప్పుడు చూపేది: </span>{override.text}
        </p>
      )}
      {editing && (
        <div className="flex flex-col gap-2">
          <label className="sr-only" htmlFor={`text-${row.source}`}>కొత్త రాత</label>
          <Textarea id={`text-${row.source}`} value={draft} onChange={event => setDraft(event.target.value)} rows={3} maxLength={MAX_TEXT_LENGTH} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={busy} onClick={saveDraft}>సేవ్ చేయండి</Button>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setEditing(false)}>రద్దు</Button>
          </div>
        </div>
      )}
      {!editing && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => { setDraft(override?.text ?? row.source); setEditing(true); }}>
            <Pencil aria-hidden="true" />Edit
          </Button>
          {override?.hidden ? (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void update(override.text ? { text: override.text } : null, 'మళ్ళీ కనిపిస్తుంది')}>
              <Eye aria-hidden="true" />చూపించు
            </Button>
          ) : (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void update({ ...override, hidden: true }, 'యూజర్లకు దాచారు')}>
              <EyeOff aria-hidden="true" />దాచు / తీసేయి
            </Button>
          )}
          {override && (
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void update(null, 'మార్పు తొలగించాం; అసలు రాత తిరిగి వచ్చింది')}>
              <Trash2 aria-hidden="true" />Delete
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

function AddTextForm({ onDone }: { onDone: () => void }) {
  const [source, setSource] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const from = normalizeText(source);
    const to = text.trim();
    if (!from || !to) { toast.error('రెండు బాక్సులూ నింపండి'); return; }
    if (to.length > MAX_TEXT_LENGTH) { toast.error('రాత చాలా పొడవుగా ఉంది.'); return; }
    setBusy(true);
    try {
      await saveOverrides({ ...currentTextOverrides(), [from]: { text: to } });
      toast.success('కొత్త మార్పు చేరింది');
      onDone();
    } catch { toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి.'); }
    finally { setBusy(false); }
  };
  return <form className="flex flex-col gap-2 rounded-lg border border-primary p-3" onSubmit={event => { event.preventDefault(); void submit(); }}>
    <label htmlFor="admin-text-source" className="text-sm font-bold">యాప్‌లో ఇప్పుడు కనిపించే రాత (అలాగే కాపీ చేసి పెట్టండి)</label>
    <Textarea id="admin-text-source" value={source} onChange={event => setSource(event.target.value)} rows={2} maxLength={MAX_TEXT_LENGTH} />
    <label htmlFor="admin-text-new" className="text-sm font-bold">దాని బదులు చూపించాల్సిన కొత్త రాత</label>
    <Textarea id="admin-text-new" value={text} onChange={event => setText(event.target.value)} rows={2} maxLength={MAX_TEXT_LENGTH} />
    <div className="flex flex-wrap gap-2">
      <Button type="submit" size="sm" disabled={busy}>సేవ్ చేయండి</Button>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onDone}>రద్దు</Button>
    </div>
  </form>;
}

export function AdminTextEditor() {
  const overrides = useTextOverrides();
  const [adding, setAdding] = useState(false);
  const rows = useChangedRows(overrides);

  return (
    <section translate="no" aria-labelledby="admin-text-editor" className="flex flex-col gap-3 rounded-xl border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="admin-text-editor" className="text-lg font-bold text-balance">యాప్‌లోని రాతలు ({rows.length})</h2>
        <Button type="button" size="sm" onClick={() => setAdding(value => !value)} aria-expanded={adding}><Plus aria-hidden="true" />Add New</Button>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        యూజర్లకు కనిపించే ఏ రాతనైనా (హెడింగ్, బటన్, ఆప్షన్, వివరణ) మార్చవచ్చు లేదా దాచవచ్చు. బటన్ / ఆప్షన్ పేరు దాచితే, అది యూజర్లకు కనిపించదు.
      </p>
      {adding && <AddTextForm onDone={() => setAdding(false)} />}
      {rows.length === 0 && !adding && <p className="text-sm text-muted-foreground">ఇంకా ఏ రాతా మార్చలేదు. &quot;Add New&quot; నొక్కండి.</p>}
      <ul className="flex flex-col gap-2">
        {rows.map(row => <TextRow key={row.source} row={row} override={overrides[row.source]} />)}
      </ul>
    </section>
  );
}

import { useMemo, useState } from 'react';
import { Eye, EyeOff, Pencil, RotateCcw, Search } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { interfaceTexts } from '@/lib/language';
import { currentTextOverrides, seenTexts, setTextOverrides, useTextOverrides } from '@/lib/text-overrides';
import { MAX_TEXT_LENGTH, normalizeText, TEXT_OVERRIDES_KEY, type TextOverride, type TextOverrides } from '@/lib/text-overrides-schema';

const RESULT_LIMIT = 40;

type Row = { source: string; en: string };

function useSearchRows(query: string, overrides: TextOverrides): Row[] {
  return useMemo(() => {
    const bySource = new Map<string, Row>();
    for (const row of interfaceTexts()) bySource.set(normalizeText(row.source), { source: normalizeText(row.source), en: row.en });
    for (const source of seenTexts()) if (!bySource.has(source)) bySource.set(source, { source, en: '' });
    for (const source of Object.keys(overrides)) if (!bySource.has(source)) bySource.set(source, { source, en: '' });
    const needle = normalizeText(query).toLowerCase();
    const rows = [...bySource.values()];
    if (!needle) return rows.filter(row => overrides[row.source]).slice(0, RESULT_LIMIT);
    return rows
      .filter(row => row.source.toLowerCase().includes(needle) || row.en.toLowerCase().includes(needle) || (overrides[row.source]?.text ?? '').toLowerCase().includes(needle))
      .slice(0, RESULT_LIMIT);
  }, [query, overrides]);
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
            <Pencil aria-hidden="true" />మార్చు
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
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void update(null, 'అసలు రాత తిరిగి వచ్చింది')}>
              <RotateCcw aria-hidden="true" />అసలుకు మార్చు
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

export function AdminTextEditor() {
  const overrides = useTextOverrides();
  const [query, setQuery] = useState('');
  const rows = useSearchRows(query, overrides);
  const changed = Object.keys(overrides).length;

  return (
    <section translate="no" aria-labelledby="admin-text-editor" className="flex flex-col gap-3 rounded-xl border bg-card p-3">
      <h2 id="admin-text-editor" className="text-lg font-bold text-balance">యాప్‌లోని రాతలు మార్చండి / తీసేయండి</h2>
      <p className="text-sm leading-relaxed text-muted-foreground">
        యూజర్లకు కనిపించే ఏ రాతనైనా (హెడింగ్, బటన్, ఆప్షన్, వివరణ) ఇక్కడ వెతికి మార్చవచ్చు లేదా దాచవచ్చు. బటన్ లేదా ఆప్షన్ పేరు మొత్తం దాచితే, ఆ బటన్ / ఆప్షన్ కూడా యూజర్లకు కనిపించదు. ఇప్పటివరకు మార్చినవి: {changed}
      </p>
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <label htmlFor="admin-text-search" className="sr-only">రాత వెతకండి</label>
        <Input id="admin-text-search" value={query} onChange={event => setQuery(event.target.value)} placeholder="ఉదా: మీ యాడ్కు గంట కొట్టిన వాళ్ళు" className="pl-9" />
      </div>
      {!query && changed === 0 && <p className="text-sm text-muted-foreground">యాప్‌లో కనిపించిన రాతలోని కొన్ని పదాలు పైన టైప్ చేయండి.</p>}
      {query && rows.length === 0 && <p className="text-sm text-muted-foreground">ఈ రాత దొరకలేదు. ఆ పేజీ ఒకసారి తెరిచి మళ్ళీ వెతకండి.</p>}
      <ul className="flex flex-col gap-2">
        {rows.map(row => <TextRow key={row.source} row={row} override={overrides[row.source]} />)}
      </ul>
    </section>
  );
}

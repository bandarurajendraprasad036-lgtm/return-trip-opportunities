import { useEffect, useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { COMPANY_ADDRESS_KEY, CUSTOM_ANSWERS_KEY, DEFAULT_COMPANY_ADDRESS, type CustomAnswer, addressWithoutPhone, parseCustomAnswers } from '@/lib/custom-answers';

async function saveSetting(key: string, value: string) {
  const { error } = await supabase.from('app_settings').upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw error;
}

/** Admin: Custom AI Answers (ప్రశ్నలు - సమాధానాలు). A matching chat question gets this exact answer. */
export function AdminCustomAnswers() {
  const id = useId();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useQuery({
    queryKey: ['admin-custom-answers'],
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', CUSTOM_ANSWERS_KEY).maybeSingle();
      if (error) throw error;
      return parseCustomAnswers(data?.value);
    },
  });
  const entries = list.data ?? [];

  const persist = async (next: CustomAnswer[], done: string) => {
    setBusy(true);
    try {
      await saveSetting(CUSTOM_ANSWERS_KEY, JSON.stringify(next));
      qc.setQueryData(['admin-custom-answers'], next);
      toast.success(done);
      return true;
    } catch {
      toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి');
      return false;
    } finally { setBusy(false); }
  };
  const reset = () => { setEditing(null); setQuestion(''); setAnswer(''); };
  const submit = async () => {
    const q = question.trim(); const a = answer.trim();
    if (!q || !a || busy) return;
    const next = editing
      ? entries.map(entry => entry.id === editing ? { ...entry, question: q, answer: a } : entry)
      : [...entries, { id: crypto.randomUUID(), question: q, answer: a }];
    if (await persist(next, editing ? 'మార్పు సేవ్ అయింది' : 'కొత్త ప్రశ్న-సమాధానం సేవ్ అయింది')) reset();
  };

  return <div className="flex flex-col gap-4">
    <p className="text-sm leading-relaxed text-muted-foreground">
      చాట్‌లో ఎవరైనా ఈ ప్రశ్న (లేదా అదే అర్థం వచ్చే ప్రశ్న) అడిగితే AI బాట్ మీరు ఇచ్చిన సమాధానమే ఇస్తుంది. ఒకే ప్రశ్నకు వేర్వేరు రూపాలు ఉంటే &quot; / &quot; తో వేరు చేయండి.
      కంపెనీ అడ్రస్ అడిగితే కింద ఉన్న &quot;కంపెనీ అడ్రస్&quot; నుండి అడ్రస్ మాత్రమే వెళ్తుంది (మొబైల్ నంబర్ చాట్‌లో ఎప్పుడూ వెళ్లదు).
    </p>
    <form className="flex flex-col gap-2 rounded-lg border p-3" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <p className="font-bold">{editing ? 'ప్రశ్న-సమాధానం మార్చండి · Edit' : 'కొత్త ప్రశ్న-సమాధానం · Add'}</p>
      <label htmlFor={`${id}-q`} className="text-sm font-bold">ప్రశ్న · Question</label>
      <Input id={`${id}-q`} value={question} maxLength={500} onChange={event => setQuestion(event.target.value)} placeholder="ఉదా: ఆఫీస్ టైమింగ్స్ ఏంటి? / Office timings?" className="text-base" />
      <label htmlFor={`${id}-a`} className="text-sm font-bold">సమాధానం · Answer</label>
      <Textarea id={`${id}-a`} rows={3} value={answer} maxLength={2000} onChange={event => setAnswer(event.target.value)} className="text-base" />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="min-h-10" disabled={busy || !question.trim() || !answer.trim()}>{editing ? <Save aria-hidden="true" /> : <Plus aria-hidden="true" />}{editing ? 'మార్పు సేవ్ చేయండి' : 'Add చేయండి'}</Button>
        {editing && <Button type="button" variant="outline" className="min-h-10" onClick={reset}>వద్దు</Button>}
      </div>
    </form>
    {list.isPending && <p role="status">వస్తున్నాయి…</p>}
    {list.isError && <p role="alert">జాబితా రాలేదు</p>}
    {list.data && !entries.length && <p className="text-sm text-muted-foreground">ఇంకా ప్రశ్నలు లేవు.</p>}
    <ul className="flex flex-col gap-2">
      {entries.map(entry => <li key={entry.id} className="flex flex-col gap-1 rounded-lg border bg-card p-3">
        <p className="font-bold" translate="no">ప్రశ్న: {entry.question}</p>
        <p className="whitespace-pre-wrap text-sm leading-relaxed" translate="no">సమాధానం: {entry.answer}</p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" className="min-h-10" disabled={busy}
            onClick={() => { setEditing(entry.id); setQuestion(entry.question); setAnswer(entry.answer); }}><Pencil aria-hidden="true" />Edit</Button>
          <Button type="button" variant="destructive" size="sm" className="min-h-10" disabled={busy}
            onClick={() => { if (window.confirm('ఈ ప్రశ్న-సమాధానం తీసేయాలా?')) void persist(entries.filter(item => item.id !== entry.id), 'తీసేశాం').then(() => { if (editing === entry.id) reset(); }); }}>
            <Trash2 aria-hidden="true" />Delete
          </Button>
        </div>
      </li>)}
    </ul>
  </div>;
}

/** Admin: the company address shown in the home footer (chat replies use it without the phone number). */
export function AdminCompanyAddress() {
  const id = useId();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const current = useQuery({
    queryKey: ['company-address'],
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', COMPANY_ADDRESS_KEY).maybeSingle();
      if (error) throw error;
      return data?.value?.trim() || DEFAULT_COMPANY_ADDRESS;
    },
  });
  useEffect(() => { if (current.data !== undefined && draft === null) setDraft(current.data); }, [current.data, draft]);
  const save = async () => {
    const value = (draft ?? '').trim();
    if (!value || busy) return;
    setBusy(true);
    try {
      await saveSetting(COMPANY_ADDRESS_KEY, value);
      qc.setQueryData(['company-address'], value);
      toast.success('అడ్రస్ సేవ్ అయింది, హోమ్ పేజీ చివరన కనిపిస్తుంది');
    } catch { toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); } finally { setBusy(false); }
  };
  return <form className="flex flex-col gap-2" onSubmit={event => { event.preventDefault(); void save(); }}>
    <label htmlFor={`${id}-addr`} className="text-sm font-bold">కంపెనీ అడ్రస్ (హోమ్ పేజీ చివర · Footer)</label>
    <Textarea id={`${id}-addr`} rows={3} maxLength={400} value={draft ?? ''} onChange={event => setDraft(event.target.value)} className="text-base" disabled={draft === null} />
    <p className="text-xs leading-relaxed text-muted-foreground">చాట్‌లో అడ్రస్ అడిగితే వెళ్లేది: {addressWithoutPhone(draft ?? '') || '…'}</p>
    <Button type="submit" className="min-h-10 self-start" disabled={busy || !draft?.trim()}><Save aria-hidden="true" />సేవ్ చేయండి</Button>
  </form>;
}

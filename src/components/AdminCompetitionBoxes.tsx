import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { supabase } from '@/integrations/supabase/client';
import { AdminPrizeEditor } from '@/components/AdminPrizeEditor';
import { awardErrorMessage } from '@/lib/awards';
import {
  ADMIN_COMPETITION_QUERY, COMPETITION_BOARD_QUERY, competitionErrorMessage, type AdminCompetitionBox, type AdminCompetitionOption,
} from '@/lib/competition-boxes';
import { useMe } from '@/lib/session';

type BoxForm = { id: string | null; title: string; note: string; sort: number; active: boolean; allow_suggestions: boolean };
type OptionForm = { id: string | null; boxId: string; label: string; sort: number };
type Pending = { kind: 'box' | 'option' | 'votes'; id: string; name: string } | null;
const errorText = (error: unknown) => competitionErrorMessage(error, awardErrorMessage);

/** Admin: any number of competition boxes, each with any number of options (+ member suggestions to approve). */
export function AdminCompetitionBoxes() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const boxes = useQuery({
    queryKey: ADMIN_COMPETITION_QUERY,
    enabled: !!me?.isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_competition_boxes');
      if (error) throw error;
      return (data ?? []) as unknown as AdminCompetitionBox[];
    },
  });
  const [boxForm, setBoxForm] = useState<BoxForm | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ADMIN_COMPETITION_QUERY }), qc.invalidateQueries({ queryKey: COMPETITION_BOARD_QUERY })]);

  const saveBox = async () => {
    if (!boxForm || boxForm.title.trim().length < 2) { toast.error('పోటీ పేరు రాయండి'); return; }
    setBusy(true);
    const { error } = await supabase.rpc('admin_save_competition_box', {
      _id: boxForm.id, _title: boxForm.title, _note: boxForm.note, _sort: boxForm.sort, _active: boxForm.active, _allow_suggestions: boxForm.allow_suggestions,
    });
    setBusy(false);
    if (error) { toast.error(errorText(error)); return; }
    toast.success('పోటీ బాక్స్ సేవ్ అయింది'); setBoxForm(null); await refresh();
  };

  const confirmDelete = async () => {
    if (!pending) return;
    setBusy(true);
    const { error } = pending.kind === 'box'
      ? await supabase.rpc('admin_delete_competition_box', { _id: pending.id })
      : pending.kind === 'votes'
        ? await supabase.rpc('admin_reset_competition_votes', { _box: pending.id })
        : await supabase.rpc('admin_delete_competition_option', { _id: pending.id });
    setBusy(false);
    if (error) { toast.error(errorText(error)); return; }
    toast.success(pending.kind === 'votes' ? 'ఓట్లు రీసెట్ అయ్యాయి — మళ్లీ 0 నుండి మొదలు' : 'డిలీట్ అయింది'); setPending(null); await refresh();
  };

  if (!me?.isAdmin) return null;
  const rows = boxes.data ?? [];

  return <section aria-labelledby="admin-competition-boxes" className="flex flex-col gap-3 rounded-xl border bg-card p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="admin-competition-boxes" className="text-lg font-bold text-gold">పోటీ బాక్స్‌లు · Competition Boxes</h2>
      <Button type="button" size="sm" className="min-h-11" onClick={() => setBoxForm({ id: null, title: '', note: '', sort: rows.length + 1, active: true, allow_suggestions: false })}>
        <Plus aria-hidden="true" />కొత్త కాంపిటీషన్ / ఎక్స్ట్రా బాక్స్ యాడ్ చేయండి
      </Button>
    </div>
    <p className="text-sm text-muted-foreground">Victory Box లో క్రమ సంఖ్య 1 ఉన్న బాక్స్ మొదట కనిపిస్తుంది. 1 మొబైల్ నంబర్ = ఒక్కో బాక్స్‌కు 1 ఓటు.</p>
    {boxForm && !boxForm.id && <BoxEditor form={boxForm} setForm={setBoxForm} busy={busy} onSave={() => void saveBox()} />}
    {boxes.isPending && <p role="status">వస్తున్నాయి…</p>}
    {boxes.isError && <p role="alert">పోటీలు రాలేదు</p>}
    {rows.map(box => <article key={box.id} className="flex flex-col gap-2 rounded-lg border bg-background p-3">
      {boxForm?.id === box.id ? <BoxEditor form={boxForm} setForm={setBoxForm} busy={busy} onSave={() => void saveBox()} /> : <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className={`text-pretty font-bold ${box.active ? '' : 'opacity-60'}`}>{box.sort}. {box.title}</h3>
          <p className="text-xs text-muted-foreground">
            {box.active ? 'కనిపిస్తోంది' : 'దాచబడింది'} · {box.total} ఓట్లు{box.unverified ? ` (OTP లేకుండా ${box.unverified})` : ''}{box.allow_suggestions ? ' · సూచనలు ON' : ''}
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button type="button" size="icon" variant="ghost" className="size-11" aria-label={`${box.title} Edit`}
            onClick={() => setBoxForm({ id: box.id, title: box.title, note: box.note ?? '', sort: box.sort, active: box.active, allow_suggestions: box.allow_suggestions })}><Pencil /></Button>
          <Button type="button" size="icon" variant="ghost" className="size-11" aria-label={`${box.title} ఓట్లు రీసెట్`} disabled={!box.total}
            onClick={() => setPending({ kind: 'votes', id: box.id, name: box.title })}><RotateCcw /></Button>
          <Button type="button" size="icon" variant="ghost" className="size-11" aria-label={`${box.title} Delete`}
            onClick={() => setPending({ kind: 'box', id: box.id, name: box.title })}><Trash2 /></Button>
        </div>
      </div>}
      <AdminPrizeEditor key={`${box.id}-${box.prize_enabled}-${box.prize_text ?? ''}`} kind="box" id={box.id} name={box.title}
        enabled={box.prize_enabled} text={box.prize_text} onSaved={refresh} />
      <OptionList box={box} onDelete={option => setPending({ kind: 'option', id: option.id, name: option.label })} onChanged={refresh} />
    </article>)}

    <AlertDialog open={pending !== null} onOpenChange={open => { if (!open && !busy) setPending(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="text-pretty">&quot;{pending?.name}&quot; {pending?.kind === 'votes' ? 'ఓట్లు రీసెట్ చేయాలా?' : 'డిలీట్ చేయాలా?'}</AlertDialogTitle>
          <AlertDialogDescription>{pending?.kind === 'box' ? 'ఈ పోటీ బాక్స్, దాని ఆప్షన్లు, ఓట్లు అన్నీ శాశ్వతంగా తొలగిపోతాయి.' : pending?.kind === 'votes' ? 'ఈ బాక్స్‌లో పడిన ఓట్లు అన్నీ శాశ్వతంగా తొలగిపోతాయి; ఆప్షన్లు అలాగే ఉంటాయి, అందరూ మళ్లీ ఓటు వేయవచ్చు.' : 'ఈ ఆప్షన్, దానికి పడిన ఓట్లు శాశ్వతంగా తొలగిపోతాయి.'}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>వద్దు</AlertDialogCancel>
          <AlertDialogAction disabled={busy} onClick={event => { event.preventDefault(); void confirmDelete(); }}>అవును, డిలీట్ చేయండి</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}

function BoxEditor({ form, setForm, busy, onSave }: { form: BoxForm; setForm: (form: BoxForm | null) => void; busy: boolean; onSave: () => void }) {
  const id = useId();
  return <form className="flex flex-col gap-2 rounded-lg border border-gold p-3" onSubmit={event => { event.preventDefault(); onSave(); }}>
    <Label htmlFor={`${id}-title`}>పోటీ పేరు</Label>
    <Input id={`${id}-title`} value={form.title} maxLength={120} placeholder="ఉదా: మా ఊరి బెస్ట్ స్కూల్ ఏది?" onChange={event => setForm({ ...form, title: event.target.value })} />
    <Label htmlFor={`${id}-note`}>చిన్న వివరణ (ఐచ్ఛికం)</Label>
    <Textarea id={`${id}-note`} rows={2} value={form.note} maxLength={300} onChange={event => setForm({ ...form, note: event.target.value })} />
    <Label htmlFor={`${id}-sort`}>క్రమ సంఖ్య (1 = మొదట)</Label>
    <Input id={`${id}-sort`} type="number" min={1} max={9999} value={form.sort} onChange={event => setForm({ ...form, sort: Number(event.target.value) || 100 })} />
    <div className="flex items-center justify-between gap-2">
      <Label htmlFor={`${id}-active`}>యూజర్లకు కనిపించాలా?</Label>
      <Switch id={`${id}-active`} checked={form.active} onCheckedChange={active => setForm({ ...form, active })} />
    </div>
    <div className="flex items-center justify-between gap-2">
      <Label htmlFor={`${id}-suggest`}>యూజర్లు &quot;మీ పేరు / ఆప్షన్ సూచించండి&quot; పంపవచ్చా?</Label>
      <Switch id={`${id}-suggest`} checked={form.allow_suggestions} onCheckedChange={allow_suggestions => setForm({ ...form, allow_suggestions })} />
    </div>
    <div className="flex gap-2">
      <Button type="submit" size="sm" className="min-h-11" disabled={busy}>సేవ్</Button>
      <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => setForm(null)}>రద్దు</Button>
    </div>
  </form>;
}

function OptionList({ box, onDelete, onChanged }: { box: AdminCompetitionBox; onDelete: (option: AdminCompetitionOption) => void; onChanged: () => Promise<unknown> }) {
  const id = useId();
  const [form, setForm] = useState<OptionForm | null>(null);
  const [busy, setBusy] = useState(false);
  const approved = box.options.filter(option => option.status === 'approved');
  const suggestions = box.options.filter(option => option.status === 'pending');

  const save = async () => {
    if (!form || !form.label.trim()) { toast.error('పేరు రాయండి'); return; }
    setBusy(true);
    const { error } = await supabase.rpc('admin_save_competition_option', { _id: form.id, _box: form.boxId, _label: form.label, _sort: form.sort });
    setBusy(false);
    if (error) { toast.error(errorText(error)); return; }
    toast.success('సేవ్ అయింది'); setForm(null); await onChanged();
  };
  const review = async (option: AdminCompetitionOption, approve: boolean) => {
    setBusy(true);
    const { error } = await supabase.rpc('admin_review_competition_option', { _id: option.id, _approve: approve });
    setBusy(false);
    if (error) { toast.error(errorText(error)); return; }
    toast.success(approve ? 'ఆమోదించాం — బాక్స్‌లో చేరింది' : 'తిరస్కరించాం'); await onChanged();
  };

  const editor = form && <form className="flex flex-wrap items-end gap-2 rounded-md border border-gold p-2" onSubmit={event => { event.preventDefault(); void save(); }}>
    <div className="flex min-w-40 flex-1 flex-col gap-1">
      <Label htmlFor={`${id}-label`}>వ్యక్తి / ఆప్షన్ పేరు</Label>
      <Input id={`${id}-label`} value={form.label} maxLength={80} onChange={event => setForm({ ...form, label: event.target.value })} />
    </div>
    <div className="flex w-20 flex-col gap-1">
      <Label htmlFor={`${id}-sort`}>క్రమం</Label>
      <Input id={`${id}-sort`} type="number" min={1} max={9999} value={form.sort} onChange={event => setForm({ ...form, sort: Number(event.target.value) || 100 })} />
    </div>
    <Button type="submit" size="sm" className="min-h-10" disabled={busy}>సేవ్</Button>
    <Button type="button" size="sm" variant="outline" className="min-h-10" onClick={() => setForm(null)}>రద్దు</Button>
  </form>;

  return <div className="flex flex-col gap-1.5 border-t pt-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm font-bold">ఆప్షన్లు ({approved.length})</p>
      <Button type="button" size="sm" variant="outline" className="min-h-10" onClick={() => setForm({ id: null, boxId: box.id, label: '', sort: approved.length + 1 })}>
        <Plus aria-hidden="true" />కొత్త మెంబర్ / ఆప్షన్ యాడ్ చేయండి (Add Member)
      </Button>
    </div>
    {form && !form.id && editor}
    <ul className="flex flex-col gap-1">
      {approved.map(option => <li key={option.id}>
        {form?.id === option.id ? editor : <div className="flex items-center justify-between gap-2 rounded-md border px-2 py-1">
          <span className="min-w-0 break-words text-sm" translate="no">{option.sort}. {option.label} <span className="text-muted-foreground">· {option.votes} ఓట్లు</span></span>
          <span className="flex shrink-0 gap-1">
            <Button type="button" size="sm" variant="ghost" className="min-h-10 gap-1 px-2" aria-label={`${option.label} Edit`} onClick={() => setForm({ id: option.id, boxId: box.id, label: option.label, sort: option.sort })}><Pencil aria-hidden="true" />Edit</Button>
            <Button type="button" size="sm" variant="ghost" className="min-h-10 gap-1 px-2 text-destructive" aria-label={`${option.label} Remove`} onClick={() => onDelete(option)}><Trash2 aria-hidden="true" />Remove</Button>
          </span>
        </div>}
      </li>)}
    </ul>
    {suggestions.length > 0 && <div className="flex flex-col gap-1 rounded-md border border-gold p-2">
      <p className="text-sm font-bold text-gold">యూజర్ల సూచనలు — ఆమోదం కోసం ({suggestions.length})</p>
      {suggestions.map(option => <div key={option.id} className="flex items-center justify-between gap-2">
        <span className="min-w-0 break-words text-sm" translate="no">{option.label}{option.suggested_by ? <span className="text-muted-foreground"> · {option.suggested_by}</span> : null}</span>
        <span className="flex shrink-0 gap-1">
          <Button type="button" size="sm" className="min-h-10 gap-1" disabled={busy} onClick={() => void review(option, true)}><Check aria-hidden="true" />ఆమోదించు</Button>
          <Button type="button" size="sm" variant="outline" className="min-h-10 gap-1" disabled={busy} onClick={() => void review(option, false)}><X aria-hidden="true" />వద్దు</Button>
        </span>
      </div>)}
    </div>}
  </div>;
}

import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, ChevronDown, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { SignedImg } from '@/components/SignedImg';
import { ContactActions } from '@/components/ContactActions';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { bellDateTime, tripDateLabel } from '@/lib/bell-details';
import { useMe } from '@/lib/session';

const KIND_LABEL: Record<string, string> = { post: 'ప్రకటన', vehicle: 'వాహనం', work: 'పని' };
type BellKey = `${string}:${string}`;
const keyOf = (row: { kind: string; id: string }): BellKey => `${row.kind}:${row.id}`;
type Pending = { mode: 'some'; keys: BellKey[] } | { mode: 'all' } | null;

/** Admin: a small box instead of a notice per bell; tapping it lists who rang (newest first), with select & delete. */
export function AdminBellNotifications() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<BellKey>>(new Set());
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);
  // The closed box only needs the count; the details are fetched after the admin taps it.
  const count = useQuery({
    queryKey: ['admin-recent-bells-count'],
    enabled: !!me?.isAdmin,
    refetchInterval: 60_000,
    queryFn: async () => {
      const r = await supabase.rpc('admin_recent_bells', { _limit: 100 });
      if (r.error) throw r.error;
      return (r.data ?? []).length;
    },
  });
  const { data = [], isPending, isError } = useQuery({
    queryKey: ['admin-recent-bells'],
    enabled: !!me?.isAdmin && open,
    refetchInterval: open && !busy ? 30_000 : false,
    queryFn: async () => {
      const r = await supabase.rpc('admin_recent_bells', { _limit: 300 });
      if (r.error) throw r.error;
      return r.data ?? [];
    },
  });
  if (!me?.isAdmin) return null;

  const visible = new Set(data.map(keyOf));
  const chosen = [...selected].filter(key => visible.has(key));
  const allChosen = data.length > 0 && chosen.length === data.length;
  const toggle = (key: BellKey, on: boolean) => setSelected(prev => {
    const next = new Set(prev);
    if (on) next.add(key); else next.delete(key);
    return next;
  });

  const confirmDelete = async () => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      const result = pending.mode === 'all'
        ? await supabase.rpc('admin_delete_all_bells')
        : await supabase.rpc('admin_delete_bells', { _items: pending.keys.map(key => { const [kind, rowId] = key.split(':'); return { kind, id: rowId }; }) });
      if (result.error) throw result.error;
      toast.success(`${result.data ?? 0} గంటలు డిలీట్ అయ్యాయి`);
      setSelected(new Set());
      setPending(null);
      await qc.invalidateQueries({ queryKey: ['admin-recent-bells'] });
      await qc.invalidateQueries({ queryKey: ['admin-recent-bells-count'] });
      await qc.invalidateQueries({ queryKey: ['admin-bell-board'] });
    } catch {
      toast.error('డిలీట్ కాలేదు. మళ్ళీ ప్రయత్నించండి');
    } finally { setBusy(false); }
  };

  const pendingCount = pending?.mode === 'some' ? pending.keys.length : data.length;

  return <section className="rounded-lg border">
    <button type="button" aria-expanded={open} aria-controls={`${id}-list`} onClick={() => setOpen(v => !v)} className="flex min-h-12 w-full items-center gap-2 p-3 text-left">
      <BellRing className="size-5 shrink-0 text-primary" aria-hidden />
      <span className="flex-1 font-bold">గంట కొట్టిన వారు</span>
      <span className="rounded-full bg-primary px-2.5 py-0.5 text-sm font-bold text-primary-foreground" aria-label={`${count.data ?? 0} మంది`}>{count.data === 100 ? '100+' : count.data ?? '…'}</span>
      <ChevronDown className={`size-5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
    </button>
    {open && <div id={`${id}-list`} className="flex flex-col gap-2 border-t p-3">
      {isPending && <p role="status">వస్తున్నాయి…</p>}
      {isError && <p role="alert">జాబితా రాలేదు; మళ్ళీ తెరవండి</p>}
      {!isPending && !isError && !data.length && <p>ఇంకా ఎవరూ గంట కొట్టలేదు</p>}

      {data.length > 0 && <div className="flex flex-wrap items-center gap-2 rounded-md border bg-background p-2">
        <label htmlFor={`${id}-all`} className="flex min-h-11 cursor-pointer items-center gap-2 pr-2 font-semibold">
          <Checkbox id={`${id}-all`} checked={allChosen ? true : chosen.length ? 'indeterminate' : false} disabled={busy}
            onCheckedChange={on => setSelected(on === true ? new Set(data.map(keyOf)) : new Set())} />
          Select All ({chosen.length}/{data.length})
        </label>
        <Button type="button" variant="outline" className="min-h-11 gap-2" disabled={busy || !chosen.length}
          onClick={() => setPending({ mode: 'some', keys: chosen })}>
          <Trash2 aria-hidden="true" />Delete Selected (ఎంచుకున్నవి డిలీట్ చేయండి)
        </Button>
        <Button type="button" variant="destructive" className="min-h-11 gap-2" disabled={busy}
          onClick={() => setPending({ mode: 'all' })}>
          <Trash2 aria-hidden="true" />🗑️ Delete All (అన్నీ డిలీట్ చేయండి)
        </Button>
      </div>}

      {data.map(row => {
        const key = keyOf(row);
        const digits = row.phone.replace(/\D/g, '').slice(-10);
        const name = row.full_name.trim() || digits || 'పేరు లేదు';
        const booked = tripDateLabel(row.trip_date);
        const checkboxId = `${id}-${row.kind}-${row.id}`;
        return <article key={key} className="flex flex-col gap-2 rounded-md border p-2">
          <div className="flex items-center gap-3">
          <Checkbox id={checkboxId} checked={selected.has(key)} disabled={busy} onCheckedChange={on => toggle(key, on === true)}
            aria-label={`${name} ఎంచుకోండి`} className="size-5" />
          {row.photo ? <SignedImg src={row.photo} alt="" className="size-12 shrink-0 rounded-full border-2 border-primary object-cover" /> : <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-primary text-xl font-bold text-primary-foreground">{(name[0] ?? '?').toUpperCase()}</span>}
          <span className="min-w-0 flex-1 break-words" translate="no">
            <span className="block font-bold leading-tight">{name}</span>
            {digits && digits !== name && <a href={`tel:+91${digits}`} className="block font-semibold underline">{digits}</a>}
            <span className="block text-sm">{KIND_LABEL[row.kind] ?? row.kind}{row.detail ? ` · ${row.detail}` : ''}</span>
            {booked && <span className="block text-sm font-bold text-primary">బుకింగ్ తేదీ: {booked}</span>}
            <span className="block text-xs text-muted-foreground">{bellDateTime(row.rang_at)}</span>
          </span>
          <Button type="button" variant="outline" size="icon" className="size-11 shrink-0" disabled={busy}
            aria-label={`${name} గంట డిలీట్ చేయండి`} onClick={() => setPending({ mode: 'some', keys: [key] })}>
            <Trash2 aria-hidden="true" />
          </Button>
          </div>
          <ContactActions peer={row.actor_id} phone={digits} name={name} />
        </article>;
      })}
    </div>}

    <AlertDialog open={pending !== null} onOpenChange={next => { if (!next && !busy) setPending(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{pending?.mode === 'all' ? 'గంట కొట్టిన వాళ్ల లిస్టు మొత్తం డిలీట్ చేయాలా?' : `${pendingCount} గంట(లు) డిలీట్ చేయాలా?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {pending?.mode === 'all' ? 'అన్ని విభాగాల గంటలు (వాహనం, పని, ప్రకటన) శాశ్వతంగా తొలగిపోతాయి. ఇది వెనక్కి తీసుకోలేరు.' : 'ఎంచుకున్న గంటలు శాశ్వతంగా తొలగిపోతాయి. ఇది వెనక్కి తీసుకోలేరు.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>వద్దు</AlertDialogCancel>
          <AlertDialogAction disabled={busy} onClick={event => { event.preventDefault(); void confirmDelete(); }}>
            {busy ? 'డిలీట్ చేస్తున్నాం…' : 'అవును, డిలీట్ చేయండి'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}

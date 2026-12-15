import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BellRing, ChevronDown } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { SignedImg } from '@/components/SignedImg';
import { bellDateTime, tripDateLabel } from '@/lib/bell-details';
import { useMe } from '@/lib/session';

const KIND_LABEL: Record<string, string> = { post: 'ప్రకటన', vehicle: 'వాహనం', work: 'పని' };

/** Admin: a small box instead of a notice per bell; tapping it lists who rang (newest first). */
export function AdminBellNotifications() {
  const { data: me } = useMe();
  const id = useId();
  const [open, setOpen] = useState(false);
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
    refetchInterval: open ? 30_000 : false,
    queryFn: async () => {
      const r = await supabase.rpc('admin_recent_bells', { _limit: 100 });
      if (r.error) throw r.error;
      return r.data ?? [];
    },
  });
  if (!me?.isAdmin) return null;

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
      {data.map(row => {
        const digits = row.phone.replace(/\D/g, '').slice(-10);
        const name = row.full_name.trim() || digits || 'పేరు లేదు';
        const booked = tripDateLabel(row.trip_date);
        return <article key={`${row.kind}-${row.id}`} className="flex items-center gap-3 rounded-md border p-2">
          {row.photo ? <SignedImg src={row.photo} alt="" className="size-12 shrink-0 rounded-full border-2 border-primary object-cover" /> : <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-primary text-xl font-bold text-primary-foreground">{(name[0] ?? '?').toUpperCase()}</span>}
          <span className="min-w-0 flex-1 break-words" translate="no">
            <span className="block font-bold leading-tight">{name}</span>
            {digits && digits !== name && <a href={`tel:+91${digits}`} className="block font-semibold underline">{digits}</a>}
            <span className="block text-sm">{KIND_LABEL[row.kind] ?? row.kind}{row.detail ? ` · ${row.detail}` : ''}</span>
            {booked && <span className="block text-sm font-bold text-primary">బుకింగ్ తేదీ: {booked}</span>}
            <span className="block text-xs text-muted-foreground">{bellDateTime(row.rang_at)}</span>
          </span>
        </article>;
      })}
    </div>}
  </section>;
}

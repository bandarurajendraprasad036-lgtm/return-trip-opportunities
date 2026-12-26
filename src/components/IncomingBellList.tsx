import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SignedImg } from '@/components/SignedImg';
import { useHydrated, useNavigate, useRouterState } from '@tanstack/react-router';
import { BellRing, MessageCircle, MessageSquare, Phone, Trash2, Video } from 'lucide-react';
import { startCall } from '@/components/CallManager';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { useMe } from '@/lib/session';
import { BELL_BOARD_REFRESH_MS } from '@/lib/bell-board-refresh';
import { displayBellArea, type BellBoardSection } from '@/lib/bell-board';
import { bellDateTime, tripDateLabel } from '@/lib/bell-details';

export function IncomingBellList({ section, post, hideEmpty = false }: { section: BellBoardSection; post?: string | undefined; hideEmpty?: boolean }) {
  const hydrated = useHydrated();
  const { data: me } = useMe();
  // Member pages are add-only; the admin deletes from the admin panel.
  const onAdminPage = useRouterState({ select: state => state.location.pathname }).startsWith('/admin');
  const nav = useNavigate();
  const qc = useQueryClient();
  const { data: rows = [], isPending, isError } = useQuery({
    queryKey: ['incoming-bells', me?.id, section, post], enabled: hydrated && (!!me || !!post),
    refetchInterval: BELL_BOARD_REFRESH_MS,
    queryFn: async () => {
      const times = await supabase.rpc('incoming_bell_times', { _section: section, ...(post ? { _post: post } : {}) });
      if (times.error) throw times.error;
      const withTime = <T extends { id: string; source: string }>(row: T) => ({ ...row, rang_at: times.data.find(time => time.id === row.id && time.source === row.source)?.rang_at ?? null });
      // The booked (future) trip date of the post, shown instead of the day someone rang.
      const withTripDate = async <T extends { post_id: string | null }>(list: T[]) => {
        const ids = [...new Set(list.map(row => row.post_id).filter((id): id is string => !!id))];
        if (!ids.length) return list.map(row => ({ ...row, trip_date: null as string | null }));
        const trips = await supabase.from('posts').select('id,trip_date').in('id', ids);
        const dates = new Map((trips.data ?? []).map(trip => [trip.id, trip.trip_date]));
        return list.map(row => ({ ...row, trip_date: (row.post_id && dates.get(row.post_id)) || null }));
      };
      if (post) {
        const result = await supabase.rpc('list_post_bell_contacts', { _post: post });
        if (result.error) throw result.error;
        return withTripDate(result.data.map(withTime));
      }
      const result = await supabase.rpc('my_incoming_bell_contacts', { _section: section });
      if (result.error) throw result.error;
      const hidden = await supabase.from('dashboard_dismissals').select('item_id,source').eq('kind', 'bell');
      if (hidden.error) throw hidden.error;
      return withTripDate(result.data.filter(row => !hidden.data.some(d => d.item_id === row.id && d.source === row.source)).map(row => withTime({ ...row, can_delete: true })));
    },
  });
  if (!hydrated || (!me && !post)) return null;
  if (hideEmpty && !isPending && !isError && !rows.length) return null;
  async function open(id: string, source: string, other: string, own: boolean) {
    if (!me) { toast.error('సంభాషణ కోసం మీ ఖాతాలోకి ప్రవేశించండి'); return; }
    if (!own) { await nav({ to: '/chat/$userId', params: { userId: other }, search: { post } }); return; }
    const result = await supabase.rpc('open_incoming_bell_chat', { _id: id, _source: source, _section: section });
    const pair = result.data?.[0];
    if (result.error || !pair) { toast.error('సంభాషణ తెరుచుకోలేదు. మళ్లీ ప్రయత్నించండి'); return; }
    await nav({ to: '/chat/$userId', params: { userId: pair.other_id }, search: { post: source === 'free' ? undefined : pair.post_id ?? undefined } });
  }
  async function videoCall(other: string) {
    const allowed = await supabase.rpc('can_call_member', { _other: other });
    if (allowed.data === true) startCall(other, true);
    else toast.info('యాప్‌లో వీడియో కాల్స్ ₹749 ప్లాన్‌లో ఉంటాయి. ముందు చాట్ తెరిచి మాట్లాడండి.');
  }
  // An empty list is noise for the owner; show the section only once someone has rung.
  if (!isPending && !isError && !rows.length) return null;
  return <section data-subscription-exempt className="space-y-3 border-y py-4" aria-label="మీ ప్రకటనకు గంట కొట్టిన వాళ్ళు">
    <h2 className="text-xl font-bold">{post && !rows.some(row => row.can_delete) ? 'ఈ ప్రకటనకు గంట కొట్టిన వాళ్ళు' : 'మీ ప్రకటనకు గంట కొట్టిన వాళ్ళు'}</h2>
    {isPending ? <p role="status">జాబితా వస్తోంది</p> : isError ? <p role="alert">జాబితా రాలేదు. మళ్లీ ప్రయత్నించండి</p> : !rows.length ? <p>మీ ప్రకటనకు ఇంకా ఎవరూ గంట కొట్టలేదు</p> : rows.map(row => {
      const digits = row.phone.replace(/\D/g, '').slice(-10);
      const name = row.full_name.trim() || digits || 'వివరాలు దాచారు';
      const canDial = digits.length === 10;
      const dateTime = bellDateTime(row.rang_at);
      const tripDate = tripDateLabel(row.trip_date);
      return <div key={`${row.source}-${row.id}`} className="flex min-h-20 w-full items-center gap-2 rounded-md border border-primary p-2">
        {row.photo ? <SignedImg src={row.photo} alt="" className="size-16 shrink-0 rounded-full border-2 border-primary object-cover" /> : <span aria-hidden className="flex size-16 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-primary text-3xl font-bold text-primary-foreground">{(name[0] ?? '?').toUpperCase()}</span>}
        <span className="min-w-0 flex-1 break-words" translate="no"><span className="block text-xl font-bold leading-tight">{name}</span>{digits && name !== digits && <span className="block text-lg font-semibold">{digits}</span>}<span className="block text-sm">{row.need} · {displayBellArea(section, row.area)}</span>{tripDate && <span className="block text-base font-bold text-primary">బుకింగ్ తేదీ · Booked for: <time dateTime={row.trip_date ?? undefined}>{tripDate}</time></span>}{dateTime ? <span className="block text-xs text-muted-foreground">గంట కొట్టిన సమయం: <time dateTime={row.rang_at ?? undefined}>{dateTime}</time></span> : <span className="block text-sm">గంట కొట్టిన సమయం అందుబాటులో లేదు</span>}</span>
        <div className="grid shrink-0 grid-cols-2 items-center gap-1 sm:flex">
          <Button size="icon" className="size-11 [&_svg]:size-6" aria-label={`${name} తో చాట్`} onClick={() => void open(row.id, row.source, row.other_id, row.can_delete)}><MessageCircle className="size-6" /></Button>
          {canDial ? <Button asChild size="icon" variant="outline" className="size-11 [&_svg]:size-6"><a href={`https://wa.me/91${digits}`} target="_blank" rel="noopener noreferrer" aria-label={`${name} కు వాట్సాప్ సందేశం`} title="వాట్సాప్ సందేశం"><MessageSquare className="size-6" /></a></Button> : <Button size="icon" variant="outline" className="size-11 [&_svg]:size-6" disabled aria-label="వాట్సాప్ కోసం నంబర్ లేదు"><MessageSquare className="size-6" /></Button>}
          <span role="img" aria-label="గంట కొట్టారు" className="flex size-11 items-center justify-center rounded-md border border-primary text-primary"><BellRing className="size-6" /></span>
          {canDial ? <Button asChild size="icon" variant="outline" className="size-11 [&_svg]:size-6"><a href={`tel:+91${digits}`} aria-label={`ఫోన్ ${digits}`}><Phone className="size-6" /></a></Button> : <Button size="icon" variant="outline" className="size-11 [&_svg]:size-6" disabled aria-label="ఫోన్ నంబర్ లేదు"><Phone className="size-6" /></Button>}
          {row.other_id && row.other_id !== me?.id && <Button size="icon" variant="outline" className="size-11 [&_svg]:size-6" aria-label={`${name} కు వీడియో కాల్`} title="వీడియో కాల్" onClick={() => void videoCall(row.other_id)}><Video className="size-6" /></Button>}
          {row.can_delete && me?.isAdmin && onAdminPage && <Button size="icon" variant="ghost" className="size-11" aria-label="గంట వివరాలు తొలగించండి" title="గంట వివరాలు తొలగించండి" onClick={async () => {
            if (!window.confirm('ఈ గంట వివరాలను మీ ఖాతా నుంచి తొలగించాలా?')) return;
            const r = await supabase.rpc('dismiss_incoming_bell', { _id: row.id, _source: row.source, _section: section, ...(post ? { _post: post } : {}) });
            if (r.error) { toast.error('తొలగించలేకపోయాం'); return; }
            await qc.invalidateQueries({ queryKey: ['incoming-bells'] });
          }}><Trash2 /></Button>}
        </div>
      </div>;
    })}
  </section>;
}

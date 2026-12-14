import { useEffect, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { BellOff, BellRing, ChevronRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PrivateBellDisplay } from '@/components/PrivateBellDisplay';
import { supabase } from '@/integrations/supabase/client';
import { bellBoardSection } from '@/lib/bell-board';
import { tripDateLabel } from '@/lib/bell-details';
import { startMatchedRing, stopMatchedRing, type RingStart } from '@/lib/bell-ringtone';

export type MatchedBellNotice = { id: string; body: string; postId?: string | undefined; section?: string | null | undefined };

/**
 * Top-of-screen banner for a vehicle bell that matched the opposite driver. It rings continuously until the
 * driver taps it (stop, mark read, open the bell board for that trip), presses Stop Ring, or dismisses it.
 */
export function MatchedBellBanner({ notice, userId, ring, onClose }: { notice: MatchedBellNotice; userId: string; ring: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const bannerRef = useRef<HTMLDivElement>(null);
  const stoppedRef = useRef(false);
  const [ringState, setRingState] = useState<RingStart | 'stopped'>(ring ? 'blocked' : 'silent');

  const trip = useQuery({
    queryKey: ['matched-bell-trip', notice.postId],
    enabled: !!notice.postId,
    queryFn: async () => {
      const { data } = await supabase.from('posts').select('trip_date').eq('id', notice.postId!).maybeSingle();
      return data?.trip_date ?? null;
    },
  });

  useEffect(() => {
    if (!ring) return;
    let active = true;
    const retry = (event: Event) => {
      if (stoppedRef.current || bannerRef.current?.contains(event.target as Node)) return;
      tryRing();
    };
    const unlisten = () => {
      window.removeEventListener('pointerdown', retry);
      window.removeEventListener('keydown', retry);
    };
    stoppedRef.current = false;
    const tryRing = () => void startMatchedRing().then(state => {
      if (!active || stoppedRef.current) { stopMatchedRing(); return; }
      setRingState(state);
      if (state !== 'blocked') unlisten();
    });
    // Autoplay can be refused until the person touches the page; retry on their first touch outside the banner.
    window.addEventListener('pointerdown', retry);
    window.addEventListener('keydown', retry);
    tryRing();
    return () => { active = false; unlisten(); stopMatchedRing(); };
  }, [ring, notice.id]);

  const markRead = () => { void supabase.from('notifications').update({ is_read: true }).eq('id', notice.id).eq('user_id', userId); };

  const stopRing = () => { stoppedRef.current = true; stopMatchedRing(); setRingState('stopped'); };

  const close = () => { stopRing(); markRead(); onClose(); };

  const openBoard = () => {
    close();
    void navigate({ to: '/bell-board', search: { section: bellBoardSection(notice.section), post: notice.postId } });
  };

  const tripDate = tripDateLabel(trip.data);
  const ringing = ringState === 'ringing';

  return <div ref={bannerRef} role="alertdialog" aria-labelledby={`matched-bell-${notice.id}`} aria-describedby={`matched-bell-${notice.id}-body`}
    onClick={openBoard}
    className="fixed inset-x-0 top-0 z-[60] flex cursor-pointer justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
    <div className="flex w-full max-w-lg flex-col gap-3 rounded-xl border-2 border-gold bg-card p-4 text-card-foreground shadow-card">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-gold text-royal">
          <BellRing className={ringing ? 'bell-ring-loop size-6' : 'size-6'} aria-hidden="true" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <p id={`matched-bell-${notice.id}`} className="text-base font-bold leading-tight text-gold">గంట సరిపోయింది · Bell matched</p>
          <p className="text-xs text-muted-foreground">{ringing ? 'మోగుతోంది · Ringing' : ringState === 'stopped' ? 'ఆపారు · Ring stopped' : 'స్క్రీన్ నోటీసు · Screen notice'}</p>
        </div>
        <Button type="button" variant="ghost" size="icon" aria-label="మూసివేయండి · Dismiss" onClick={event => { event.stopPropagation(); close(); }}><X /></Button>
      </div>
      <div className="flex items-center gap-3">
        <PrivateBellDisplay />
        <div id={`matched-bell-${notice.id}-body`} className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p translate="no" className="line-clamp-2 break-words text-sm font-bold leading-relaxed">{notice.body}</p>
          {tripDate && <p className="text-sm text-muted-foreground">ప్రయాణ తేదీ · Trip date: <span translate="no">{tripDate}</span></p>}
        </div>
      </div>
      {ringState === 'blocked' && <p role="status" className="text-sm leading-relaxed text-muted-foreground">శబ్దం కోసం స్క్రీన్ ఎక్కడైనా తాకండి · Tap anywhere on the screen to hear the ring</p>}
      <div className="flex flex-wrap gap-2">
        {(ringing || ringState === 'blocked') && <Button type="button" variant="outline" className="min-h-11 flex-1" onClick={event => { event.stopPropagation(); stopRing(); }}>
          <BellOff aria-hidden="true" />రింగ్ ఆపండి · Stop Ring
        </Button>}
        <Button type="button" className="min-h-11 flex-1" onClick={event => { event.stopPropagation(); openBoard(); }}>
          గంట జాబితా చూడండి<ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  </div>;
}

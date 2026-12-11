import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LocateFixed, Navigation, Square } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { RouteMapView, formatTravelTime, useRoute } from '@/components/RouteMap';
import { movedMeters } from '@/lib/current-area';

const SEND_EVERY_MS = 20_000;
const HEARTBEAT_MS = 60_000;
const SEND_AFTER_METERS = 50;
const FRESH_MS = 10 * 60_000;
const STOPPED_NOTICE_MS = 5 * 60_000;

type LiveRow = { post_id: string; driver_id: string; latitude: number; longitude: number; active: boolean; updated_at: string; moved_at: string };

const LIVE_KEY = ['live-locations'] as const;
const liveKey = (_postId: string) => LIVE_KEY;

/**
 * One shared query for every card. The database policy returns only rows this user may see:
 * their own vehicle, vehicles they contacted, or everything for admins.
 */
export function useLiveLocation(postId: string, enabled: boolean) {
  return useQuery({
    queryKey: LIVE_KEY,
    enabled,
    refetchInterval: 15_000,
    queryFn: async (): Promise<LiveRow[]> => {
      const since = new Date(Date.now() - FRESH_MS).toISOString();
      const { data, error } = await supabase.from('post_live_locations').select('post_id,driver_id,latitude,longitude,active,updated_at,moved_at').eq('active', true).gt('updated_at', since).limit(200);
      if (error) return [];
      return data ?? [];
    },
    select: rows => rows.find(row => row.post_id === postId) ?? null,
  });
}

function minutesSince(iso: string) {
  return Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
}

/** Owner shares the phone's position while this screen stays open (browsers stop GPS in the background). */
export function LiveShareButton({ postId }: { postId: string }) {
  const qc = useQueryClient();
  const [sharing, setSharing] = useState(false);
  const watch = useRef<number | null>(null);
  const last = useRef<{ at: number; latitude: number; longitude: number } | null>(null);

  const heartbeat = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopWatch = () => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
    if (heartbeat.current !== null) clearInterval(heartbeat.current);
    heartbeat.current = null;
  };
  useEffect(() => stopWatch, []);

  const send = async (latitude: number, longitude: number) => {
    const { data: auth } = await supabase.auth.getUser();
    const driver = auth.user?.id;
    if (!driver) return;
    const { error } = await supabase.from('post_live_locations').upsert({ post_id: postId, driver_id: driver, latitude, longitude, active: true }, { onConflict: 'post_id' });
    if (error) { toast.error('లొకేషన్ పంపలేకపోయాం'); return; }
    void qc.invalidateQueries({ queryKey: liveKey(postId) });
  };

  const start = () => {
    if (!navigator.geolocation) { toast.error('ఈ ఫోన్‌లో లొకేషన్ అందుబాటులో లేదు'); return; }
    setSharing(true);
    last.current = null;
    watch.current = navigator.geolocation.watchPosition(position => {
      const point = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      const previous = last.current;
      const due = !previous || Date.now() - previous.at >= SEND_EVERY_MS || movedMeters(previous, point) >= SEND_AFTER_METERS;
      if (!due) return;
      last.current = { at: Date.now(), ...point };
      void send(point.latitude, point.longitude);
    }, error => {
      toast.error(error.code === error.PERMISSION_DENIED ? 'లొకేషన్ అనుమతి ఇవ్వండి' : 'లొకేషన్ రాలేదు');
      stopWatch();
      setSharing(false);
    }, { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 });
    // A parked phone may stop reporting GPS; resending keeps the trip "live" so stop alerts can fire.
    heartbeat.current = setInterval(() => {
      const known = last.current;
      if (!known || Date.now() - known.at < HEARTBEAT_MS) return;
      last.current = { ...known, at: Date.now() };
      void send(known.latitude, known.longitude);
    }, HEARTBEAT_MS);
  };

  const stop = async () => {
    stopWatch();
    setSharing(false);
    await supabase.from('post_live_locations').update({ active: false }).eq('post_id', postId);
    void qc.invalidateQueries({ queryKey: liveKey(postId) });
  };

  return sharing ? (
    <div className="flex flex-col gap-1 rounded-lg border border-primary p-2">
      <p role="status" className="text-sm font-semibold">లైవ్ లొకేషన్ షేర్ అవుతోంది. ప్రయాణం పూర్తయ్యే వరకు ఈ పేజీ తెరిచి ఉంచండి.</p>
      <Button type="button" variant="outline" onClick={() => void stop()}><Square aria-hidden="true" />షేర్ ఆపండి</Button>
    </div>
  ) : (
    <Button type="button" variant="outline" className="h-auto min-h-11 w-full whitespace-normal" onClick={start}>
      <Navigation aria-hidden="true" />బయలుదేరాను · లైవ్ లొకేషన్ షేర్ చేయండి
    </Button>
  );
}

/** Live position, remaining distance and time to the destination, and a stopped warning. */
export function LiveTrackButton({ postId, to, meId }: { postId: string; to: string | null | undefined; meId?: string | undefined }) {
  const [open, setOpen] = useState(false);
  const { data: live } = useLiveLocation(postId, !!meId);
  const fresh = !!live?.active && Date.now() - new Date(live.updated_at).getTime() < FRESH_MS;
  const destination = to?.trim() ?? '';
  const point = live ? { latitude: live.latitude, longitude: live.longitude } : null;
  const { data: remaining, isPending } = useRoute('ప్రస్తుత స్థానం', destination || 'గమ్యం', open && fresh && !!point, { from: point, postId });
  if (!fresh || !live) return null;
  const stoppedFor = minutesSince(live.moved_at);

  return (
    <>
      <Button type="button" className="h-auto min-h-11 w-full whitespace-normal" onClick={() => setOpen(true)}>
        <LocateFixed aria-hidden="true" />లైవ్ ట్రాకింగ్ చూడండి
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto">
          <DialogTitle>వాహనం ఇప్పుడు ఎక్కడ ఉంది</DialogTitle>
          <DialogDescription>చివరి అప్‌డేట్: {minutesSince(live.updated_at)} నిమిషాల క్రితం</DialogDescription>
          {Date.now() - new Date(live.moved_at).getTime() >= STOPPED_NOTICE_MS && <p role="alert" className="font-semibold text-destructive">వాహనం {stoppedFor} నిమిషాలుగా ఆగి ఉంది</p>}
          {isPending && <p>రూట్ వస్తోంది…</p>}
          {remaining && (
            <div className="flex flex-col gap-3">
              <p className="text-base font-semibold">గమ్యానికి ఇంకా: <span translate="no">{remaining.km} KM</span> · {formatTravelTime(remaining.minutes)}</p>
              <RouteMapView route={remaining} fromLabel="వాహనం ఇక్కడ ఉంది" />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

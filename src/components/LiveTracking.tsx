import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LocateFixed, Navigation, Square } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { RouteMapView, formatTravelTime, useRoute } from '@/components/RouteMap';
import { movedMeters } from '@/lib/current-area';
import { safeLocal } from '@/lib/safe-storage';
import { useMe } from '@/lib/session';

const SEND_EVERY_MS = 20_000;
const HEARTBEAT_MS = 60_000;
const SEND_AFTER_METERS = 50;
const FRESH_MS = 10 * 60_000;
const STOPPED_NOTICE_MS = 5 * 60_000;
/** A remembered trip older than this is not resumed after a reload. */
const RESUME_MS = 12 * 60 * 60_000;
const SHARE_KEY = 'gayatri-live-share';
const SENT_EVENT = 'gayatri-live-sent';

type LiveRow = { post_id: string; driver_id: string; latitude: number; longitude: number; active: boolean; updated_at: string; moved_at: string };

const LIVE_KEY = ['live-locations'] as const;

/**
 * One shared query for every card. The database policy returns only rows this user may see:
 * their own vehicle, vehicles they contacted from a post or booked through the Bell Board, or everything for admins.
 */
function useLiveRows(enabled: boolean) {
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
  });
}

export function useLiveLocation(postId: string, enabled: boolean) {
  const { data, ...rest } = useLiveRows(enabled);
  return { ...rest, data: data?.find(row => row.post_id === postId) ?? null };
}

const isFresh = (row: LiveRow | null | undefined): row is LiveRow => !!row?.active && Date.now() - new Date(row.updated_at).getTime() < FRESH_MS;

function minutesSince(iso: string) {
  return Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
}

/* ---------- Driver side: one app-wide sharer, so changing pages or reloading does not stop the trip ---------- */

type ShareState = { postId: string | null };
let shareState: ShareState = { postId: null };
const shareListeners = new Set<() => void>();
let watchId: number | null = null;
let heartbeat: ReturnType<typeof setInterval> | null = null;
let lastSent: { at: number; latitude: number; longitude: number } | null = null;
let firstSend = false;
let wakeLock: { release: () => Promise<void> } | null = null;

function setShare(next: ShareState) {
  shareState = next;
  try {
    if (next.postId) safeLocal.setItem(SHARE_KEY, JSON.stringify({ postId: next.postId, at: Date.now() }));
    else safeLocal.removeItem(SHARE_KEY);
  } catch { /* Resume after reload is optional. */ }
  shareListeners.forEach(listener => listener());
}

export function useLiveShare() {
  return useSyncExternalStore(cb => { shareListeners.add(cb); return () => shareListeners.delete(cb); }, () => shareState, () => shareState);
}

/** Keeps the screen on while sharing: most phones pause GPS for a web page once the screen sleeps. */
async function holdScreen() {
  const nav = navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> } };
  if (!nav.wakeLock || wakeLock || document.visibilityState !== 'visible') return;
  try { wakeLock = await nav.wakeLock.request('screen'); } catch { wakeLock = null; }
}
function releaseScreen() {
  void wakeLock?.release().catch(() => {});
  wakeLock = null;
}

function clearWatch() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  if (heartbeat !== null) clearInterval(heartbeat);
  heartbeat = null;
}

async function sendPoint(postId: string, latitude: number, longitude: number) {
  const { data: auth } = await supabase.auth.getUser();
  const driver = auth.user?.id;
  if (!driver) return;
  if (firstSend) {
    const { error } = await supabase.from('post_live_locations').upsert({ post_id: postId, driver_id: driver, latitude, longitude, active: true }, { onConflict: 'post_id' });
    if (error) { toast.error('లొకేషన్ పంపలేకపోయాం'); return; }
    firstSend = false;
  } else {
    // Updating only an active trip: when the server ended it at the destination, nothing comes back and sharing stops.
    const { data, error } = await supabase.from('post_live_locations').update({ latitude, longitude }).eq('post_id', postId).eq('active', true).select('post_id');
    if (error) { toast.error('లొకేషన్ పంపలేకపోయాం'); return; }
    if (!data?.length) {
      stopLiveShare(false);
      toast.success('వాహనం గమ్యం చేరింది. లైవ్ ట్రాకింగ్ ఆటోమేటిక్‌గా ఆగిపోయింది');
      return;
    }
  }
  window.dispatchEvent(new Event(SENT_EVENT));
}

function watchGps(postId: string) {
  clearWatch();
  void holdScreen();
  watchId = navigator.geolocation.watchPosition(position => {
    const point = { latitude: position.coords.latitude, longitude: position.coords.longitude };
    const previous = lastSent;
    const due = !previous || Date.now() - previous.at >= SEND_EVERY_MS || movedMeters(previous, point) >= SEND_AFTER_METERS;
    if (!due) return;
    lastSent = { at: Date.now(), ...point };
    void sendPoint(postId, point.latitude, point.longitude);
  }, error => {
    if (error.code === error.PERMISSION_DENIED) {
      toast.error('లొకేషన్ అనుమతి ఇవ్వండి');
      stopLiveShare(false);
    }
    // Timeouts and lost signal are retried by the watch itself; the heartbeat keeps the trip alive meanwhile.
  }, { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 });
  // A parked phone may stop reporting GPS; resending keeps the trip "live" so stop alerts can fire.
  heartbeat = setInterval(() => {
    const known = lastSent;
    if (!known || Date.now() - known.at < HEARTBEAT_MS) return;
    lastSent = { ...known, at: Date.now() };
    void sendPoint(postId, known.latitude, known.longitude);
  }, HEARTBEAT_MS);
}

export function startLiveShare(postId: string) {
  if (!navigator.geolocation) { toast.error('ఈ ఫోన్‌లో లొకేషన్ అందుబాటులో లేదు'); return; }
  lastSent = null;
  firstSend = true;
  setShare({ postId });
  watchGps(postId);
}

export function stopLiveShare(markEnded = true) {
  const postId = shareState.postId;
  clearWatch();
  releaseScreen();
  lastSent = null;
  setShare({ postId: null });
  if (markEnded && postId) void supabase.from('post_live_locations').update({ active: false }).eq('post_id', postId).then(() => window.dispatchEvent(new Event(SENT_EVENT)));
}

/**
 * Mounted once for signed-in members. Resumes a trip after a reload (when location is already allowed), re-takes
 * GPS and the screen lock when the phone returns to the app, and keeps a stop button on every page while sharing.
 */
export function LiveShareKeeper() {
  const qc = useQueryClient();
  const { postId } = useLiveShare();

  useEffect(() => {
    const refresh = () => void qc.invalidateQueries({ queryKey: LIVE_KEY });
    window.addEventListener(SENT_EVENT, refresh);
    return () => window.removeEventListener(SENT_EVENT, refresh);
  }, [qc]);

  useEffect(() => {
    if (shareState.postId || !navigator.geolocation) return;
    let saved: { postId?: unknown; at?: unknown } | null = null;
    try { saved = JSON.parse(safeLocal.getItem(SHARE_KEY) ?? 'null'); } catch { saved = null; }
    if (typeof saved?.postId !== 'string' || typeof saved.at !== 'number' || Date.now() - saved.at > RESUME_MS) return;
    const resumeId = saved.postId;
    void (navigator.permissions?.query({ name: 'geolocation' as PermissionName }) ?? Promise.resolve(null)).then(permission => {
      if (permission?.state !== 'granted') { setShare({ postId: null }); return; }
      lastSent = null;
      firstSend = false;
      shareState = { postId: resumeId };
      shareListeners.forEach(listener => listener());
      watchGps(resumeId);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!postId) return;
    const onVisible = () => { if (document.visibilityState === 'visible' && shareState.postId) watchGps(shareState.postId); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [postId]);

  if (!postId) return null;
  return (
    <aside role="status" className="fixed inset-x-3 bottom-3 z-50 flex items-center gap-2 rounded-xl border border-primary bg-card p-2 shadow-card">
      <Navigation className="size-5 shrink-0 text-primary" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-sm font-semibold leading-snug">లైవ్ లొకేషన్ షేర్ అవుతోంది · యాప్ తెరిచి ఉంచండి</p>
      <Button type="button" size="sm" variant="outline" onClick={() => stopLiveShare()}><Square aria-hidden="true" />ఆపండి</Button>
    </aside>
  );
}

/** Owner shares the phone's position; it keeps going across pages until stopped or the destination is reached. */
export function LiveShareButton({ postId }: { postId: string }) {
  const { postId: sharing } = useLiveShare();
  if (sharing === postId) return (
    <div className="flex flex-col gap-1 rounded-lg border border-primary p-2">
      <p role="status" className="text-sm font-semibold">లైవ్ లొకేషన్ షేర్ అవుతోంది. గమ్యం చేరగానే ఆటోమేటిక్‌గా ఆగుతుంది. ప్రయాణంలో యాప్ తెరిచి ఉంచండి.</p>
      <Button type="button" variant="outline" onClick={() => stopLiveShare()}><Square aria-hidden="true" />షేర్ ఆపండి</Button>
    </div>
  );
  return (
    <Button type="button" variant="outline" className="h-auto min-h-11 w-full whitespace-normal" disabled={!!sharing} onClick={() => startLiveShare(postId)}>
      <Navigation aria-hidden="true" />బయలుదేరాను · లైవ్ లొకేషన్ షేర్ చేయండి
    </Button>
  );
}

/* ---------- Customer side ---------- */

/** The drop point this member should see: their own Bell Board destination, else the post's. */
function useTripDestination(postId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['trip-destination', postId],
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_trip_destination', { _post: postId });
      if (error) return null;
      const row = data?.[0];
      return row ? { place: row.to_place?.trim() ?? '', point: row.to_lat != null && row.to_lng != null ? { latitude: row.to_lat, longitude: row.to_lng } : null } : null;
    },
  });
}

/** Map, remaining KM and time, last update and a stopped warning for one live trip. */
export function LiveTrackPanel({ postId, to, enabled = true }: { postId: string; to?: string | null | undefined; enabled?: boolean }) {
  const { data: live, isPending: liveLoading } = useLiveLocation(postId, enabled);
  const fresh = isFresh(live);
  const { data: destination } = useTripDestination(postId, enabled && fresh);
  const place = destination?.place || to?.trim() || '';
  const point = live ? { latitude: live.latitude, longitude: live.longitude } : null;
  const { data: remaining, isPending } = useRoute('ప్రస్తుత స్థానం', place || 'గమ్యం', enabled && fresh && !!point, { from: point, to: destination?.point ?? null, postId });

  if (liveLoading) return <p role="status">లైవ్ లొకేషన్ వస్తోంది…</p>;
  if (!fresh) return <p role="status" className="font-semibold">ఈ వాహనం ఇప్పుడు లైవ్ లొకేషన్ షేర్ చేయడం లేదు. ట్రిప్ పూర్తయి ఉండవచ్చు లేదా ఇంకా బయలుదేరలేదు.</p>;
  const stoppedFor = minutesSince(live.moved_at);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">చివరి అప్‌డేట్: {minutesSince(live.updated_at)} నిమిషాల క్రితం</p>
      {Date.now() - new Date(live.moved_at).getTime() >= STOPPED_NOTICE_MS && <p role="alert" className="font-semibold text-destructive">వాహనం {stoppedFor} నిమిషాలుగా ఆగి ఉంది</p>}
      {isPending && <p>రూట్ వస్తోంది…</p>}
      {remaining && (
        <>
          <p className="text-base font-semibold">గమ్యానికి ఇంకా: <span translate="no">{remaining.km} KM</span> · {formatTravelTime(remaining.minutes)}</p>
          <RouteMapView route={remaining} fromLabel="వాహనం ఇక్కడ ఉంది" />
        </>
      )}
    </div>
  );
}

/** "Track live" on a vehicle post card while its owner is sharing. */
export function LiveTrackButton({ postId, to, meId }: { postId: string; to: string | null | undefined; meId?: string | undefined }) {
  const [open, setOpen] = useState(false);
  const { data: live } = useLiveLocation(postId, !!meId);
  if (!isFresh(live)) return null;
  return (
    <>
      <Button type="button" className="h-auto min-h-11 w-full whitespace-normal" onClick={() => setOpen(true)}>
        <LocateFixed aria-hidden="true" />లైవ్ ట్రాకింగ్ చూడండి
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto">
          <DialogTitle>వాహనం ఇప్పుడు ఎక్కడ ఉంది</DialogTitle>
          <DialogDescription className="sr-only">వాహనం లైవ్ లొకేషన్, గమ్యానికి మిగిలిన దూరం మరియు సమయం</DialogDescription>
          {open && <LiveTrackPanel postId={postId} to={to} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * "Track live" next to a person (bell lists, chat): shown only while that person is sharing a trip this member may
 * see (booked from a post card or through the Bell Board). The database decides who may see it.
 */
export function PeerTripLink({ peerId, className }: { peerId: string | null | undefined; className?: string }) {
  const { data: me } = useMe();
  const { data } = useLiveRows(!!me && !!peerId && me.id !== peerId);
  const trip = data?.find(row => row.driver_id === peerId && isFresh(row));
  if (!trip) return null;
  return (
    <Button asChild className={className ?? 'h-auto min-h-11 w-full whitespace-normal'}>
      <Link to="/track/$postId" params={{ postId: trip.post_id }}><LocateFixed aria-hidden="true" />లైవ్ ట్రాకింగ్ చూడండి</Link>
    </Button>
  );
}

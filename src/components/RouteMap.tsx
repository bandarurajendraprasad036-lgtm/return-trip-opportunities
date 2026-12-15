import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Map as MapIcon } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { RoutePoint, RouteResult } from '@/lib/route.functions';

export function formatTravelTime(minutes: number) {
  if (minutes < 60) return `${minutes} నిమిషాలు`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} గంటలు ${rest} నిమిషాలు` : `${hours} గంటలు`;
}

export function useRoute(from: string, to: string, enabled: boolean, points?: { from?: RoutePoint | null; to?: RoutePoint | null; postId?: string }) {
  return useQuery({
    queryKey: ['route', from, to, points?.postId, points?.from?.latitude, points?.from?.longitude, points?.to?.latitude, points?.to?.longitude],
    enabled: enabled && !!from.trim() && !!to.trim(),
    staleTime: 24 * 60 * 60_000,
    retry: 1,
    queryFn: async () => {
      const [{ getRoute }, { placePoint }] = await Promise.all([import('@/lib/route.functions'), import('@/lib/place-points')]);
      // Our own town points, used by the server only after explicit points and a post's saved points.
      const [fromHint, toHint] = await Promise.all([points?.from ? null : placePoint(from), points?.to ? null : placePoint(to)]);
      return getRoute({ data: { from, to, fromPoint: points?.from ?? null, toPoint: points?.to ?? null, fromHint, toHint, postId: points?.postId ?? null } });
    },
  });
}

/** Leaflet touches window, so it is loaded only in the browser once the route is known. */
export function RouteMapView({ route, fromLabel = 'బయలుదేరే చోటు', notes = [] }: { route: RouteResult; fromLabel?: string; notes?: readonly string[] }) {
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let map: { remove: () => void } | null = null;
    let observer: ResizeObserver | undefined;
    let cancelled = false;
    void import('leaflet').then(({ default: L }) => {
      if (cancelled || !container.current) return;
      const instance = L.map(container.current, { zoomControl: true, attributionControl: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; OpenStreetMap' }).addTo(instance);
      const line = route.line.length ? route.line : [[route.from.latitude, route.from.longitude], [route.to.latitude, route.to.longitude]] as [number, number][];
      const path = L.polyline(line, { color: '#f5b800', weight: 5 }).addTo(instance);
      L.circleMarker([route.from.latitude, route.from.longitude], { radius: 8, color: '#16a34a', fillOpacity: 1 }).addTo(instance).bindTooltip(fromLabel, { permanent: fromLabel !== 'బయలుదేరే చోటు' });
      L.circleMarker([route.to.latitude, route.to.longitude], { radius: 8, color: '#dc2626', fillOpacity: 1 }).addTo(instance).bindTooltip('గమ్యం');
      const fit = () => { instance.invalidateSize(); instance.fitBounds(path.getBounds(), { padding: [24, 24] }); };
      fit();
      // Inside a dialog the box is still animating open (zero size) when Leaflet starts,
      // which leaves grey tiles; re-measure whenever the box size settles or changes.
      observer = new ResizeObserver(() => fit());
      observer.observe(container.current);
      window.setTimeout(fit, 300);
      map = instance;
    }).catch(() => setFailed(true));
    return () => { cancelled = true; observer?.disconnect(); map?.remove(); };
  }, [route, fromLabel]);

  return failed
    ? <p role="alert" className="text-sm">మ్యాప్ రాలేదు; దూరం, సమయం పైన ఉన్నాయి</p>
    : <div className="flex flex-col gap-1">
        {notes.length > 0 && <ul translate="no" aria-label="దగ్గరి రిటర్న్ వాహనాల దూరం" className="flex flex-col gap-0.5 rounded-md border-2 border-primary bg-card px-2 py-1 text-sm font-bold leading-relaxed">
          {notes.map(note => <li key={note}>{note}</li>)}
        </ul>}
        <div ref={container} className="h-64 w-full overflow-hidden rounded-lg border" role="img" aria-label="రూట్ మ్యాప్" />
        <p className="text-xs text-muted-foreground">గమనిక: కొన్ని మొబైల్స్‌లో maps రాకపోవచ్చు; దూరం, సమయం పైన ఉన్నాయి.</p>
      </div>;
}

export function RouteSummary({ route }: { route: RouteResult }) {
  return (
    <p className="text-base font-semibold">
      దూరం: <span translate="no">{route.km} KM</span> · ప్రయాణ సమయం: {formatTravelTime(route.minutes)}
    </p>
  );
}

export function RouteMapButton({ from, to, postId }: { from: string | null | undefined; to: string | null | undefined; postId?: string }) {
  const [open, setOpen] = useState(false);
  const origin = from?.trim() ?? '';
  const destination = to?.trim() ?? '';
  const { data: route, isPending, isError } = useRoute(origin, destination, open, postId ? { postId } : undefined);
  if (!origin || !destination) return null;

  return (
    <>
      <Button type="button" variant="outline" className="h-auto min-h-11 w-full whitespace-normal" onClick={() => setOpen(true)}>
        <MapIcon aria-hidden="true" />రూట్ మ్యాప్ · దూరం · సమయం
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto">
          <DialogTitle className="text-balance"><span translate="no">{origin} → {destination}</span></DialogTitle>
          <DialogDescription>ఉచిత OpenStreetMap రోడ్ రూట్</DialogDescription>
          {isPending && <p>రూట్ వస్తోంది…</p>}
          {isError && <p role="alert">రూట్ రాలేదు; కొద్దిసేపటి తర్వాత ప్రయత్నించండి</p>}
          {!isPending && !isError && !route && <p role="alert">ఈ ఊర్ల రోడ్ రూట్ దొరకలేదు</p>}
          {route && <div className="flex flex-col gap-3"><RouteSummary route={route} /><RouteMapView route={route} /></div>}
        </DialogContent>
      </Dialog>
    </>
  );
}

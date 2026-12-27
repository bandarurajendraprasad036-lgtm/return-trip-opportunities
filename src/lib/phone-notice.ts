import { trackPath } from '@/lib/live-trip';

export function phoneNoticeData(notice: { id: string; vehicle_bell?: boolean; message?: string; community_ask?: string | null; community_ready?: string | null; live_trip?: string | null }, route?: { from_place: string | null; to_place: string | null } | null) {
  // Community requests, "3 numbers found" and trip notices carry no private details, so their own text goes on the phone.
  const ownText = notice.community_ask || notice.community_ready || notice.live_trip ? notice.message : undefined;
  const routeText = ownText ?? (route ? `${route.from_place?.trim() || '…'} → ${route.to_place?.trim() || '…'}` : notice.vehicle_bell ? notice.message : undefined);
  // A trip notice opens its live tracking map straight away.
  const path = notice.live_trip ? trackPath(notice.live_trip) : '/notifications';
  return { id: notice.id, body: routeText || 'గాయత్రి వన్‌లో కొత్త నోటిఫికేషన్ ఉంది', path };
}

import { trackPath } from '@/lib/live-trip';
import { MEMBER_CHAT_PATH, adminChatPath } from '@/lib/org-chat-help';

export function phoneNoticeData(notice: { id: string; admin_bell?: boolean; org_chat_member?: string | null; vehicle_bell?: boolean; message?: string; community_ask?: string | null; community_ready?: string | null; live_trip?: string | null }, route?: { from_place: string | null; to_place: string | null } | null) {
  // Community requests, "3 numbers found" and trip notices carry no private details, so their own text goes on the phone.
  const ownText = notice.community_ask || notice.community_ready || notice.live_trip ? notice.message : undefined;
  const routeText = ownText ?? (route ? `${route.from_place?.trim() || '…'} → ${route.to_place?.trim() || '…'}` : notice.vehicle_bell ? notice.message : undefined);
  // A trip notice opens its live tracking map straight away.
  // A "మా సంస్థతో చాట్" bell opens that member's chat for the admin, and the member's own chat window for a reply notice.
  const path = notice.live_trip ? trackPath(notice.live_trip)
    : notice.org_chat_member ? (notice.admin_bell ? adminChatPath(notice.org_chat_member) : MEMBER_CHAT_PATH)
    : '/notifications';
  return { id: notice.id, body: routeText || 'గాయత్రి వన్‌లో కొత్త నోటిఫికేషన్ ఉంది', path };
}

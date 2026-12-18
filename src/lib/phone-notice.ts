export function phoneNoticeData(notice: { id: string; vehicle_bell?: boolean; message?: string; community_ask?: string | null; community_ready?: string | null }, route?: { from_place: string | null; to_place: string | null } | null) {
  // Community requests and "3 numbers found" carry no private details, so their own text goes on the phone.
  const communityText = notice.community_ask || notice.community_ready ? notice.message : undefined;
  const routeText = communityText ?? (route ? `${route.from_place?.trim() || '…'} → ${route.to_place?.trim() || '…'}` : notice.vehicle_bell ? notice.message : undefined);
  return { id: notice.id, body: routeText || 'గాయత్రి వన్‌లో కొత్త నోటిఫికేషన్ ఉంది', path: '/notifications' };
}

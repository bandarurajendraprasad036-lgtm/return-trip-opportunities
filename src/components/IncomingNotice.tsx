import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { BellRing, X } from "lucide-react";
import { BellLiveBadge } from '@/components/BellLiveBadge';
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { playBell, stopBell } from '@/lib/bell';
import { useBellSound } from '@/lib/use-bell-sound';
import { pushPolicy } from '@/lib/push-rules';
import { PrivateBellDisplay } from '@/components/PrivateBellDisplay';
import { listenForegroundPush } from '@/lib/firebase-push';
import { screenNoticeAllowed } from '@/lib/screen-notice-rules';
import { BELL_BOARD_REFRESH_MS } from '@/lib/bell-board-refresh';
import { readCommunicationChoices } from '@/lib/dashboard-communications';
import { MatchedBellBanner } from '@/components/MatchedBellBanner';
import { MEMBER_CHAT_PATH } from '@/lib/org-chat-help';

type NoticeRow = { admin_bell?: unknown; vehicle_bell?: unknown; post_id?: unknown; matched_post_id?: unknown; return_route_post?: unknown; community_ready?: unknown; return_broadcast?: unknown; live_trip?: unknown; org_chat_member?: unknown };
/** "మా సంస్థతో చాట్": a member message for the admin, or the admin's reply for the member. */
const orgChatOf = (row: NoticeRow) => ({ orgChat: typeof row.org_chat_member === 'string' ? row.org_chat_member : undefined, adminBell: row.admin_bell === true });
/** Rings only for real matches (vehicle bells, matched posts, 25% route alerts, bells on own post), an admin bell alert,
 * "3 numbers found" for a member's own community request, a "return vehicle wanted" broadcast to vehicle owners,
 * or a booked trip's departed / stopped / arrived notice. */
export function isMatchingNotice(row: NoticeRow) {
  return row.admin_bell === true || !!row.org_chat_member || row.vehicle_bell === true || !!row.matched_post_id || !!row.return_route_post || !!row.post_id || !!row.community_ready || !!row.return_broadcast || !!row.live_trip;
}
/** Notices whose text is shown on the banner (route, load and name only; never a phone number). */
const isCommunityNotice = (row: { community_ask?: unknown; community_ready?: unknown; return_broadcast?: unknown; live_trip?: unknown }) => !!row.community_ask || !!row.community_ready || !!row.return_broadcast || !!row.live_trip;
const liveTripOf = (value: unknown) => (typeof value === 'string' ? value : undefined);
const NOTICE_COLUMNS = 'id,message,vehicle_bell,app_call_id,post_id,bell_demand,matched_post_id,return_route_post,admin_bell,community_ask,community_ready,return_broadcast,live_trip,org_chat_member';

export function IncomingNotice({ userId }: { userId: string }) {
  const [notice, setNotice] = useState<{ body: string; sender?: string | undefined; post?: string | undefined; payment?: boolean; id?: string; vehicleBell?: boolean; callEvent?: boolean; matching?: boolean; sound?: string | null; postId?: string | undefined; section?: string | null; community?: boolean; liveTrip?: string | undefined; orgChat?: string | undefined; adminBell?: boolean } | null>(null);
  const { muted, change } = useBellSound();
  useEffect(() => {
    let active = true;
    let stopPush: (() => void) | undefined;
    const seen = new Set<string>();
    const startedAt = new Date().toISOString();
    let polling = false;
    const receive = async (next: NonNullable<typeof notice>) => {
      if (next.id && seen.has(next.id)) return;
      const eligibility = await supabase.rpc('my_prime99');
      const free = next.id ? await supabase.rpc('notification_delivery_allowed', { _user: userId, _notice: next.id }) : next.sender ? await supabase.rpc('free_work_chat', { _other: next.sender }) : null;
      const preferences = await supabase.from('notification_preferences').select('enabled,timezone,quiet_start,quiet_end,always_on').eq('user_id',userId).maybeSingle();
      // A booked trip's notice shows at any hour, like it rings on the phone.
      if (preferences.error || (!next.liveTrip && !pushPolicy(new Date(),preferences.data,false).allowed)) return;
      if (active && screenNoticeAllowed(!!next.id, !free?.error && free?.data === true, !eligibility.error && (eligibility.data as { alerts_ready?: boolean })?.alerts_ready === true)) {
        if (next.id) { if (seen.has(next.id)) return; seen.add(next.id); }
        const sound = next.id ? await supabase.rpc('notice_sound', { _notice: next.id }) : null;
        if (!active) return;
        setNotice({ ...next, sound: sound && !sound.error ? sound.data : null });
      }
    };
    void listenForegroundPush(id => {
      // Ignore payload text: read only the authenticated owner's stored notice.
      void (async () => {
        const result = await supabase.from('notifications').select(NOTICE_COLUMNS).eq('id', id).eq('user_id', userId).maybeSingle();
        if (active && !result.error && result.data) await receive({ id: result.data.id, body: result.data.message, vehicleBell: result.data.vehicle_bell === true, callEvent: !!result.data.app_call_id, postId: result.data.post_id ?? undefined, section: result.data.bell_demand, matching: isMatchingNotice(result.data), community: isCommunityNotice(result.data), liveTrip: liveTripOf(result.data.live_trip), ...orgChatOf(result.data) });
      })().catch(() => {});
    }).then(stop => { if (active) stopPush = stop; else stop(); }).catch(() => {});
    const channel = supabase.channel(`screen-notice-${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, payload => { void receive({ body: String(payload.new["message"] ?? "నోటిఫికేషన్"), id: String(payload.new['id']), vehicleBell: payload.new['vehicle_bell'] === true || String(payload.new['message']).includes(' → '), callEvent: !!payload.new['app_call_id'], postId: typeof payload.new['post_id'] === 'string' ? payload.new['post_id'] : undefined, section: typeof payload.new['bell_demand'] === 'string' ? payload.new['bell_demand'] : null, matching: isMatchingNotice(payload.new), community: isCommunityNotice(payload.new), liveTrip: liveTripOf(payload.new['live_trip']), ...orgChatOf(payload.new) }); })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `receiver_id=eq.${userId}` }, payload => { if (payload.new['body'] === 'హాయ్ · Hi' || payload.new['app_call_id']) return; const key = `message:${payload.new['id']}`; if (seen.has(key)) return; seen.add(key); void receive({ body: 'కొత్త సమాధానం', sender: String(payload.new["sender_id"]), payment: payload.new['needs_admin'] === true, post: typeof payload.new["post_id"] === "string" ? payload.new["post_id"] : undefined }); })
      .subscribe();
    // Realtime can be unavailable on another host/device. Read only owner-visible
    // new rows as a fallback; never replay historical notices after refresh.
    const timer = window.setInterval(() => {
      if (!active || polling || document.visibilityState !== 'visible') return;
      polling = true;
      void (async () => {
        const notices = await supabase.from('notifications').select(NOTICE_COLUMNS).eq('user_id',userId).gt('created_at',startedAt).order('created_at').limit(100);
        for (const row of notices.data ?? []) { if (!active) return; await receive({ id: row.id, body: row.message, vehicleBell: row.vehicle_bell, callEvent: !!row.app_call_id, postId: row.post_id ?? undefined, section: row.bell_demand, matching: isMatchingNotice(row), community: isCommunityNotice(row), liveTrip: liveTripOf(row.live_trip), ...orgChatOf(row) }); }
        const messages = await supabase.from('messages').select('id,sender_id,post_id,needs_admin,app_call_id').eq('receiver_id',userId).gt('created_at',startedAt).order('created_at').limit(100);
        for (const row of messages.data ?? []) {
          if (row.app_call_id) continue;
          const key = `message:${row.id}`;
          if (!active || seen.has(key)) continue; seen.add(key);
          await receive({ body: 'కొత్త సమాధానం', sender: row.sender_id, post: row.post_id ?? undefined, payment: row.needs_admin });
        }
      })().catch(() => {}).finally(() => { polling = false; });
    }, BELL_BOARD_REFRESH_MS);
    return () => { active = false; clearInterval(timer); stopPush?.(); setNotice(null); void supabase.removeChannel(channel); };
  }, [userId]);
  // ₹749: vehicle bells always ring ('force'); ₹349 and others: screen only ('silent') unless they chose sound.
  // Only a notice that matches the member's route or need rings; everything else is a silent banner.
  useEffect(() => {
    if (!notice?.matching || notice.sound === 'silent' || (notice.vehicleBell && notice.id)) return;
    if (notice.sound === 'force' || readCommunicationChoices(userId).bell) playBell();
    return () => stopBell();
  }, [notice, userId]);
  const close = () => { stopBell(); setNotice(null); };
  const toggleSound=()=>change(muted);
  if (!notice) return null;
  // A matched vehicle bell gets the full-width ringing banner; it owns its own continuous ringtone.
  if (notice.vehicleBell && notice.id) {
    const ring = !!notice.matching && notice.sound !== 'silent' && (notice.sound === 'force' || readCommunicationChoices(userId).bell);
    return <MatchedBellBanner key={notice.id} notice={{ id: notice.id, body: notice.body, postId: notice.postId, section: notice.section }} userId={userId} ring={ring} onClose={() => setNotice(null)} />;
  }
  return <aside role="status" onPointerDown={stopBell} className="fixed right-3 top-3 z-50 w-[min(320px,calc(100%-24px))] rounded-lg border border-secondary bg-card p-3 shadow-card">
    <div className="flex items-center gap-2"><BellRing key={notice.id ?? notice.body} className="bell-shake size-6 shrink-0 text-primary" aria-hidden="true" /><p className="min-w-0 flex-1 text-sm font-bold">నోటిఫికేషన్</p><BellLiveBadge /><Button variant="ghost" size="icon" aria-label="మూసివేయండి · Dismiss" onClick={() => setNotice(null)}><X /></Button></div>
    <p className={`break-words py-2 text-sm ${notice.community || notice.orgChat ? 'line-clamp-5' : 'line-clamp-3'}`}>{notice.callEvent || notice.community || notice.orgChat ? notice.body : 'గాయత్రి వన్‌లో కొత్త సమాచారం ఉంది'}</p>
    {notice.vehicleBell && <PrivateBellDisplay />}
    {notice.orgChat
      ? notice.adminBell
        ? <Button asChild size="sm" onClick={close}><Link to="/admin" search={{ chat: notice.orgChat }}>చాట్ తెరిచి రిప్లై ఇవ్వండి</Link></Button>
        : <Button asChild size="sm" onClick={close}><a href={MEMBER_CHAT_PATH}>చాట్ తెరవండి</a></Button>
      : notice.liveTrip
      ? <Button asChild size="sm" onClick={close}><Link to="/track/$postId" params={{ postId: notice.liveTrip }}>లైవ్ ట్రాకింగ్ మ్యాప్ తెరవండి</Link></Button>
      : <Button asChild size="sm" onClick={close}><Link to="/dashboard" search={{ view: "notifications" }}>నా పేజీలో చూడండి</Link></Button>}
  </aside>;
}

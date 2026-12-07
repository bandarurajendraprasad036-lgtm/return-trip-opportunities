import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Inbox, Briefcase, Image, PlusCircle, MessageCircle, Bell } from "lucide-react";
import { BELL_BOARD_LABELS, BELL_BOARD_SECTIONS } from '@/lib/bell-board';
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useMe } from "@/lib/session";
import { InstallButton } from "@/components/AppHelpers";
import { AccountProfile } from '@/components/AccountProfile';
import { NotificationSettings } from '@/components/NotificationSettings';
import { Prime99Payment } from '@/components/Prime99Payment';
import { DashboardChat } from '@/components/DashboardChatView';
import { DashboardChats } from '@/components/DashboardChatsView';
import { DashboardNotifications } from '@/components/DashboardNotificationsView';
import { CallManager } from '@/components/CallManager';
import { CommunicationSettings } from '@/components/CommunicationSettings';
import { IncomingBellList } from '@/components/IncomingBellList';
import { z } from 'zod';
import { DashboardGroups } from '@/components/DashboardGroups';
import { POST_LIST_COLUMNS } from '@/lib/post-access';
import type { Post } from '@/components/PostCard';
import { jobIsVisible } from '@/lib/post-publication';
import { dashboardCounts } from '@/lib/dashboard-counts';
import { DashboardCountCards } from '@/components/DashboardCountCards';

export const Route = createFileRoute("/_authenticated/dashboard")({
  validateSearch: (s: Record<string, unknown>): { view?: 'chat' | 'chats' | 'notifications' | undefined; peer?: string | undefined; post?: string | undefined } => ({
    view: s['view'] === 'chat' || s['view'] === 'chats' || s['view'] === 'notifications' ? s['view'] : undefined,
    peer: z.string().uuid().safeParse(s['peer']).success ? String(s['peer']) : undefined,
    post: z.string().uuid().safeParse(s['post']).success ? String(s['post']) : undefined,
  }),
  beforeLoad: async ({ search }) => {
    const identity = await supabase.auth.getUser();
    if (!identity.data.user) return;
    const role = await supabase.rpc('has_role', { _user_id: identity.data.user.id, _role: 'admin' });
    if (!role.error && role.data) throw redirect({ to: '/admin', search: {view:search.view==='chat'?'chat':search.view==='notifications'?'notifications':undefined,peer:search.peer} });
  },
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "నా పేజీ · My Dashboard — గాయత్రి వన్ · Gayatri One" },
      { name: "description", content: "Your profile, posts, alerts and quick actions on గాయత్రి వన్ · Gayatri One." },
      { property: "og:title", content: "My Dashboard — గాయత్రి వన్ · Gayatri One" },
      { property: "og:description", content: "Your profile, posts, alerts and quick actions on గాయత్రి వన్ · Gayatri One." },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { view, peer, post } = Route.useSearch();
  const { data: me } = useMe();
  const { data, isError: countsError, refetch: refetchCounts } = useQuery({
    queryKey: ["dashboard", me?.id],
    enabled: !!me,
    refetchInterval: 30000,
    queryFn: async () => {
      if (!me) return null;
      const [postResult, unreadResult, noticeResult, ...bellResults] = await Promise.all([
        supabase.from("posts").select(POST_LIST_COLUMNS).eq("user_id", me.id),
        supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", me.id).eq("is_read", false),
        supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", me.id),
        ...BELL_BOARD_SECTIONS.map(section => supabase.rpc('my_incoming_bells', { _section: section })),
      ]);
      if (postResult.error) throw postResult.error;
      if (unreadResult.error) throw unreadResult.error;
      if (noticeResult.error) throw noticeResult.error;
      const bells = new Set<string>();
      for (const r of bellResults) { if (r.error) throw r.error; for (const row of r.data ?? []) bells.add(`${row.source}:${row.id}`); }
      const posts = (postResult.data ?? []) as Post[];
      return { posts: posts.filter(p => jobIsVisible(p)).length, allPosts: posts.length, counts: dashboardCounts(posts), unread: unreadResult.count ?? 0, notices: noticeResult.count ?? 0, bells: bells.size };
    },
  });
  const tile = "flex flex-col items-center gap-1 rounded-xl border bg-card p-4 text-center font-semibold shadow-card";

  if (view) return <><CallManager /><div className="border-b p-3"><Button asChild variant="outline" data-subscription-exempt><Link to="/dashboard" search={{}}>నా పేజీ</Link></Button></div>{view === 'chat' && peer ? <DashboardChat key={`${peer}-${post}`} userId={peer} postId={post} /> : view === 'notifications' ? <DashboardNotifications /> : <DashboardChats />}</>;

  return (
    <div className="space-y-4 p-4">
      <CallManager />
      <DashboardGroups />
      <div className="flex items-center gap-3 rounded-xl bg-card p-4 shadow-card">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-accent text-2xl font-bold text-accent-foreground">{(me?.profile?.full_name || "?").charAt(0).toUpperCase()}</span>
        <div className="min-w-0 flex-1 break-words">
          <p className="text-xl font-bold">{me?.profile?.full_name || "—"}</p>
          <p className="text-sm text-muted-foreground">📞 {me?.profile?.phone} · 📍 {me?.profile?.location || "—"}</p>
        </div>
      </div>
      {countsError && <div role="alert" className="rounded-xl border p-3"><p>మీ ఖాతా గణాంకాలు రాలేదు · Your account counts could not load</p><Button variant="outline" onClick={() => void refetchCounts()}>మళ్లీ ప్రయత్నించండి · Retry</Button></div>}
      <div className="grid grid-cols-2 gap-3">
        <Link to="/my-posts" search={{}} className={tile}><Briefcase className="size-7 text-primary" /><span className="text-2xl" translate="no">{data?.allPosts ?? '—'}</span>నా పోస్ట్‌లు · My posts<span className="text-sm font-normal text-muted-foreground">ఇప్పుడు కనిపించేవి: <span translate="no">{data?.posts ?? '—'}</span></span></Link>
        <Link to="/notifications" search={{}} className={tile}><Inbox className="size-7 text-primary" /><span className="text-2xl" translate="no">{data?.unread ?? '—'}</span>కొత్త అలర్ట్స్ · New alerts<span className="text-sm font-normal text-muted-foreground">మొత్తం సందేశాలు: <span translate="no">{data?.notices ?? '—'}</span></span></Link>
        <a href="#my-bells" className={tile}><Bell className="size-7 text-primary" /><span className="text-2xl" translate="no">{data?.bells ?? '—'}</span>నాకు గంట కొట్టినవారు</a>
        <Link to="/post/new" className={tile}><PlusCircle className="size-7 text-primary" />కొత్త పోస్ట్ · New post</Link>
        <Link to="/service-profile" className={tile}><Image className="size-7 text-primary" />నా ఫోటోలు · My photos</Link>
        <Link to="/chats" className={tile}><MessageCircle className="size-7 text-primary" />నా సంభాషణలు</Link>
      </div>
      <section className="space-y-3"><h2 className="text-xl font-bold">నా ప్రకటనల లెక్కలు</h2><p className="text-sm text-muted-foreground">పెద్ద సంఖ్య = మీరు నమోదు చేసినవి. నొక్కితే ఆ ప్రకటనలు తెరుచుకుంటాయి.</p><DashboardCountCards counts={data?.counts} to="/my-posts" /></section>
      <section id="my-bells" className="scroll-mt-4 space-y-3 border-y py-4"><h2 className="text-xl font-bold">గంట కొట్టిన వాళ్ళు</h2>{BELL_BOARD_SECTIONS.map(section => <details key={section} open><summary className="cursor-pointer py-3 text-lg font-bold">{BELL_BOARD_LABELS[section]}</summary><IncomingBellList section={section} hideEmpty /></details>)}</section>
      <InstallButton />
      <AccountProfile />
      <Prime99Payment />
      <NotificationSettings />
      <CommunicationSettings />
    </div>
  );
}

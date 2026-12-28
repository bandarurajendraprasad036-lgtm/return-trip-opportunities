import { POST_LIST_COLUMNS } from '@/lib/post-access';
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { LogOut, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { PostCard, type Post } from "@/components/PostCard";
import { useMe } from "@/lib/session";
import { jobIsVisible } from '@/lib/post-publication';
import { PostEvidence } from '@/components/PostEvidence';
import { PublicationCountdown } from '@/components/PublicationCountdown';
import { parseDashboardList, postInList, DASHBOARD_LIST_LABELS, type DashboardList } from '@/lib/dashboard-counts';

export const Route = createFileRoute("/_authenticated/my-posts")({
  validateSearch: (s: Record<string, unknown>): { list?: DashboardList | undefined } => ({ list: parseDashboardList(s['list']) }),
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "నా పోస్ట్‌లు · My Posts — గాయత్రి వన్ · Gayatri One" },
      { name: "description", content: "గాయత్రి వన్ · Gayatri One — Manage your job and vehicle posts." },
      { property: "og:title", content: "My Posts — గాయత్రి వన్ · Gayatri One" },
      { property: "og:description", content: "గాయత్రి వన్ · Gayatri One — Manage your job and vehicle posts." },
    ],
  }),
  component: MyPosts,
});

function MyPosts() {
  const { list } = Route.useSearch();
  const { data: me } = useMe();
  const qc = useQueryClient();
  const { data = [] } = useQuery({
    queryKey: ["my-posts", me?.id],
    enabled: !!me,
    refetchInterval: 30000,
    queryFn: async () => {
      if (!me) return [];
      const { data, error } = await supabase.from("posts").select(POST_LIST_COLUMNS).eq("user_id", me.id).order("created_at", { ascending: false });
      if (error) throw error;
      return data as Post[];
    },
  });
  const shown = list ? data.filter(p => postInList(p, list)) : data;
  const refresh = () => qc.invalidateQueries();
  const close = async (id: string) => {
    // Members have no direct update right on posts; close_own_post checks ownership on the server.
    const result = await supabase.rpc('close_own_post', { _post: id });
    if (result.error) { toast.error('ముగింపు నమోదు కాలేదు'); return; }
    toast.success('ప్రకటన మూసివేశారు');
    refresh();
  };

  return (
    <div className="space-y-3 p-4">
      <div className="flex items-center justify-between rounded-xl bg-card p-4 shadow-card">
        <div>
          <p className="text-xl font-bold">{me?.profile?.full_name || "—"}</p>
          <p className="text-sm text-muted-foreground">📞 {me?.profile?.phone} · 📍 {me?.profile?.location || "—"}</p>
        </div>
        <Button variant="outline" size="icon" aria-label="Logout" onClick={() => supabase.auth.signOut()}>
          <LogOut />
        </Button>
      </div>
      <h2 className="text-2xl font-bold">{list ? <>{DASHBOARD_LIST_LABELS[list]} <span translate="no">({shown.length})</span></> : <>నా పోస్ట్‌లు <span className="text-base font-normal text-muted-foreground">My posts</span></>}</h2>
      <p className="text-pretty text-sm leading-relaxed text-muted-foreground">వాహన, సర్వీస్ పోస్టులు 3 రోజుల (72 గంటల) తర్వాత, జాబ్ పోస్టులు 60 రోజుల తర్వాత ఆటోమేటిక్‌గా ఆగిపోతాయి. ప్రతి పోస్ట్ కింద ఎడిట్ / డిలీట్ చేయవచ్చు.</p>
      <div className="flex flex-wrap gap-2">
        <Button asChild className="min-h-11"><Link to="/post/new">కొత్త పోస్ట్ (Add)</Link></Button>
        {list && <Button asChild variant="outline" className="min-h-11"><Link to="/my-posts" search={{}}>నా అన్ని పోస్ట్‌లు</Link></Button>}
      </div>
      {list && data.length > 0 && shown.length === 0 && <p className="rounded-xl border border-dashed bg-card p-6 text-center text-muted-foreground">ఈ జాబితాలో మీ ప్రకటనలు లేవు</p>}
      {data.length === 0 && (
        <div className="rounded-xl border border-dashed bg-card p-8 text-center text-muted-foreground">
          పోస్ట్‌లు లేవు · No posts. <Link to="/post/new" className="text-primary underline">Post now</Link>
        </div>
      )}
      {shown.map((p) => (
        <div key={p.id} className={p.status !== "active" ? "opacity-60" : ""}>
          {p.visible_after && Date.parse(p.visible_after)>Date.now()&&<p role="status" className="py-3 font-semibold">మీ సమాచారం మాకు సమర్పించారు; ఐదు గంటల తర్వాత చూడవచ్చు. · Submitted; visible after five hours.<br/>ప్రచురణ సమయం · Available: {new Date(p.visible_after).toLocaleString('te-IN',{timeZone:'Asia/Kolkata'})}</p>}
          {p.visible_after && <PublicationCountdown visibleAfter={p.visible_after} />}
          <PostCard
            post={p}
            meId={me?.id}
            actions={
              <>
                {jobIsVisible(p) ? (
                  <Button variant="outline" className="flex-1" onClick={() => void close(p.id)}><CheckCircle2 />ప్రకటన మూసివేయండి</Button>
                ) : (
                  <span className="flex-1 self-center text-sm font-semibold text-muted-foreground">{p.status === 'active' ? p.visible_after&&Date.parse(p.visible_after)>Date.now()?'ప్రచురణ కోసం వేచి ఉంది · Awaiting publication':'గడువు ముగిసింది · Expired' : 'మూసివేయబడింది · Closed'}</span>
                )}
              </>
            }
          />
          <PostEvidence postId={p.id}/>
        </div>
      ))}
    </div>
  );
}

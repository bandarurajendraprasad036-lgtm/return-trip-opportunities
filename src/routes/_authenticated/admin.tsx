import { POST_LIST_COLUMNS } from '@/lib/post-access';
import { AdminAadhaarList } from '@/components/AdminAadhaarList';
import { jobIsVisible } from '@/lib/post-publication';
import { createFileRoute, Link, Navigate, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2, Check, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PostCard, type Post } from "@/components/PostCard";
import { useMe } from "@/lib/session";
import { toast } from "sonner";
import { AdminAboutVideos } from '@/components/AdminAboutVideos';
import { AdminScannerUpload, AdminNewPaymentAlert } from "@/components/AdminScannerUpload";
import { AdminReferralCash } from "@/components/AdminReferralCash";
import { AdminPayments } from "@/components/AdminPayments";
import { AdminDevotional } from "@/components/AdminDevotional";
import { AdminSharingClaims } from '@/components/AdminSharingClaims';
import { PostEvidence } from '@/components/PostEvidence';
import { AdminMessages } from '@/components/AdminMessages';
import { AdminPrime99 } from '@/components/AdminPrime99';
import { AdminReferralEligibility } from '@/components/AdminReferralEligibility';
import { ProviderContacts } from '@/components/ProviderContacts';
import { AdminOverview, adminOverviewQuery } from '@/components/AdminOverview';
import { AdminPhoneEntries } from '@/components/AdminPhoneEntries';
import { AdminPasswordResets } from '@/components/AdminPasswordResets';
import { AdminActivity, useAdminActivity } from '@/components/AdminActivity';
import { DashboardChat } from '@/components/DashboardChatView';
import { CallManager } from '@/components/CallManager';
import { z } from 'zod';
import { AdminBellBoardSection } from '@/components/AdminBellBoardSection';
import { AdminCategoryManager } from '@/components/AdminCategoryManager';
import { BELL_BOARD_LABELS, BELL_BOARD_SECTIONS } from '@/lib/bell-board';
import { useEffect, useState } from 'react';
import { dashboardCounts, parseDashboardList, postInList, DASHBOARD_LIST_LABELS, type DashboardList } from '@/lib/dashboard-counts';
import { DashboardCountCards, PublicListLink } from '@/components/DashboardCountCards';

export const Route = createFileRoute("/_authenticated/admin")({
  validateSearch: (s: Record<string, unknown>): { view?: 'chat' | 'notifications' | undefined; peer?: string | undefined; list?: DashboardList | undefined } => ({
    view: s['view'] === 'chat' || s['view'] === 'notifications' ? s['view'] : undefined,
    peer: z.string().uuid().safeParse(s['peer']).success ? String(s['peer']) : undefined,
    list: parseDashboardList(s['list']),
  }),
  beforeLoad: async () => {
    const { data: { user } } = await supabase.auth.getUser();
    const { data: admin } = user ? await supabase.rpc('has_role', { _user_id: user.id, _role: 'admin' }) : { data: false };
    if (!user || !admin) throw redirect({ to: '/admin-login', replace: true });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(adminOverviewQuery),
  errorComponent: () => (
    <div role="alert" className="space-y-2 p-3 text-xs">
      <p>నిర్వాహకుల వివరాలు రాలేదు. అనుమతి ఉన్న ఖాతాతో మళ్లీ తెరవండి.</p>
      <Button asChild variant="outline" size="sm"><Link to="/admin-login">నిర్వాహక ప్రవేశం</Link></Button>
    </div>
  ),
  notFoundComponent: () => <p className="p-3 text-xs">నిర్వాహకుల పేజీ కనిపించలేదు.</p>,
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "అడ్మిన్ · Admin — గాయత్రి వన్ · Gayatri One" },
      { name: "description", content: "Admin dashboard for గాయత్రి వన్ · Gayatri One." },
      { property: "og:title", content: "Admin — గాయత్రి వన్ · Gayatri One" },
      { property: "og:description", content: "Admin dashboard for గాయత్రి వన్ · Gayatri One." },
    ],
  }),
  component: Admin,
});

function Admin() {
  const { view, peer, list } = Route.useSearch();
  const { data: activity } = useAdminActivity();
  const { data: me, isLoading } = useMe();
  const qc = useQueryClient();

  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserPhone, setEditUserPhone] = useState('');

  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editPostTitle, setEditPostTitle] = useState('');
  const [editPostStatus, setEditPostStatus] = useState<'active' | 'closed'>('active');

  const [addingPost, setAddingPost] = useState(false);
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostPhone, setNewPostPhone] = useState('');

  const { data, isError: postsError, refetch } = useQuery({
    queryKey: ["admin"],
    refetchInterval: 5000,
    enabled: !!me?.isAdmin,
    queryFn: async () => {
      const posts: Post[] = [];
      for (let from = 0; ; from += 500) {
        const { data: page, error } = await supabase.from("posts").select(POST_LIST_COLUMNS).order("created_at", { ascending: false }).range(from, from + 499);
        if (error) throw error;
        posts.push(...((page ?? []) as Post[]));
        if (!page || page.length < 500) break;
      }
      const [{ count: users, error: usersError }, { data: people, error: peopleError }, { data: yt, error: settingsError }] = await Promise.all([
        supabase.from("profiles").select("id", { count: "exact", head: true }),
        supabase.from("profiles").select("id, full_name, phone, is_prime").order("created_at", { ascending: false }).limit(200),
        supabase.from("app_settings").select("value").eq("key", "youtube_url").maybeSingle(),
      ]);
      if (usersError) throw usersError;
      if (peopleError) throw peopleError;
      if (settingsError) throw settingsError;
      return { posts, users: users ?? 0, people: people ?? [], yt: yt?.value ?? "" };
    },
  });

  const loaded = !!data;
  useEffect(() => {
    if (list && loaded) {
      const t = window.setTimeout(() => document.getElementById('admin-posts')?.scrollIntoView({ block: 'start' }), 150);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [list, loaded]);

  if (isLoading) return null;
  if (!me?.isAdmin) return <p className="p-6 text-center text-xs text-muted-foreground">అనుమతి లేదు · Admins only</p>;

  if (view) {
    return (
      <>
        <CallManager />
        <Button asChild variant="outline" size="sm" data-subscription-exempt className="m-2 h-7 text-xs">
          <Link to="/admin" search={{}}>నిర్వాహక పేజీ</Link>
        </Button>
        {view === 'chat' && peer ? <DashboardChat key={peer} userId={peer} /> : <Navigate to="/" hash="admin-notices" />}
      </>
    );
  }

  const posts = data?.posts ?? [];
  const counts = data ? dashboardCounts(posts) : undefined;
  const shown = list ? posts.filter(p => postInList(p, list)) : posts;
  const stats = [
    ["వినియోగదారులు", "Users", data?.users ?? '—'],
    ["మొత్తం పోస్ట్‌లు", "Posts", data ? posts.length : '—'],
    ["వ్యాపారులు", "Businessmen", data ? posts.filter(p => p.kind === 'business').length : '—'],
    ["వాహన యజమానులు", "Vehicle owners", data ? posts.filter(p => p.kind === 'owner').length : '—'],
  ] as const;

  const del = async (id: string) => {
    if (!confirm("ఈ ప్రకటన తొలగించాలా?")) return;
    const result = await supabase.from("posts").delete().eq("id", id).select('id');
    if (result.error || !result.data?.some(row => row.id === id)) {
      toast.error('ప్రకటన తొలగించలేదు; మళ్లీ ప్రయత్నించండి.');
      return;
    }
    toast.success('ప్రకటన తొలగించారు.');
    await qc.invalidateQueries();
  };

  const savePostEdit = async (id: string) => {
    const { error } = await supabase
      .from("posts")
      .update({ title: editPostTitle.trim(), status: editPostStatus })
      .eq("id", id);
    if (error) {
      toast.error('ప్రకటన మార్చలేదు; మళ్లీ ప్రయత్నించండి.');
      return;
    }
    toast.success('ప్రకటన వివరాలు మార్చారు.');
    setEditingPostId(null);
    await qc.invalidateQueries();
  };

  const createQuickPost = async () => {
    if (newPostTitle.trim().length < 2) {
      toast.error('వివరాలు నమోదు చేయండి');
      return;
    }
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("posts").insert({
      title: newPostTitle.trim(),
      contact_phone: newPostPhone.trim() || null,
      status: 'active',
      kind: 'service',
      user_id: user?.id,
    } as never);
    if (error) {
      toast.error('కొత్త ప్రకటన చేరలేదు; మళ్లీ ప్రయత్నించండి.');
      return;
    }
    toast.success('కొత్త ప్రకటన చేరింది.');
    setNewPostTitle('');
    setNewPostPhone('');
    setAddingPost(false);
    await qc.invalidateQueries();
  };

  const togglePrime = async (id: string, v: boolean) => {
    const { error } = await supabase.from("profiles").update({ is_prime: v }).eq("id", id);
    if (error) toast.error(error.message);
    else await qc.invalidateQueries();
  };

  const saveUserEdit = async (id: string) => {
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: editUserName.trim(), phone: editUserPhone.trim() })
      .eq("id", id);
    if (error) {
      toast.error('వినియోగదారు వివరాలు మారలేదు.');
      return;
    }
    toast.success('వినియోగదారు వివరాలు అప్‌డేట్ అయ్యాయి.');
    setEditingUserId(null);
    await qc.invalidateQueries();
  };

  const deleteUser = async (id: string) => {
    if (!confirm("ఈ వినియోగదారు ఖాతా వివరాలు తొలగించాలా?")) return;
    const { error } = await supabase.from("profiles").delete().eq("id", id);
    if (error) {
      toast.error('తొలగించలేదు; మళ్లీ ప్రయత్నించండి.');
      return;
    }
    toast.success('వినియోగదారు వివరాలు తొలగించారు.');
    await qc.invalidateQueries();
  };

  return (

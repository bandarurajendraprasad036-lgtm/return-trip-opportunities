import { POST_LIST_COLUMNS } from '@/lib/post-access';
import { AdminAadhaarList } from '@/components/AdminAadhaarList';
import { jobIsVisible } from '@/lib/post-publication';
import { createFileRoute, Link, Navigate, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2, Check, X, PhoneCall, Video, FileEdit } from "lucide-react";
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
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (!user) throw redirect({ to: '/auth', replace: true });
    const { data: admin } = await supabase.rpc('has_role', { _user_id: user.id, _role: 'admin' });
    if (!admin) throw redirect({ to: '/dashboard', replace: true });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(adminOverviewQuery),
  errorComponent: () => (
    <div role="alert" className="space-y-2 p-3 text-xs">
      <p>నిర్వాహకుల వివరాలు రాలేదు. అనుమతి ఉన్న ఖాతాతో మళ్లీ తెరవండి.</p>
      <Button asChild variant="outline" size="sm"><Link to="/auth">తిరిగి వెళ్ళండి</Link></Button>
    </div>
  ),
  notFoundComponent: () => <p className="p-3 text-xs">నిర్వాహకుల పేజీ కనిపించలేదు.</p>,
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "అడ్మిన్ · Admin — గాయత్రి వన్ · Gayatri One" },
      { name: "description", content: "Admin dashboard for గాయత్రి వన్ · Gayatri One." },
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

  const [newCatName, setNewCatName] = useState('');
  const [newCatRare, setNewCatRare] = useState(false);

  const [directName, setDirectName] = useState('');
  const [directService, setDirectService] = useState('');
  const [directTown, setDirectTown] = useState('');
  const [directPhone, setDirectPhone] = useState('');

  const [dashboardScript, setDashboardScript] = useState('');

  const { data, isError: postsError, refetch } = useQuery({
    queryKey: ["admin"],
    refetchInterval: 8000,
    enabled: !!me?.isAdmin,
    queryFn: async () => {
      const posts: Post[] = [];
      for (let from = 0; ; from += 500) {
        const { data: page, error } = await supabase.from("posts").select(POST_LIST_COLUMNS).order("created_at", { ascending: false }).range(from, from + 499);
        if (error) throw error;
        posts.push(...((page ?? []) as Post[]));
        if (!page || page.length < 500) break;
      }
      const [{ count: users }, { data: people }, { data: rotCats }, { data: directList }, { data: scriptSetting }] = await Promise.all([
        supabase.from("profiles").select("id", { count: "exact", head: true }),
        supabase.from("profiles").select("id, full_name, phone, is_prime").order("created_at", { ascending: false }).limit(200),
        supabase.from("rotating_service_categories").select("*").order("created_at", { ascending: false }),
        supabase.from("admin_direct_contacts").select("*").order("created_at", { ascending: false }),
        supabase.from("app_settings").select("value").eq("key", "user_dashboard_script").maybeSingle(),
      ]);
      return {
        posts,
        users: users ?? 0,
        people: people ?? [],
        rotCats: rotCats ?? [],
        directList: directList ?? [],
        script: scriptSetting?.value ?? '',
      };
    },
  });

  useEffect(() => {
    if (data?.script !== undefined && !dashboardScript) {
      setDashboardScript(data.script);
    }
  }, [data?.script]);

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

  const addRotatingCategory = async () => {
    if (!newCatName.trim()) return;
    const { error } = await supabase.from('rotating_service_categories').insert({ name: newCatName.trim(), is_rare: newCatRare });
    if (error) { toast.error('కేటగిరీ యాడ్ కాలేదు'); return; }
    setNewCatName(''); setNewCatRare(false);
    toast.success('కొత్త సర్వీస్ కేటగిరీ యాడ్ అయింది');
    await refetch();
  };

  const addDirectContact = async () => {
    if (!directName.trim() || !directService.trim() || !/^[6-9]\d{9}$/.test(directPhone)) {
      toast.error('పేరు, పని, మరియు 10 అంకెల ఫోన్ నంబర్ ఇవ్వండి');
      return;
    }
    const { error } = await supabase.from('admin_direct_contacts').insert({
      name: directName.trim(), service: directService.trim(), town: directTown.trim(), phone: directPhone.trim(),
    });
    if (error) { toast.error('నంబర్ సేవ్ కాలేదు'); return; }
    setDirectName(''); setDirectService(''); setDirectTown(''); setDirectPhone('');
    toast.success('డైరెక్ట్ ఫోన్/వీడియో కాల్ నంబర్ యాడ్ అయింది');
    await refetch();
  };

  const saveDashboardScript = async () => {
    const { error } = await supabase.from('app_settings').upsert({ key: 'user_dashboard_script', value: dashboardScript }, { onConflict: 'key' });
    if (error) { toast.error('స్క్రిప్ట్ సేవ్ కాలేదు'); return; }
    toast.success('యూజర్ డాష్‌బోర్డ్ స్క్రిప్ట్ అప్‌డేట్ అయింది');
    await qc.invalidateQueries();
  };

  const del = async (id: string) => {
    if (!confirm("ఈ ప్రకటన తొలగించాలా?")) return;
    const result = await supabase.from("posts").delete().eq("id", id).select('id');
    if (result.error || !result.data?.some(row => row.id === id)) { toast.error('ప్రకటన తొలగించలేదు.'); return; }
    toast.success('ప్రకటన తొలగించారు.');
    await qc.invalidateQueries();
  };

  const savePostEdit = async (id: string) => {
  return (
    <div className="space-y-3 p-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold">అడ్మిన్ డాష్‌బోర్డ్ <span className="text-xs font-normal text-muted-foreground">Admin</span></h2>
        <div className="flex gap-1.5">
          <Button asChild variant="outline" size="sm" className="h-7 px-2 text-xs">
            <Link to="/dashboard">యూజర్ డాష్‌బోర్డ్</Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="h-7 px-2 text-xs">
            <Link to="/admin-settings">సెట్టింగులు</Link>
          </Button>
        </div>
      </div>

      {/* 1. అన్‌లిమిటెడ్ రొటేటింగ్ సర్వీస్ కేటగిరీలు */}
      <section className="space-y-2 rounded-lg border bg-card p-2.5">
        <p className="font-bold">📋 రొటేటింగ్ సర్వీస్ కేటగిరీలు (ఎన్నైనా యాడ్ చేయండి)</p>
        <p className="text-[11px] text-muted-foreground">
          యూజర్ గంట కొట్టినప్పుడు వీటి నుండి 10 కేటగిరీలు రొటేట్ అవుతూ కనిపిస్తాయి (8 సాధారణ + 2 అరుదైనవి).
        </p>
        <div className="flex gap-1.5">
          <Input placeholder="కేటగిరీ పేరు (ఉదా: వెల్డర్, AC టెక్నీషియన్)" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} className="h-8 flex-1 text-xs" />
          <label className="flex items-center gap-1 text-[11px]">
            <input type="checkbox" checked={newCatRare} onChange={(e) => setNewCatRare(e.target.checked)} />
            Rare
          </label>
          <Button size="sm" className="h-8" onClick={() => void addRotatingCategory()}>
            <Plus className="mr-1 size-3.5" /> యాడ్
          </Button>
        </div>
        <div className="flex max-h-32 flex-wrap gap-1 overflow-y-auto pt-1">
          {(data?.rotCats ?? []).map((c: any) => (
            <span key={c.id} className="inline-flex items-center gap-1 rounded-full border bg-muted/40 px-2 py-0.5 text-[11px]">
              {c.name} {c.is_rare && <b>(Rare)</b>}
              <button type="button" className="text-destructive" onClick={async () => { await supabase.from('rotating_service_categories').delete().eq('id', c.id); await refetch(); }}>×</button>
            </span>
          ))}
        </div>
      </section>

      {/* 2. అడ్మిన్ డైరెక్ట్ ఫోన్ / వీడియో కాల్ నంబర్లు */}
      <section className="space-y-2 rounded-lg border bg-card p-2.5">
        <p className="font-bold">📞 డైరెక్ట్ ఫోన్ & వీడియో కాల్ నంబర్లు యాడ్ చేయండి</p>
        <p className="text-[11px] text-muted-foreground">
          మన మెంబర్ కాకపోయినా వీరి నంబర్ యాడ్ చేస్తే యూజర్లకు నేరుగా ఫోన్ కాల్ / వీడియో కాల్ కనిపిస్తుంది (చాట్ కాకుండా).
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          <Input placeholder="పేరు" value={directName} onChange={(e) => setDirectName(e.target.value)} className="h-8 text-xs" />
          <Input placeholder="పని / కేటగిరీ" value={directService} onChange={(e) => setDirectService(e.target.value)} className="h-8 text-xs" />
          <Input placeholder="ఊరు" value={directTown} onChange={(e) => setDirectTown(e.target.value)} className="h-8 text-xs" />
          <Input inputMode="numeric" maxLength={10} placeholder="10 అంకెల మొబైల్ నంబర్" value={directPhone} onChange={(e) => setDirectPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} className="h-8 text-xs" />
        </div>
        <Button size="sm" className="h-8 w-full" onClick={() => void addDirectContact()}>
          <Plus className="mr-1 size-3.5" /> డైరెక్ట్ నంబర్ సేవ్ చేయండి
        </Button>
        <div className="max-h-40 space-y-1 overflow-y-auto pt-1">
          {(data?.directList ?? []).map((d: any) => (
            <div key={d.id} className="flex items-center justify-between gap-1 border-b py-1 text-[11px]">
              <span className="truncate"><b>{d.name}</b> · {d.service} ({d.town}) — {d.phone}</span>
              <div className="flex shrink-0 items-center gap-1">
                <a href={`tel:+91${d.phone}`} className="rounded bg-primary px-1.5 py-0.5 text-[10px] text-primary-foreground"><PhoneCall className="inline size-3" /> Call</a>
                <a href={`https://wa.me{d.phone}`} target="_blank" rel="noreferrer" className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] text-white"><Video className="inline size-3" /> Video</a>
                <button type="button" className="ml-1 text-destructive" onClick={async () => { await supabase.from('admin_direct_contacts').delete().eq('id', d.id); await refetch(); }}><Trash2 className="size-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. యూజర్ డాష్‌బోర్డ్ స్క్రిప్ట్ ఎడిటర్ */}
      <section className="space-y-2 rounded-lg border bg-card p-2.5">
        <p className="flex items-center gap-1 font-bold"><FileEdit className="size-3.5" /> యూజర్ డాష్‌బోర్డ్ స్క్రిప్ట్ ఎడిటర్</p>
        <textarea rows={3} value={dashboardScript} onChange={(e) => setDashboardScript(e.target.value)} placeholder="యూజర్ డాష్‌బోర్డ్ (నా పేజీ) లో కనిపించాల్సిన నోటీసు / స్క్రిప్ట్ ఇక్కడ రాయండి..." className="w-full rounded-md border bg-background p-2 text-xs" />
        <Button size="sm" className="h-8" onClick={() => void saveDashboardScript()}>స్క్రిప్ట్ సేవ్ చేయండి</Button>
      </section>

      <AdminNewPaymentAlert />
      <AdminCategoryManager />

      <section id="my-bells" className="scroll-mt-4 space-y-1.5 border-y py-2">
        <h2 className="text-sm font-bold">గంట కొట్టిన వాళ్ళు</h2>
        {BELL_BOARD_SECTIONS.map(section => (
          <details key={section} className="rounded border px-2.5">
            <summary className="cursor-pointer py-1.5 text-xs font-semibold">{BELL_BOARD_LABELS[section]}</summary>
            <AdminBellBoardSection section={section} />
          </details>
        ))}
      </section>

      <div className="space-y-1">
        <h3 className="text-sm font-bold">నిజమైన నమోదుల లెక్కలు</h3>
        <p className="text-[11px] text-muted-foreground">పెద్ద సంఖ్య = నమోదైన మొత్తం. కింద = ఇప్పుడు కనిపించేవి.</p>
      </div>

      <DashboardCountCards counts={counts} to="/admin" active={list} />
      <CallManager />
      <AdminOverview />
      <AdminActivity />
      <AdminPhoneEntries />
      <AdminPasswordResets />
      <AdminAadhaarList />
      <AdminMessages />
      <AdminPrime99 />
      <ProviderContacts admin />
      <AdminReferralEligibility />
      <AdminReferralCash />
      <AdminDevotional />
      <AdminPayments />
      <AdminSharingClaims />
      <PostEvidence admin />

      <div className="grid grid-cols-2 gap-1.5">
        {stats.map(([te, en, n]) => (
          <div key={en} className="rounded border bg-card p-2">
            <p className="font-display text-base font-bold text-primary">{n}</p>
            <p className="text-xs font-semibold">{te}</p>
            <p className="text-[10px] text-muted-foreground">{en}</p>
          </div>
        ))}
      </div>

      <AdminAboutVideos />

      <div className="space-y-1.5 rounded border bg-card p-2">
        <p className="text-xs font-bold">⭐ వినియోగదారులు & Prime సభ్యులు (Edit / Update / Delete)</p>
        {(data?.people ?? []).map((u: any) => (
          <div key={u.id} className="border-b py-1 text-xs last:border-0">
            {editingUserId === u.id ? (
              <div className="flex items-center gap-1">
                <Input value={editUserName} onChange={e => setEditUserName(e.target.value)} placeholder="పేరు" className="h-7 flex-1 text-xs" />
                <Input value={editUserPhone} onChange={e => setEditUserPhone(e.target.value)} placeholder="ఫోన్" className="h-7 w-28 text-xs" />
                <Button size="icon" className="size-7 shrink-0" onClick={() => void saveUserEdit(u.id)}><Check className="size-3.5" /></Button>
                <Button variant="outline" size="icon" className="size-7 shrink-0" onClick={() => setEditingUserId(null)}><X className="size-3.5" /></Button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <span className="min-w-0 flex-1 truncate">{u.full_name || "—"} · {u.phone || "—"}</span>
                <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  Prime
                  <input type="checkbox" className="size-4" checked={Boolean(u.is_prime)} onChange={(e) => void togglePrime(u.id, e.target.checked)} />
                </label>
                <Button variant="outline" size="icon" className="size-6 shrink-0" aria-label="సభ్యుడి పేరు మార్చండి" onClick={() => { setEditingUserId(u.id); setEditUserName(u.full_name || ''); setEditUserPhone(u.phone || ''); }}><Pencil className="size-3" /></Button>
                <Button variant="destructive" size="icon" className="size-6 shrink-0" aria-label="సభ్యుడిని తొలగించండి" onClick={() => void deleteUser(u.id)}><Trash2 className="size-3" /></Button>
              </div>
            )}
          </div>
        ))}
      </div>

      <AdminScannerUpload />

      <div className="flex items-center justify-between gap-2 pt-1">
        <h3 id="admin-posts" className="scroll-mt-4 text-sm font-bold">
          {list ? `${DASHBOARD_LIST_LABELS[list]} (${shown.length})` : 'అన్ని పోస్ట్‌లు · All posts'}
        </h3>
        <Button size="sm" className="h-7 gap-1 px-2 text-xs" onClick={() => setAddingPost(v => !v)}>
          <Plus className="size-3.5" /> కొత్త పోస్ట్
        </Button>
      </div>

      {addingPost && (
        <div className="space-y-1.5 rounded border bg-card p-2">
          <p className="text-xs font-semibold">కొత్త ప్రకటన చేర్చండి</p>
          <Input value={newPostTitle} onChange={e => setNewPostTitle(e.target.value)} placeholder="ప్రకటన పేరు / వివరాలు" className="h-7 text-xs" />
          <Input value={newPostPhone} onChange={e => setNewPostPhone(e.target.value)} placeholder="ఫోన్ నంబర్ (ఐచ్ఛికం)" className="h-7 text-xs" />
          <div className="flex gap-1.5">
            <Button size="sm" className="h-7 text-xs" onClick={() => void createQuickPost()}>సేవ్ చేయండి</Button>
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setAddingPost(false)}>రద్దు</Button>
          </div>
        </div>
      )}

      {list && (
        <div className="flex flex-wrap gap-1.5">
          <Button asChild variant="outline" size="sm" className="h-7 text-xs"><Link to="/admin" search={{}}>అన్ని పోస్ట్‌లు చూపండి</Link></Button>
          <PublicListLink list={list} />
        </div>
      )}

      {postsError && (
        <div role="alert" className="space-y-1.5 rounded border p-2 text-xs">
          <p>పోస్టులు రాలేదు. మళ్లీ ప్రయత్నించండి.</p>
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => void refetch()}>మళ్లీ ప్రయత్నించండి</Button>
        </div>
      )}

      {!postsError && data && shown.length === 0 && <p className="text-xs text-muted-foreground">ఈ జాబితాలో ఇంకా ప్రకటనలు లేవు</p>}

      {shown.map((p) => (
        <div key={p.id} className="space-y-1 rounded border p-2">
          <p className="break-words text-xs font-semibold" translate="no">
            {data?.people.find(u => u.id === p.user_id)?.full_name || 'సభ్యుడు'} · గంట కొట్టినవారు: {activity?.bells.find(b => b.post_id === p.id)?.count ?? 0}
          </p>

          {editingPostId === p.id ? (
            <div className="space-y-1.5 rounded bg-muted/40 p-2">
              <Input value={editPostTitle} onChange={e => setEditPostTitle(e.target.value)} placeholder="పోస్ట్ పేరు" className="h-7 text-xs" />
              <div className="flex items-center gap-2 text-xs">
                <span>స్థితి:</span>
                <select value={editPostStatus} onChange={e => setEditPostStatus(e.target.value as 'active' | 'closed')} className="h-7 rounded border bg-background px-2 text-xs">
                  <option value="active">Active (కనిపించేలా)</option>
                  <option value="closed">Closed (మూసివేయి)</option>
                </select>
              </div>
              <div className="flex gap-1.5">
                <Button size="sm" className="h-7 text-xs" onClick={() => void savePostEdit(p.id)}>Save</Button>
                <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setEditingPostId(null)}>Cancel</Button>
              </div>
            </div>
          ) : (
            <PostCard
              key={p.id}
              post={p}
              actions={
                <>
                  <span className="flex-1 self-center text-[11px] text-muted-foreground">
                    {jobIsVisible(p) ? 'కనిపిస్తోంది' : p.status === 'active' ? 'వేచి ఉంది' : 'మూసివేశారు'} · {new Date(p.created_at).toLocaleDateString("en-IN")}
                  </span>
                  <Button variant="outline" size="sm" className="h-7 gap-1 px-2 text-xs" onClick={() => { setEditingPostId(p.id); setEditPostTitle((p as { title?: string }).title || ''); setEditPostStatus(p.status === 'closed' ? 'closed' : 'active'); }}>
                    <Pencil className="size-3" /> Edit
                  </Button>
                  <Button variant="destructive" size="sm" className="h-7 gap-1 px-2 text-xs" onClick={() => void del(p.id)}>
                    <Trash2 className="size-3" /> Delete
                  </Button>
                </>
              }
            />
          )}
        </div>
      ))}
    </div>
  );
}

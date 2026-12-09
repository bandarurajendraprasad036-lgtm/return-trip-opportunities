import { useState, useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Inbox, Briefcase, Image, PlusCircle, MessageCircle, Bell, Pencil, Megaphone, Plus, Trash2 } from "lucide-react";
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
import { toast } from "sonner";

const DEFAULT_MULTI_LANG_SCRIPT =
  "🌐 భాషా సదుపాయం: మీరు భారతదేశంలోని ఏ రాష్ట్రానికి వెళ్లినా (మహారాష్ట్ర, ఒడిశా, కర్ణాటక, తమిళనాడు మొదలైనవి), మీరు మీ తెలుగు భాషలో చాట్ చేస్తే అవతలి వారికి వారి ప్రాంతీయ భాషలో కనిపిస్తుంది — అలాగే వారు తమ భాషలో పంపిన మెసేజ్ మీకు తిరిగి స్వచ్ఛమైన తెలుగులో అర్థమయ్యేలా కనిపిస్తుంది!";

export const Route = createFileRoute("/_authenticated/dashboard")({
  validateSearch: (s: Record<string, unknown>): { view?: 'chat' | 'chats' | 'notifications' | undefined; peer?: string | undefined; post?: string | undefined } => ({
    view: s['view'] === 'chat' || s['view'] === 'chats' || s['view'] === 'notifications' ? s['view'] : undefined,
    peer: z.string().uuid().safeParse(s['peer']).success ? String(s['peer']) : undefined,
    post: z.string().uuid().safeParse(s['post']).success ? String(s['post']) : undefined,
  }),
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
  const qc = useQueryClient();

  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [scriptDraft, setScriptDraft] = useState('');
  const [addingNewScript, setAddingNewScript] = useState(false);
  const [newScriptText, setNewScriptText] = useState('');

  const [editingMyNote, setEditingMyNote] = useState(false);
  const [myNote, setMyNote] = useState('');

  useEffect(() => {
    if (me?.id) {
      setMyNote(localStorage.getItem(`gayatri-user-note-${me.id}`) || '');
    }
  }, [me?.id]);

  const { data, isError: countsError, refetch: refetchCounts } = useQuery({
    queryKey: ["dashboard", me?.id],
    enabled: !!me,
    refetchInterval: 30000,
    queryFn: async () => {
      if (!me) return null;
      const [postResult, unreadResult, noticeResult, scriptResult, ...bellResults] = await Promise.all([
        supabase.from("posts").select(POST_LIST_COLUMNS).eq("user_id", me.id),
        supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", me.id).eq("is_read", false),
        supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", me.id),
        supabase.from("app_settings").select("value").eq("key", "user_dashboard_script").maybeSingle(),
        ...BELL_BOARD_SECTIONS.map(section => supabase.rpc('my_incoming_bells', { _section: section })),
      ]);
      if (postResult.error) throw postResult.error;
      if (unreadResult.error) throw unreadResult.error;
      if (noticeResult.error) throw noticeResult.error;
      const bells = new Set<string>();
      for (const r of bellResults) {
        if (r.error) throw r.error;
        for (const row of r.data ?? []) bells.add(`${row.source}:${row.id}`);
      }
      const posts = (postResult.data ?? []) as Post[];
      const rawScript = scriptResult.data?.value?.trim() || DEFAULT_MULTI_LANG_SCRIPT;
      const scriptBlocks = rawScript.split('\n---\n').map(s => s.trim()).filter(Boolean);

      return {
        posts: posts.filter(p => jobIsVisible(p)).length,
        allPosts: posts.length,
        counts: dashboardCounts(posts),
        unread: unreadResult.count ?? 0,
        notices: noticeResult.count ?? 0,
        bells: bells.size,
        scriptBlocks,
      };
    },
  });

  const persistScriptBlocks = async (updatedBlocks: string[]) => {
    const joined = updatedBlocks.join('\n---\n');
    const { error } = await supabase
      .from('app_settings')
      .upsert({ key: 'user_dashboard_script', value: joined }, { onConflict: 'key' });
    if (error) {
      toast.error('స్క్రిప్ట్ సేవ్ కాలేదు');
      return false;
    }
    toast.success('యూజర్ డాష్‌బోర్డ్ స్క్రిప్ట్ అప్‌డేట్ అయింది');
    await qc.invalidateQueries({ queryKey: ["dashboard"] });
    return true;
  };

  const handleSaveEditedBlock = async (idx: number) => {
    const current = [...(data?.scriptBlocks ?? [])];
    if (!scriptDraft.trim()) return;
    current[idx] = scriptDraft.trim();
    if (await persistScriptBlocks(current)) {
      setEditingIndex(null);
      setScriptDraft('');
    }
  };

  const handleAddNewBlock = async () => {
    if (!newScriptText.trim()) return;
    const current = [...(data?.scriptBlocks ?? []), newScriptText.trim()];
    if (await persistScriptBlocks(current)) {
      setAddingNewScript(false);
      setNewScriptText('');
    }
  };

  const handleDeleteBlock = async (idx: number) => {
    if (!confirm('ఈ నోటీసు / స్క్రిప్ట్ తొలగించాలా?')) return;
    const current = (data?.scriptBlocks ?? []).filter((_, i) => i !== idx);
    await persistScriptBlocks(current);
  };

  const saveMyPersonalNote = () => {
    if (!me?.id) return;
    localStorage.setItem(`gayatri-user-note-${me.id}`, myNote.trim());
    setEditingMyNote(false);
    toast.success('మీ నోట్స్ భద్రపడ్డాయి');
  };

  const tile = "flex flex-col items-center gap-1 rounded-xl border bg-card p-4 text-center font-semibold shadow-card";

  if (view) {
    return (
      <>
        <CallManager />
        <div className="border-b p-3">
          <Button asChild variant="outline" data-subscription-exempt>
            <Link to="/dashboard" search={{}}>నా పేజీ</Link>
          </Button>
        </div>
        {view === 'chat' && peer ? (
          <DashboardChat key={`${peer}-${post}`} userId={peer} postId={post} />
        ) : view === 'notifications' ? (
          <DashboardNotifications />
        ) : (
          <DashboardChats />
        )}
      </>
    );
  }
  return (
    <div className="space-y-4 p-4">
      <CallManager />

      {me?.isAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 p-2">
          <span className="text-xs font-bold text-primary">అడ్మిన్ మోడ్: యూజర్ డాష్‌బోర్డ్ స్క్రిప్ట్ ఎడిట్ చేయవచ్చు</span>
          <div className="flex gap-1.5">
            <Button type="button" size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs" onClick={() => setAddingNewScript(v => !v)}>
              <Plus className="size-3" /> Add Script
            </Button>
            <Button asChild variant="default" size="sm" className="h-7 px-2 text-xs">
              <Link to="/admin" search={{}}>నిర్వాహకులు (Admin)</Link>
            </Button>
          </div>
        </div>
      )}

      {addingNewScript && me?.isAdmin && (
        <div className="space-y-2 rounded-xl border border-primary bg-card p-3">
          <p className="text-xs font-bold">కొత్త నోటీసు / స్క్రిప్ట్ యాడ్ చేయండి:</p>
          <textarea
            rows={3}
            value={newScriptText}
            onChange={e => setNewScriptText(e.target.value)}
            placeholder="యూజర్లందరికీ కనిపించాల్సిన కొత్త సమాచారం రాయండి..."
            className="w-full rounded-md border bg-background p-2 text-sm"
          />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => void handleAddNewBlock()}>Save</Button>
            <Button size="sm" variant="outline" onClick={() => setAddingNewScript(false)}>Cancel</Button>
          </div>
        </div>
      )}

      {(data?.scriptBlocks ?? [DEFAULT_MULTI_LANG_SCRIPT]).map((block, idx) => (
        <section key={idx} className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-sm font-bold text-amber-900 dark:text-amber-200">
              <Megaphone className="size-4 shrink-0" />
              ముఖ్య సూచన · Notice {idx + 1}
            </p>
            {me?.isAdmin && (
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1 px-2 text-xs"
                  onClick={() => {
                    if (editingIndex === idx) {
                      setEditingIndex(null);
                    } else {
                      setEditingIndex(idx);
                      setScriptDraft(block);
                    }
                  }}
                >
                  <Pencil className="size-3" /> Edit
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => void handleDeleteBlock(idx)}
                >
                  <Trash2 className="size-3" />
                </Button>
              </div>
            )}
          </div>

          {editingIndex === idx && me?.isAdmin ? (
            <div className="space-y-2">
              <textarea
                rows={4}
                value={scriptDraft}
                onChange={e => setScriptDraft(e.target.value)}
                className="w-full rounded-md border bg-background p-2 text-sm"
              />
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void handleSaveEditedBlock(idx)}>సేవ్ చేయండి · Save</Button>
                <Button size="sm" variant="outline" onClick={() => setEditingIndex(null)}>Cancel</Button>
              </div>
            </div>
          ) : (
            <p className="whitespace-pre-wrap text-sm">{block}</p>
          )}
        </section>
      ))}

      <DashboardGroups />

      <div className="flex items-center gap-3 rounded-xl bg-card p-4 shadow-card">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-accent text-2xl font-bold text-accent-foreground">
          {(me?.profile?.full_name || "?").charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1 break-words">
          <p className="text-xl font-bold">{me?.profile?.full_name || "—"}</p>
          <p className="text-sm text-muted-foreground">
            📞 {me?.profile?.phone} · 📍 {me?.profile?.location || "—"}
          </p>
        </div>
      </div>

      <section className="space-y-2 rounded-xl border bg-card p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold">📝 నా నోట్స్ · My Notes</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1 px-2.5 text-xs"
            onClick={() => setEditingMyNote(v => !v)}
          >
            <Pencil className="size-3.5" />
            {editingMyNote ? 'మూసివేయి' : 'Edit'}
          </Button>
        </div>
        {editingMyNote ? (
          <div className="space-y-2">
            <textarea
              rows={3}
              value={myNote}
              onChange={e => setMyNote(e.target.value)}
              placeholder="మీ పనులు, వాహనం వివరాలు లేదా రిమైండర్లు ఇక్కడ రాసుకోండి..."
              className="w-full rounded-md border bg-background p-2 text-sm"
            />
            <Button size="sm" onClick={saveMyPersonalNote}>
              నోట్స్ సేవ్ చేయండి · Save
            </Button>
          </div>
        ) : (
          <p className="whitespace-pre-wrap text-sm text-muted-foreground">
            {myNote || 'మీ సొంత నోట్స్ రాసుకోవడానికి కుడివైపు Edit నొక్కండి.'}
          </p>
        )}
      </section>

      {countsError && (
        <div role="alert" className="rounded-xl border p-3">
          <p>మీ ఖాతా గణాంకాలు రాలేదు · Your account counts could not load</p>
          <Button variant="outline" onClick={() => void refetchCounts()}>
            మళ్లీ ప్రయత్నించండి · Retry
          </Button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Link to="/my-posts" search={{}} className={tile}>
          <Briefcase className="size-7 text-primary" />
          <span className="text-2xl" translate="no">{data?.allPosts ?? '—'}</span>
          నా పోస్ట్‌లు · My posts
          <span className="text-sm font-normal text-muted-foreground">
            ఇప్పుడు కనిపించేవి: <span translate="no">{data?.posts ?? '—'}</span>
          </span>
        </Link>
        <Link to="/notifications" search={{}} className={tile}>
          <Inbox className="size-7 text-primary" />
          <span className="text-2xl" translate="no">{data?.unread ?? '—'}</span>
          కొత్త అలర్ట్స్ · New alerts
          <span className="text-sm font-normal text-muted-foreground">
            మొత్తం సందేశాలు: <span translate="no">{data?.notices ?? '—'}</span>
          </span>
        </Link>
        <a href="#my-bells" className={tile}>
          <Bell className="size-7 text-primary" />
          <span className="text-2xl" translate="no">{data?.bells ?? '—'}</span>
          నాకు గంట కొట్టినవారు
        </a>
        <Link to="/post/new" className={tile}>
          <PlusCircle className="size-7 text-primary" />
          కొత్త పోస్ట్ · New post
        </Link>
        <Link to="/service-profile" className={tile}>
          <Image className="size-7 text-primary" />
          నా ఫోటోలు · My photos
        </Link>
        <Link to="/chats" className={tile}>
          <MessageCircle className="size-7 text-primary" />
          నా సంభాషణలు
        </Link>
      </div>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">నా ప్రకటనల లెక్కలు</h2>
        <p className="text-sm text-muted-foreground">
          పెద్ద సంఖ్య = మీరు నమోదు చేసినవి. నొక్కితే ఆ ప్రకటనలు తెరుచుకుంటాయి.
        </p>
        <DashboardCountCards counts={data?.counts} to="/my-posts" />
      </section>

      <section id="my-bells" className="scroll-mt-4 space-y-3 border-y py-4">
        <h2 className="text-xl font-bold">గంట కొట్టిన వాళ్ళు</h2>
        {BELL_BOARD_SECTIONS.map(section => (
          <details key={section} open>
            <summary className="cursor-pointer py-3 text-lg font-bold">
              {BELL_BOARD_LABELS[section]}
            </summary>
            <IncomingBellList section={section} hideEmpty />
          </details>
        ))}
      </section>

      <InstallButton />
      <AccountProfile />
      <Prime99Payment />
      <NotificationSettings />
      <CommunicationSettings />
    </div>
  );
}

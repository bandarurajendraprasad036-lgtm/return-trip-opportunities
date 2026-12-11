import { useState, useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Inbox,
  Briefcase,
  Image,
  PlusCircle,
  MessageCircle,
  Bell,
  Pencil,
  Megaphone,
  Plus,
  Trash2,
  ShieldCheck,
  Save,
  X,
} from "lucide-react";
import { BELL_BOARD_LABELS, BELL_BOARD_SECTIONS } from "@/lib/bell-board";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useMe } from "@/lib/session";
import { InstallButton } from "@/components/AppHelpers";
import { AccountProfile } from "@/components/AccountProfile";
import { NotificationSettings } from "@/components/NotificationSettings";
import { Prime99Payment } from "@/components/Prime99Payment";
import { DashboardChat } from "@/components/DashboardChatView";
import { DashboardChats } from "@/components/DashboardChatsView";
import { DashboardNotifications } from "@/components/DashboardNotificationsView";
import { CallManager } from "@/components/CallManager";
import { CommunicationSettings } from "@/components/CommunicationSettings";
import { IncomingBellList } from "@/components/IncomingBellList";
import { z } from "zod";
import { DashboardGroups } from "@/components/DashboardGroups";
import { POST_LIST_COLUMNS } from "@/lib/post-access";
import { DashboardMyItems } from "@/components/DashboardMyItems";
import type { Post } from "@/components/PostCard";
import { jobIsVisible } from "@/lib/post-publication";
import { dashboardCounts } from "@/lib/dashboard-counts";
import { DashboardCountCards } from "@/components/DashboardCountCards";
import { toast } from "sonner";

const DEFAULT_MULTI_LANG_SCRIPT =
  "🌐 భాషా సదుపాయం: మీరు భారతదేశంలోని ఏ రాష్ట్రానికి వెళ్లినా (మహారాష్ట్ర, ఒడిశా, కర్ణాటక, తమిళనాడు మొదలైనవి), మీరు మీ తెలుగు భాషలో చాట్ చేస్తే అవతలి వారికి వారి ప్రాంతీయ భాషలో కనిపిస్తుంది — అలాగే వారు తమ భాషలో పంపిన మెసేజ్ మీకు తిరిగి స్వచ్ఛమైన తెలుగులో అర్థమయ్యేలా కనిపిస్తుంది!";

export const Route = createFileRoute("/_authenticated/dashboard")({
  validateSearch: (
    s: Record<string, unknown>
  ): {
    view?: "chat" | "chats" | "notifications" | undefined;
    peer?: string | undefined;
    post?: string | undefined;
  } => ({
    view:
      s["view"] === "chat" || s["view"] === "chats" || s["view"] === "notifications"
        ? s["view"]
        : undefined,
    peer: z.string().uuid().safeParse(s["peer"]).success
      ? String(s["peer"])
      : undefined,
    post: z.string().uuid().safeParse(s["post"]).success
      ? String(s["post"])
      : undefined,
  }),
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "నా పేజీ · My Dashboard — గాయత్రి వన్ · Gayatri One" },
      {
        name: "description",
        content:
          "Your profile, posts, alerts and quick actions on గాయత్రి వన్ · Gayatri One.",
      },
      { property: "og:title", content: "My Dashboard — గాయత్రి వన్ · Gayatri One" },
      {
        property: "og:description",
        content:
          "Your profile, posts, alerts and quick actions on గాయత్రి వన్ · Gayatri One.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { view, peer, post } = Route.useSearch();
  const { data: me } = useMe();
  const qc = useQueryClient();

  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [scriptDraft, setScriptDraft] = useState("");
  const [addingNewScript, setAddingNewScript] = useState(false);
  const [newScriptText, setNewScriptText] = useState("");

  const [editingMyNote, setEditingMyNote] = useState(false);
  const [myNote, setMyNote] = useState("");

  useEffect(() => {
    if (me?.id) {
      setMyNote(localStorage.getItem(`gayatri-user-note-${me.id}`) || "");
    }
  }, [me?.id]);

  const {
    data,
    isError: countsError,
    refetch: refetchCounts,
  } = useQuery({
    queryKey: ["dashboard", me?.id],
    enabled: !!me,
    refetchInterval: 30000,
    queryFn: async () => {
      if (!me) return null;
      const [
        postResult,
        unreadResult,
        noticeResult,
        scriptResult,
        ...bellResults
      ] = await Promise.all([
        supabase.from("posts").select(POST_LIST_COLUMNS).eq("user_id", me.id),
        supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", me.id)
          .eq("is_read", false),
        supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", me.id),
        supabase
          .from("app_settings")
          .select("value")
          .eq("key", "user_dashboard_script")
          .maybeSingle(),
        ...BELL_BOARD_SECTIONS.map((section) =>
          supabase.rpc("my_incoming_bells", { _section: section })
        ),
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
      const rawScript =
        scriptResult.data?.value?.trim() || DEFAULT_MULTI_LANG_SCRIPT;
      const scriptBlocks = rawScript
        .split("\n---\n")
        .map((s) => s.trim())
        .filter(Boolean);

      return {
        posts: posts.filter((p) => jobIsVisible(p)).length,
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
    const joined = updatedBlocks.join("\n---\n");
    const { error } = await supabase
      .from("app_settings")
      .upsert(
        { key: "user_dashboard_script", value: joined },
        { onConflict: "key" }
      );
    if (error) {
      toast.error("స్క్రిప్ట్ సేవ్ కాలేదు");
      return false;
    }
    toast.success("యూజర్ డాష్‌బోర్డ్ స్క్రిప్ట్ అప్‌డేట్ అయింది");
    await qc.invalidateQueries({ queryKey: ["dashboard"] });
    return true;
  };

  const handleSaveEditedBlock = async (idx: number) => {
    const current = [...(data?.scriptBlocks ?? [])];
    if (!scriptDraft.trim()) return;
    current[idx] = scriptDraft.trim();
    if (await persistScriptBlocks(current)) {
      setEditingIndex(null);
      setScriptDraft("");
    }
  };

  const handleAddNewBlock = async () => {
    if (!newScriptText.trim()) return;
    const current = [...(data?.scriptBlocks ?? []), newScriptText.trim()];
    if (await persistScriptBlocks(current)) {
      setAddingNewScript(false);
      setNewScriptText("");
    }
  };

  const handleDeleteBlock = async (idx: number) => {
    if (!confirm("ఈ నోటీసు / స్క్రిప్ట్ తొలగించాలా?")) return;
    const current = (data?.scriptBlocks ?? []).filter((_, i) => i !== idx);
    await persistScriptBlocks(current);
  };

  const saveMyPersonalNote = () => {
    if (!me?.id) return;
    localStorage.setItem(`gayatri-user-note-${me.id}`, myNote.trim());
    setEditingMyNote(false);
    toast.success("మీ నోట్స్ భద్రపడ్డాయి");
  };

  const tile =
    "flex flex-col items-center gap-1 rounded-xl border bg-card p-4 text-center font-semibold shadow-card";

  if (view) {
    return (
      <>
        <CallManager />
        <div className="flex items-center justify-between border-b p-3">
          <Button asChild variant="outline" data-subscription-exempt>
            <Link to="/dashboard" search={{}}>
              నా పేజీ
            </Link>
          </Button>
          {me?.isAdmin && (
            <Button asChild variant="secondary" size="sm" className="gap-1 text-xs">
              <Link to="/admin" search={{}}>
                <ShieldCheck className="size-3.5 text-primary" /> అడ్మిన్ ప్యానెల్
              </Link>
            </Button>
          )}
        </div>
        {view === "chat" && peer ? (
          <DashboardChat key={`${peer}-${post}`} userId={peer} postId={post} />
        ) : view === "notifications" ? (
          <DashboardNotifications />
        ) : (
          <DashboardChats />
        )}
      </>
    );
  }
  return (
    <div className="space-y-4 p-4 pb-24">
      <CallManager />

      {me?.isAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/40 bg-primary/10 p-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary" />
            <span className="text-xs font-bold text-primary">
              అడ్మిన్ మోడ్ యాక్టివ్
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1 px-2 text-xs"
              onClick={() => setAddingNewScript((v) => !v)}
            >
              <Plus className="size-3" /> Add Script
            </Button>
            <Button
              asChild
              size="sm"
              variant="default"
              className="h-7 gap-1 px-2.5 text-xs"
            >
              <Link to="/admin" search={{}}>
                <ShieldCheck className="size-3.5" /> Admin Panel
              </Link>
            </Button>
          </div>
        </div>
      )}

      {me?.isAdmin && addingNewScript && (
        <div className="space-y-2 rounded-xl border bg-card p-3">
          <p className="text-xs font-bold">కొత్త నోటీసు / స్క్రిప్ట్ జోడించండి</p>
          <textarea
            className="min-h-[80px] w-full rounded-lg border bg-background p-2 text-xs"
            value={newScriptText}
            onChange={(e) => setNewScriptText(e.target.value)}
            placeholder="ఇక్కడ సమాచారం రాయండి..."
          />
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              className="h-7 gap-1 text-xs"
              onClick={handleAddNewBlock}
            >
              <Save className="size-3" /> సేవ్ చేయండి
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => {
                setAddingNewScript(false);
                setNewScriptText("");
              }}
            >
              రద్దు
            </Button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {(data?.scriptBlocks ?? [DEFAULT_MULTI_LANG_SCRIPT]).map((block, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-primary/25 bg-primary/5 p-3 text-xs leading-relaxed"
          >
            {editingIndex === idx ? (
              <div className="space-y-2">
                <textarea
                  className="min-h-[80px] w-full rounded-lg border bg-background p-2 text-xs"
                  value={scriptDraft}
                  onChange={(e) => setScriptDraft(e.target.value)}
                />
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 gap-1 text-xs"
                    onClick={() => handleSaveEditedBlock(idx)}
                  >
                    <Save className="size-3" /> సేవ్
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setEditingIndex(null)}
                  >
                    రద్దు
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <Megaphone className="mt-0.5 size-4 shrink-0 text-primary" />
                  <p className="whitespace-pre-wrap">{block}</p>
                </div>
                {me?.isAdmin && (
                  <div className="flex shrink-0 gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-1.5"
                      onClick={() => {
                        setEditingIndex(idx);
                        setScriptDraft(block);
                      }}
                    >
                      <Pencil className="size-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-1.5 text-destructive"
                      onClick={() => handleDeleteBlock(idx)}
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {data?.counts && (
        <DashboardCountCards
          counts={data.counts}
          isError={countsError}
          onRetry={() => void refetchCounts()}
        />
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Link to="/post/new" className={tile}>
          <PlusCircle className="size-6 text-primary" />
          <span className="text-xs">కొత్త పోస్ట్</span>
        </Link>

        <Link to="/dashboard" search={{ view: "chats" }} className={tile}>
          <MessageCircle className="size-6 text-blue-600" />
          <span className="text-xs">
            చాట్స్ {data?.unread ? `(${data.unread})` : ""}
          </span>
        </Link>

        <Link to="/dashboard" search={{ view: "notifications" }} className={tile}>
          <Bell className="size-6 text-amber-600" />
          <span className="text-xs">
            నోటిఫికేషన్లు {data?.notices ? `(${data.notices})` : ""}
          </span>
        </Link>

        <Link to="/my-posts" className={tile}>
          <Briefcase className="size-6 text-emerald-600" />
          <span className="text-xs">నా పోస్టులు ({data?.posts ?? 0})</span>
        </Link>

        <Link to="/feed" search={{ module: "vehicle" }} className={tile}>
          <Inbox className="size-6 text-purple-600" />
          <span className="text-xs">బెల్స్ ({data?.bells ?? 0})</span>
        </Link>

        {me?.isAdmin ? (
          <Link
            to="/admin"
            search={{}}
            className={`${tile} border-primary/40 bg-primary/5 text-primary`}
          >
            <ShieldCheck className="size-6 text-primary" />
            <span className="text-xs">అడ్మిన్ ప్యానెల్</span>
          </Link>
        ) : (
          <Link to="/feed" search={{}} className={tile}>
            <Image className="size-6 text-rose-600" />
            <span className="text-xs">ఫీడ్ చూడండి</span>
          </Link>
        )}
      </div>

      <section className="space-y-2 rounded-xl border bg-card p-3 text-xs">
        <div className="flex items-center justify-between">
          <p className="font-bold">నా వ్యక్తిగత నోట్స్ · My Notes</p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            onClick={() => setEditingMyNote((v) => !v)}
          >
            <Pencil className="size-3" /> {editingMyNote ? "మూసివేయి" : "ఎడిట్"}
          </Button>
        </div>
        {editingMyNote ? (
          <div className="space-y-2">
            <textarea
              className="min-h-[70px] w-full rounded-lg border bg-background p-2 text-xs"
              value={myNote}
              onChange={(e) => setMyNote(e.target.value)}
              placeholder="మీ వ్యక్తిగత నోట్స్ ఇక్కడ సేవ్ చేసుకోండి..."
            />
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs"
              onClick={saveMyPersonalNote}
            >
              సేవ్ చేయండి
            </Button>
          </div>
        ) : (
          <p className="whitespace-pre-wrap text-muted-foreground">
            {myNote || "ఇంకా ఎలాంటి నోట్స్ సేవ్ చేయలేదు."}
          </p>
        )}
      </section>

      <div className="space-y-3">
        {BELL_BOARD_SECTIONS.map((section) => (
          <div key={section} className="space-y-1">
            <p className="px-1 text-xs font-bold text-muted-foreground">
              {BELL_BOARD_LABELS[section]}
            </p>
            <IncomingBellList section={section} />
          </div>
        ))}
      </div>

      <DashboardGroups />
      <Prime99Payment />
      {me && <DashboardMyItems userId={me.id} />}
      <AccountProfile />
      <CommunicationSettings />
      <NotificationSettings />

      <div className="pt-2">
        <InstallButton />
      </div>
    </div>
  );
}

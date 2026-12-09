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

      {/* అడ్మిన్ కంట్రోల్ బార్ & అడ్మిన్ ప్యానెల్ లింక్ */}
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
                <ShieldCheck className="size-3.5" /> Admin Panel →
              </Link>
            </Button>
          </div>
        </div>
      )}

      {/* కొత్త స్క్రిప్ట్ యాడ్ బాక్స్ (అడ్మిన్ కోసం) */}
      {me?.isAdmin && addingNewScript && (
        <div className="space-y-2 rounded-xl border bg-card p-3">
          <p className="text-xs font-bold">కొత్త నోటీసు / స్క్రిప్ట్ జోడించండి</p>
          <textarea

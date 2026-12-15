import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from 'sonner';
import { isStandalone, promptInstall, useInstallPrompt } from '@/lib/install-prompt';
import { pushPolicy } from '@/lib/push-rules';
import { safeLocal } from '@/lib/safe-storage';

/** Download App: one touch opens the browser's own "Install Gayatri One" pop-up (icon goes on the home screen). */
export function InstallButton({ compact = false, remind = false, homeRow = false }: { compact?: boolean; remind?: boolean; homeRow?: boolean }) {
  const prompt = useInstallPrompt();
  const [installed, setInstalled] = useState(false);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    setTouched(safeLocal.getItem('gayatri-download-touched') === '1');
    setInstalled(isStandalone());
    const done = () => setInstalled(true);
    window.addEventListener("appinstalled", done);
    return () => window.removeEventListener("appinstalled", done);
  }, []);
  return (
    <Button variant="outline" aria-label={installed ? 'ఫోన్‌లో ఉంది' : 'ఫోన్‌లో పెట్టుకోండి'} title={installed ? 'ఫోన్‌లో ఉంది' : 'ఫోన్‌లో పెట్టుకోండి'} className={`${homeRow ? 'home-action' : compact ? 'gold-ring shrink-0 p-0' : 'h-auto min-h-14 w-full whitespace-normal border-2 border-secondary px-3 py-3'} ${remind && !touched && !installed ? 'homeRow-reminder' : ''}`} onClick={async () => {
      setTouched(true);
      safeLocal.setItem('gayatri-download-touched', '1');
      if (installed) { toast.info('ఈ ఫోన్‌లో ఇప్పటికే ఉంది'); return; }
      const outcome = await promptInstall();
      if (outcome === 'accepted') toast.success('గాయత్రి వన్ మీ హోమ్ స్క్రీన్‌పై వస్తోంది');
      // iPhone browsers have no install pop-up; a single short line instead of the old instructions.
      else if (outcome === 'unavailable' && /iPad|iPhone|iPod/.test(navigator.userAgent)) toast.info('Share నొక్కి “Add to Home Screen” ఎంచుకోండి');
      else if (outcome === 'unavailable') toast.info('ఈ ఫోన్‌లో ఇప్పటికే ఉంది లేదా కొద్దిసేపట్లో మళ్ళీ టచ్ చేయండి');
    }} data-ready={prompt ? 'true' : 'false'}>
      <Download className="size-5 shrink-0" />{(!compact || homeRow) && <span className="min-w-0">{homeRow ? 'డౌన్లోడ్' : installed ? 'ఫోన్‌లో ఉంది' : 'డౌన్లోడ్'}</span>}
    </Button>
  );
}

/** Existing message alerts only; permission is requested exclusively by the home bell. */
export function MessagePhoneNotices({ userId }: { userId: string }) {
  useEffect(() => {
    if (typeof Notification === "undefined") return;
    const ch = supabase
      .channel(`push-${userId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, (p) => {
        // Matched alerts now use Firebase push; avoid duplicate phone banners.
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `receiver_id=eq.${userId}` }, async (p) => {
        const m = p.new as { body?: string; needs_admin?: boolean; is_auto?: boolean; sender_id?: string };
        if (Notification.permission !== "granted" || m.is_auto) return;
        const eligibility = await supabase.rpc('my_prime99');
        const free = m.sender_id ? await supabase.rpc('free_work_chat', { _other: m.sender_id }) : null;
        if (free?.data !== true && (eligibility.error || !(eligibility.data as { alerts_ready?: boolean })?.alerts_ready)) return;
        const preferences = await supabase.from('notification_preferences').select('enabled,timezone,quiet_start,quiet_end,always_on').eq('user_id',userId).maybeSingle();
        if (preferences.error || !pushPolicy(new Date(),preferences.data,false).allowed) return;
        const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
        if (isAdmin && !m.needs_admin) return; // admin is alerted only for money questions
        new Notification(isAdmin ? "💰 డబ్బు ప్రశ్న · Payment question" : "కొత్త మెసేజ్ · New message", { body: "గాయత్రి వన్‌లో కొత్త సందేశం ఉంది", icon: "/favicon.svg",silent:true });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [userId]);
  return null;
}

/** Resolves support by UUID, without exposing an admin phone. */
export function useAdminChatTarget() {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    supabase.rpc("support_admin_id").then(({ data }) => setId(data ?? null));
  }, []);
  return id;
}

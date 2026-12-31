import { useState, useEffect } from "react";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2, PhoneCall, Video, FileEdit, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMe } from "@/lib/session";
import { toast } from "sonner";
import { AdminRegionalBroadcast } from "@/components/AdminRegionalBroadcast";
import { AdminTextEditor } from "@/components/AdminTextEditor";
import { AdminDashboardNotices } from "@/components/AdminDashboardNotices";
import { AdminAlertBell } from "@/components/AdminAlertBell";
import { AdminAwardCategories } from "@/components/AdminAwardCategories";
import { AdminCompetitionBoxes } from "@/components/AdminCompetitionBoxes";
import { AdminCompetitionPromo } from "@/components/AdminCompetitionPromo";
import { AdminContactSearch } from "@/components/AdminContactSearch";
import { AdminGrowthOffers, AdminJobSeekerAlert, AdminJobSeekerAnniversaries } from "@/components/AdminGrowthOffers";
import { AdminHomeAnnouncements } from "@/components/AdminHomeAnnouncements";
import { AdminMemberContacts } from "@/components/AdminMemberContacts";
import { AdminRashiShares } from "@/components/AdminRashiShares";
import { AdminNewMembers } from "@/components/AdminNewMembers";
import { AdminCompanyAddress, AdminCustomAnswers } from "@/components/AdminCustomAnswers";
import { AdminBellNotifications } from "@/components/AdminBellNotifications";
import { AdminInbox } from "@/components/AdminInbox";
import { AdminAboutVideos } from "@/components/AdminAboutVideos";
import { AdminHelpVideo } from "@/components/AdminHelpVideo";
import { AdminPendingLeads } from "@/components/AdminPendingLeads";
import { AdminWhatsAppTemplates } from "@/components/AdminWhatsAppTemplates";
import { AdminWhatsAppWelcomeMenu } from "@/components/AdminWhatsAppWelcomeMenu";
import { AdminServiceNumbersSwitch } from "@/components/AdminServiceNumbersSwitch";
import { AdminPlansEditor } from "@/components/AdminPlansEditor";
import { AdminCategoriesManager } from "@/components/AdminCategoriesManager";
import { AdminProfileOptions } from "@/components/AdminProfileOptions";
import { AdminVillageListings } from "@/components/AdminVillageListings";
import { AdminBulkContactsSwitch } from "@/components/AdminBulkContactsSwitch";
import { AdminCompetitionSwitch } from "@/components/AdminCompetitionSwitch";
import { AdminPlanGrant } from '@/components/AdminPlanGrant';
import { InviteWhatsApp } from "@/components/InviteWhatsApp";
import { AdminWhatsAppCampaigns, CAMPAIGNS_QUERY, scheduleWhatsAppCampaign } from "@/components/AdminWhatsAppCampaigns";
import { ADMIN_WHATSAPP_DEFAULT_MESSAGE } from "@/lib/bulk-contacts";
import { AdminListDeletes } from "@/components/AdminListDeletes";
import { sendAdminWhatsApp } from "@/lib/whatsapp-notify";
import { AdminListsEditor } from "@/components/AdminListsEditor";
import { AdminPlacesEditor } from "@/components/AdminPlacesEditor";
import { AdminNotificationSettings } from "@/components/AdminNotificationSettings";
import { AdminNotificationRules } from "@/components/AdminNotificationRules";
import { ProviderContacts } from "@/components/ProviderContacts";
import { DashboardChat } from "@/components/DashboardChatView";
import { CallManager } from "@/components/CallManager";
import { AdminFold, AdminFoldSearch } from "@/components/AdminFold";
import { AdminTestBell } from "@/components/AdminTestBell";
import { AdminOrgChats } from "@/components/AdminOrgChats";
import { z } from "zod";
import { parseDashboardList, type DashboardList } from "@/lib/dashboard-counts";
import { typedMobile } from "@/lib/horoscope-offer";

export const Route = createFileRoute("/_authenticated/admin")({
  validateSearch: (s: Record<string, unknown>): { view?: 'chat' | 'notifications' | undefined; peer?: string | undefined; list?: DashboardList | undefined; chat?: string | undefined } => ({
    view: s['view'] === 'chat' || s['view'] === 'notifications' ? s['view'] : undefined,
    peer: z.string().uuid().safeParse(s['peer']).success ? String(s['peer']) : undefined,
    list: parseDashboardList(s['list']),
    // A "మా సంస్థతో చాట్" bell opens /admin?chat=<member>: that member's thread.
    chat: z.string().uuid().safeParse(s['chat']).success ? String(s['chat']) : undefined,
  }),
  component: Admin,
});

function Admin() {
  const { view, peer, chat } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: me, isLoading } = useMe();
  const qc = useQueryClient();

  const [newCatName, setNewCatName] = useState("");
  const [newCatRare, setNewCatRare] = useState(false);

  const [directName, setDirectName] = useState("");
  const [directService, setDirectService] = useState("");
  const [directTown, setDirectTown] = useState("");
  const [directPhone, setDirectPhone] = useState("");

  const [userScript, setUserScript] = useState("");
  const [adminScript, setAdminScript] = useState("");
  const [editingAdminScript, setEditingAdminScript] = useState(false);

  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editPostTitle, setEditPostTitle] = useState("");
  const [editPostStatus, setEditPostStatus] = useState<"active" | "closed">("active");

  const { data, refetch } = useQuery({
    queryKey: ["admin-panel-data"],
    enabled: !!me?.isAdmin,
    refetchInterval: 10000,
    queryFn: async () => {
      const [{ data: posts }, { count: usersCount }, { data: rotCats }, { data: directList }, { data: settingsRows }] =
        await Promise.all([
          supabase.from("posts").select("id, title, kind, module, location, status, created_at").order("created_at", { ascending: false }).limit(100),
          supabase.from("profiles").select("id", { count: "exact", head: true }),
          supabase.from("rotating_service_categories").select("*").order("created_at", { ascending: false }),
          supabase.from("admin_direct_contacts").select("*").order("created_at", { ascending: false }),
          supabase.from("app_settings").select("key, value").in("key", ["user_dashboard_script", "admin_dashboard_script"]),
        ]);

      return {
        posts: posts ?? [],
        usersCount: usersCount ?? 0,
        rotCats: rotCats ?? [],
        directList: directList ?? [],
        userScript: settingsRows?.find((r) => r.key === "user_dashboard_script")?.value ?? "",
        adminScript: settingsRows?.find((r) => r.key === "admin_dashboard_script")?.value ?? "",
      };
    },
  });

  useEffect(() => {
    if (data?.userScript !== undefined && !userScript) setUserScript(data.userScript);
    if (data?.adminScript !== undefined && !adminScript) setAdminScript(data.adminScript);
  }, [data?.userScript, data?.adminScript]);

  if (isLoading) {
    return <p className="p-6 text-center text-sm">అడ్మిన్ డ్యాష్‌బోర్డ్ లోడ్ అవుతోంది...</p>;
  }

  if (!me?.isAdmin) {
    return (
      <div role="alert" className="space-y-3 p-6 text-center">
        <h1 className="text-lg font-bold text-destructive">అనుమతి నిరాకరించబడింది · Permission Denied</h1>
        <p className="text-sm">ఈ ఖాతాకు అడ్మిన్ పాత్ర (admin role) లేదు.</p>
        <Button asChild variant="outline"><Link to="/admin-login">అడ్మిన్ ప్రవేశం · Admin login</Link></Button>
        <Button asChild variant="outline"><Link to="/">హోమ్ పేజీకి వెళ్ళండి</Link></Button>
      </div>
    );
  }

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

  const addRotatingCategory = async () => {
    if (!newCatName.trim()) return;
    const { error } = await supabase.from("rotating_service_categories").insert({ name: newCatName.trim(), is_rare: newCatRare });
    if (error) { toast.error("కేటగిరీ యాడ్ కాలేదు"); return; }
    setNewCatName("");
    setNewCatRare(false);
    toast.success("కొత్త సర్వీస్ కేటగిరీ యాడ్ అయింది");
    await refetch();
  };

  const addDirectContact = async () => {
    if (!directName.trim() || !directService.trim() || !/^[6-9]\d{9}$/.test(directPhone)) {
      toast.error("పేరు, పని, మరియు 10 అంకెల ఫోన్ నంబర్ ఇవ్వండి");
      return;
    }
    const { error } = await supabase.from("admin_direct_contacts").insert({
      name: directName.trim(),
      service: directService.trim(),
      town: directTown.trim(),
      phone: directPhone.trim(),
    });
    if (error) { toast.error("నంబర్ సేవ్ కాలేదు"); return; }
    setDirectName("");
    setDirectService("");
    setDirectTown("");
    setDirectPhone("");
    toast.success("డైరెక్ట్ ఫోన్/వీడియో కాల్ నంబర్ యాడ్ అయింది");
    await refetch();
  };

  const saveUserScript = async () => {
    const { error } = await supabase.from("app_settings").upsert({ key: "user_dashboard_script", value: userScript }, { onConflict: "key" });
    if (error) { toast.error("స్క్రిప్ట్ సేవ్ కాలేదు"); return; }
    toast.success("యూజర్ డ్యాష్‌బోర్డ్ స్క్రిప్ట్ అప్‌డేట్ అయింది");
    await qc.invalidateQueries();
  };

  const saveAdminScript = async () => {
    const { error } = await supabase.from("app_settings").upsert({ key: "admin_dashboard_script", value: adminScript }, { onConflict: "key" });
    if (error) { toast.error("అడ్మిన్ స్క్రిప్ట్ సేవ్ కాలేదు"); return; }
    setEditingAdminScript(false);
    toast.success("అడ్మిన్ నోట్స్ అప్‌డేట్ అయ్యాయి");
    await qc.invalidateQueries();
  };

  const savePostEdit = async (id: string) => {
    const { error } = await supabase.from("posts").update({ title: editPostTitle.trim(), status: editPostStatus }).eq("id", id);
    if (error) { toast.error("పోస్ట్ అప్‌డేట్ కాలేదు"); return; }
    setEditingPostId(null);
    toast.success("పోస్ట్ అప్‌డేట్ అయింది");
    await refetch();
  };

  const autoSendWhatsApp = async (phones: string[], message: string) => {
    const progress = toast.loading(`వాట్సాప్ పంపుతున్నాం: 0 / ${phones.length}`);
    const accepted = await sendAdminWhatsApp(phones, message, (done, sent) =>
      toast.loading(`వాట్సాప్ పంపుతున్నాం: ${done} / ${phones.length} (పంపినవి ${sent})`, { id: progress }));
    if (accepted.length === phones.length) toast.success(`${accepted.length} నంబర్లకు వాట్సాప్ పంపాం`, { id: progress });
    else toast.warning(`${accepted.length} / ${phones.length} నంబర్లకు మాత్రమే పంపగలిగాం`, { id: progress });
    return accepted;
  };

  const deletePost = async (id: string) => {
    if (!confirm("ఈ ప్రకటన తొలగించాలా?")) return;
    const { error } = await supabase.from("posts").delete().eq("id", id);
    if (error) { toast.error("తొలగించలేకపోయాం"); return; }
    toast.success("ప్రకటన తొలగించబడింది");
    await refetch();
  };
  return (
    <div className="space-y-4 p-3 text-xs">
      <CallManager />
      <div className="flex items-center justify-between gap-2 rounded-xl border bg-card p-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-5 text-primary" />
          <div>
            <h1 className="text-base font-bold">అడ్మిన్ కంట్రోల్ ప్యానెల్</h1>
            <p className="text-[11px] text-muted-foreground">
              వినియోగదారులు: {data?.usersCount ?? 0} · పోస్టులు: {data?.posts.length ?? 0}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <AdminAlertBell />
          <Button asChild variant="outline" size="sm" className="h-8 text-xs">
            <Link to="/admin-settings">సెట్టింగ్స్ · Settings</Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="h-8 text-xs">
            <Link to="/dashboard">యూజర్ డ్యాష్‌బోర్డ్</Link>
          </Button>
        </div>
      </div>


      <AdminOrgChats openMember={chat} onOpenMember={member => void navigate({ search: previous => ({ ...previous, chat: member }) })} />

      <AdminTestBell />

      <AdminJobSeekerAlert />

      <AdminFoldSearch>
      <AdminFold title="📊 2027 రాశి ఫలాలు షేర్ రిపోర్ట్ · Rashi share report" keywords="rashi రాశి share షేర్ 2027 counter కౌంటర్ report రిపోర్ట్ phalalu ఫలాలు"><AdminRashiShares /></AdminFold>
      <AdminFold title="Custom AI Answers (ప్రశ్నలు - సమాధానాలు)" keywords="ai bot బాట్ question ప్రశ్న answer సమాధానం faq custom owner founder ఓనర్"><AdminCustomAnswers /></AdminFold>
      <AdminFold title="కంపెనీ అడ్రస్ (Footer) · Company address" keywords="address అడ్రస్ footer ఫుటర్ office ఆఫీస్ చిరునామా"><AdminCompanyAddress /></AdminFold>
      <AdminFold title="వాట్సాప్ వెల్‌కమ్ మెనూ ('Hi' ఆటో-రిప్లై) · WhatsApp Welcome Menu" keywords="whatsapp వాట్సాప్ hi హాయ్ welcome వెల్కమ్ వేణు menu మెనూ otp ఓటీపీ auto reply ఆటో రిప్లై"><AdminWhatsAppWelcomeMenu /></AdminFold>
      <AdminFold title="3 సర్వీస్ నంబర్లు ON/OFF · Show 3 numbers to free users" keywords="free ఫ్రీ paid పేడ్ service సర్వీస్ numbers నంబర్లు blur share షేర్ switch"><AdminServiceNumbersSwitch /></AdminFold>
      <AdminFold title="బల్క్ కాంటాక్ట్స్ ON/OFF · Bulk contacts" keywords="numbers నంబర్లు switch"><AdminBulkContactsSwitch /></AdminFold>
      <AdminFold title="కాంపిటీషన్ ON/OFF · Competition" keywords="awards voting ఓటింగ్ అవార్డులు reels popup"><AdminCompetitionSwitch /></AdminFold>

      <AdminFold title="పేమెంట్ చేయని వారు · Pending / Unsubscribed Leads" keywords="leads లీడ్స్ pending పెండింగ్ unpaid unsubscribed payment పేమెంట్ follow up"><AdminPendingLeads /></AdminFold>
      <AdminFold title="కొత్త సభ్యుల వివరాలు · New members" keywords="new members కొత్త సభ్యులు login లాగిన్ gmail whatsapp వాట్సాప్ signup joined"><AdminNewMembers /></AdminFold>
      <AdminFold title="ఇన్‌బాక్స్ · Inbox" keywords="messages మెసేజ్ chat చాట్"><AdminInbox /></AdminFold>
      <AdminFold title="గంట నోటిఫికేషన్లు · Bell notifications" keywords="bell గంట notice"><AdminBellNotifications /></AdminFold>
      <AdminFold title="సభ్యులు & డైరెక్టరీ సెర్చ్ · Members & Directory Search" keywords="search సెర్చ్ వెతకండి directory డైరెక్టరీ telephone టెలిఫోన్ numbers నంబర్లు members సభ్యులు mobile"><AdminContactSearch /></AdminFold>
      <AdminFold title="సభ్యుల నంబర్లు · Member contacts" keywords="members phone ఫోన్"><AdminMemberContacts /></AdminFold>
      <AdminFold title="About వీడియోలు · About videos" keywords="video వీడియో"><AdminAboutVideos /></AdminFold>
      <AdminFold title="వాట్సాప్ వీడియో లింక్‌లు (YouTube) · WhatsApp video links" keywords="video వీడియో youtube యూట్యూబ్ link లింక్ whatsapp వాట్సాప్ wasender hi menu మెనూ template రిటర్న్ login లాగిన్"><AdminWhatsAppTemplates /></AdminFold>
  <AdminFold title="హెల్ప్ వీడియో · Help video" keywords="video వీడియో సహాయం"><AdminHelpVideo /></AdminFold>
      <AdminFold title="హోమ్ ప్రకటనలు · Home announcements" keywords="home హోమ్ announcement"><AdminHomeAnnouncements /></AdminFold>
      <AdminFold title="ప్లాన్లు · Plans" keywords="plan price ధర 749 349 membership"><AdminPlansEditor /></AdminFold>
      <AdminFold title="కేటగిరీలు · Categories" keywords="category కేటగిరీ"><AdminCategoriesManager /></AdminFold>
      <AdminFold title="ప్రొఫైల్ పాత్ర & విభాగం · Profile roles & categories" keywords="role పాత్ర category విభాగం కేటగిరీ profile ప్రొఫైల్ add edit delete"><AdminProfileOptions /></AdminFold>
      <AdminFold title="రిఫరల్ ధమాకా & ఉచిత ఆఫర్లు · Referral Dhamaka & Free Offers" keywords="referral రిఫరల్ leaderboard స్కోర్‌బోర్డ్ prize ప్రైజ్ lifetime లైఫ్‌టైమ్ free ఉచితం offer ఆఫర్ jobs జాబ్స్ top 3 broadcast బ్రాడ్‌కాస్ట్"><AdminGrowthOffers /></AdminFold>
      <AdminFold title="ఉద్యోగార్థులు 1 సంవత్సరం · Job seekers after a year" keywords="jobs జాబ్ seeker ఉద్యోగార్థులు charge ఛార్జీ year సంవత్సరం free ఫ్రీ"><AdminJobSeekerAnniversaries /></AdminFold>
      <AdminFold title="WhatsApp Share Poster & Matter · పోటీ బ్యానర్" keywords="poster పోస్టర్ banner బ్యానర్ whatsapp వాట్సాప్ share షేర్ matter మ్యాటర్ ipl image ఫోటో competition"><AdminCompetitionPromo /></AdminFold>
      <AdminFold title="అవార్డులు & ఓటింగ్ · Awards & Voting (పోటీ బాక్స్‌లు + 12 కేటగిరీలు)" keywords="award అవార్డు competition కాంపిటీషన్ పోటీ voting ఓటింగ్ ipl box బాక్స్ victory కేటగిరీలు categories"><div className="flex flex-col gap-4"><AdminCompetitionBoxes /><AdminAwardCategories /></div></AdminFold>
      <AdminFold title="ఊరి నంబర్లు · Village listings" keywords="village ఊరు listings numbers నంబర్లు"><AdminVillageListings /></AdminFold>
      <AdminFold title="ప్లాన్ / అడ్మిన్ పవర్ ఇవ్వండి · Plan grant" keywords="prime ప్రైమ్ permanent 749 admin అడ్మిన్ grant"><AdminPlanGrant /></AdminFold>
      <AdminFold title="వాట్సాప్ మెసేజ్ (Authkey 917995799088) · డైరెక్టరీ సెర్చ్" keywords="whatsapp invite ఆహ్వానం bulk directory డైరెక్టరీ telephone search wasender">
      <InviteWhatsApp bulk onAutoSend={autoSendWhatsApp} defaultMessage={ADMIN_WHATSAPP_DEFAULT_MESSAGE}
        onSchedule={async (phones, message, sendAt) => {
          if (!me) return false;
          const saved = await scheduleWhatsAppCampaign(me.id, phones, message, sendAt);
          if (saved) await qc.invalidateQueries({ queryKey: CAMPAIGNS_QUERY });
          return saved;
        }}
        title="అడ్మిన్: వాట్సాప్ ద్వారా కొత్తవారిని ఆహ్వానించండి (500 నంబర్ల వరకు)" />
      </AdminFold>
      <AdminFold title="వాట్సాప్ క్యాంపెయిన్లు · WhatsApp campaigns" keywords="whatsapp schedule షెడ్యూల్"><AdminWhatsAppCampaigns /></AdminFold>
      <AdminFold title="లిస్ట్ తొలగింపులు · List deletes" keywords="delete తొలగించు"><AdminListDeletes /></AdminFold>

      {/* 1. అడ్మిన్ నోట్స్ / స్క్రిప్ట్ ఎడిటర్ */}
      <AdminFold title="అడ్మిన్ నోట్స్ / స్క్రిప్ట్ · Admin notes" keywords="notes script">
      <section className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1 font-bold">
            <FileEdit className="size-4" /> అడ్మిన్ నోట్స్ / స్క్రిప్ట్
          </p>
          <Button type="button" variant="outline" size="sm" className="h-7 gap-1 px-2 text-xs" onClick={() => setEditingAdminScript((v) => !v)}>
            <Pencil className="size-3" /> {editingAdminScript ? "మూసివేయి" : "Edit"}
          </Button>
        </div>
        {editingAdminScript ? (
          <div className="space-y-2">
            <textarea rows={3} value={adminScript} onChange={(e) => setAdminScript(e.target.value)} className="w-full rounded-md border bg-background p-2 text-xs" />
            <Button size="sm" onClick={() => void saveAdminScript()}>సేవ్ చేయండి</Button>
          </div>
        ) : (
          <p className="whitespace-pre-wrap text-xs">{adminScript || "అడ్మిన్ నోట్స్ రాయడానికి Edit నొక్కండి."}</p>
        )}
      </section>
      </AdminFold>

      {/* 2. జిల్లా / రాష్ట్రం / దేశవ్యాప్త ప్రాంతీయ నోటిఫికేషన్లు */}
      <AdminFold title="ప్రాంతీయ నోటిఫికేషన్లు · Regional broadcast" keywords="district జిల్లా state రాష్ట్రం notification"><AdminRegionalBroadcast /></AdminFold>

      {/* యాప్‌లోని ఏ రాతనైనా మార్చడం / దాచడం */}
      <AdminFold title="డ్యాష్‌బోర్డ్ నోటీసులు · Dashboard notices" keywords="dashboard notice"><AdminDashboardNotices /></AdminFold>
      <AdminFold title="యాప్ రాతలు మార్చండి · Text editor" keywords="text రాత edit hide దాచు"><AdminTextEditor /></AdminFold>
      <AdminFold title="లిస్ట్‌లు · Lists editor" keywords="list లిస్ట్"><AdminListsEditor /></AdminFold>
      <AdminFold title="ఊర్లు / ప్రాంతాలు · Places editor" keywords="places ఊరు village"><AdminPlacesEditor /></AdminFold>
      <AdminFold title="నోటిఫికేషన్ సెట్టింగ్స్ · Notification settings" keywords="notification bell గంట"><AdminNotificationSettings /></AdminFold>
      <AdminFold title="నోటిఫికేషన్ నియమాలు · Notification rules" keywords="notification rules bell గంట limit లిమిట్"><AdminNotificationRules /></AdminFold>

      {/* 3. యూజర్ డ్యాష్‌బోర్డ్ స్క్రిప్ట్ ఎడిటర్ */}
      <AdminFold title="యూజర్ డ్యాష్‌బోర్డ్ స్క్రిప్ట్ · User notice" keywords="user script notice">
      <section className="space-y-2 rounded-xl border bg-card p-3">
        <p className="flex items-center gap-1 font-bold">
          <FileEdit className="size-4" /> యూజర్ డ్యాష్‌బోర్డ్ స్క్రిప్ట్ (User Notice)
        </p>
        <textarea rows={3} value={userScript} onChange={(e) => setUserScript(e.target.value)} placeholder="యూజర్ డ్యాష్‌బోర్డ్ పైన కనిపించాల్సిన నోటీసు..." className="w-full rounded-md border bg-background p-2 text-xs" />
        <Button size="sm" onClick={() => void saveUserScript()}>యూజర్ స్క్రిప్ట్ సేవ్ చేయండి</Button>
      </section>
      </AdminFold>

      {/* 4. రొటేటింగ్ సర్వీస్ కేటగిరీలు */}
      <AdminFold title="రొటేటింగ్ సర్వీస్ కేటగిరీలు · Rotating categories" keywords="category కేటగిరీ rare">
      <section className="space-y-2 rounded-xl border bg-card p-3">
        <p className="font-bold">📋 రొటేటింగ్ సర్వీస్ కేటగిరీలు (ఎన్నైనా యాడ్ చేయండి)</p>
        <div className="flex gap-1.5">
          <Input placeholder="కేటగిరీ పేరు" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} className="h-8 flex-1 text-xs" />
          <label className="flex items-center gap-1 text-[11px]">
            <input type="checkbox" checked={newCatRare} onChange={(e) => setNewCatRare(e.target.checked)} /> Rare
          </label>
          <Button size="sm" className="h-8" onClick={() => void addRotatingCategory()}>
            <Plus className="mr-1 size-3.5" /> యాడ్
          </Button>
        </div>
        <div className="flex max-h-32 flex-wrap gap-1 overflow-y-auto pt-1">
          {(data?.rotCats ?? []).map((c: any) => (
            <span key={c.id} className="inline-flex items-center gap-1 rounded-full border bg-muted/40 px-2 py-0.5 text-[11px]">
              {c.name} {c.is_rare && <b>(Rare)</b>}
              <button type="button" className="text-destructive" onClick={async () => { await supabase.from("rotating_service_categories").delete().eq("id", c.id); await refetch(); }}>×</button>
            </span>
          ))}
        </div>
      </section>
      </AdminFold>

      {/* 5. డైరెక్ట్ ఫోన్ & వీడియో కాల్ నంబర్లు */}
      <AdminFold title="డైరెక్ట్ ఫోన్ & వీడియో కాల్ నంబర్లు · Direct numbers" keywords="phone call video కాల్">
      <section className="space-y-2 rounded-xl border bg-card p-3">
        <p className="font-bold">📞 డైరెక్ట్ ఫోన్ & వీడియో కాల్ నంబర్లు</p>
        <div className="grid grid-cols-2 gap-1.5">
          <Input placeholder="పేరు" value={directName} onChange={(e) => setDirectName(e.target.value)} className="h-8 text-xs" />
          <Input placeholder="పని / కేటగిరీ" value={directService} onChange={(e) => setDirectService(e.target.value)} className="h-8 text-xs" />
          <Input placeholder="ఊరు" value={directTown} onChange={(e) => setDirectTown(e.target.value)} className="h-8 text-xs" />
          <Input inputMode="tel" maxLength={18} placeholder="10 అంకెల నంబర్" value={directPhone} onChange={(e) => setDirectPhone(typedMobile(e.target.value))} className="h-8 text-xs" />
        </div>
        <Button size="sm" className="h-8 w-full" onClick={() => void addDirectContact()}>
          <Plus className="mr-1 size-3.5" /> డైరెక్ట్ నంబర్ సేవ్ చేయండి
        </Button>
        <div className="max-h-40 space-y-1 overflow-y-auto pt-1">
          {(data?.directList ?? []).map((d: any) => (
            <div key={d.id} className="flex items-center justify-between gap-1 border-b py-1 text-[11px]">
              <span className="truncate">
                <b>{d.name}</b> · {d.service} ({d.town}) — {d.phone}
              </span>
              <div className="flex shrink-0 items-center gap-1">
                <a href={`tel:+91${d.phone}`} className="rounded bg-primary px-1.5 py-0.5 text-[10px] text-primary-foreground">
                  <PhoneCall className="inline size-3" /> Call
                </a>
                <a href={`https://wa.me{d.phone}`} target="_blank" rel="noreferrer" className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] text-white">
                  <Video className="inline size-3" /> Video
                </a>
                <button type="button" className="ml-1 text-destructive" onClick={async () => { await supabase.from("admin_direct_contacts").delete().eq("id", d.id); await refetch(); }}>
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
      </AdminFold>

      {/* 6. 5 నంబర్ల రిఫరల్ ఆమోదం */}
      <AdminFold title="5 నంబర్ల రిఫరల్ ఆమోదం · Referral approval" keywords="referral రిఫరల్ provider"><ProviderContacts admin /></AdminFold>

      {/* 7. అన్ని ప్రకటనలు (Edit / Delete) */}
      <AdminFold title={`ఇటీవలి ప్రకటనలు (${data?.posts.length ?? 0}) · Recent posts`} keywords="posts పోస్టులు edit delete">
      <section className="space-y-2 rounded-xl border bg-card p-3">
        <p className="font-bold">🗂️ ఇటీవలి ప్రకటనలు ({data?.posts.length ?? 0})</p>
        {(data?.posts ?? []).map((p: any) => (
          <div key={p.id} className="border-b pb-2 last:border-0">
            {editingPostId === p.id ? (
              <div className="space-y-1.5 rounded bg-muted/40 p-2">
                <Input value={editPostTitle} onChange={(e) => setEditPostTitle(e.target.value)} className="h-7 text-xs" />
                <div className="flex items-center gap-2">
                  <select value={editPostStatus} onChange={(e) => setEditPostStatus(e.target.value as "active" | "closed")} className="h-7 rounded border bg-background px-2 text-xs">
                    <option value="active">Active</option>
                    <option value="closed">Closed</option>
                  </select>
                  <Button size="sm" className="h-7 text-xs" onClick={() => void savePostEdit(p.id)}>Save</Button>
                  <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setEditingPostId(null)}>Cancel</Button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{p.title || "శీర్షిక లేదు"}</p>
                  <p className="text-[11px] text-muted-foreground">{p.location} · {p.status}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => { setEditingPostId(p.id); setEditPostTitle(p.title || ""); setEditPostStatus(p.status === "closed" ? "closed" : "active"); }}>
                    <Pencil className="size-3" />
                  </Button>
                  <Button size="sm" variant="destructive" className="h-7 px-2 text-xs" onClick={() => void deletePost(p.id)}>
                    <Trash2 className="size-3" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        ))}
      </section>
      </AdminFold>
      </AdminFoldSearch>
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LanguageButton } from '@/components/LanguageButton';
import { Button } from "@/components/ui/button";
import { AboutVideos } from '@/components/AboutVideos';
import mata from "@/assets/gayatri-bell-daily.jpg";
import mataGreen from "@/assets/gayatri-bell-green-daily.jpg";
import mataIvory from "@/assets/gayatri-bell-ivory-daily.jpg";
import { dailyDevotionalIndex, devotionalFallback, indianDay } from "@/lib/daily-devotional";
import { DesignFooter } from "@/components/DesignFooter";
import { SharingImage } from "@/components/SharingImage";
import { BiodataPill } from "@/components/HeroSideButtons";
import { HoroscopeButton } from "@/components/HoroscopeDialog";
import { HomeQuickTiles } from "@/components/HomeQuickTiles";
import { RashiButton, RashiShareBadge } from "@/components/RashiSearch";
import { OrgChatButton } from "@/components/OrgChatButton";
import { BellJoin } from "@/components/BellJoin";
import { HomeAsk } from "@/components/HomeAsk";
import { DailyWelcome } from "@/components/DailyWelcome";
import { ResponsibilityNotice } from "@/components/ResponsibilityNotice";
import { HomeListings } from "@/components/HomeListings";
import { ServiceDirectory } from "@/components/ServiceDirectory";
import { DEFAULT_HOME_SETTINGS, useHomeSettings } from "@/lib/home-settings";
import { GuestCategories, TopProfileBox, useProfileAccess } from '@/components/TopProfileBox';
import { ReelsFeed } from '@/components/ReelsFeed';
import { AwardsBox } from '@/components/AwardsBox';
import { SafeSection } from '@/components/SafeSection';
import { HomeAnnouncements } from '@/components/HomeAnnouncements';
import { SetupGuide } from '@/components/SetupGuide';
import { ReferralTop3Ticker } from '@/components/ReferralTop3Ticker';
import { Dec31OfferBanner, JobsOfferBanner } from '@/components/OfferBanners';
import { scheduleKeepAlive } from '@/lib/keep-alive';
import { useNotificationsAllowed } from '@/lib/use-notifications-allowed';

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "గాయత్రి వన్ · Gayatri One — ఉద్యోగాలు & రిటర్న్ వాహనాలు" },
      { name: "description", content: "గాయత్రి వన్ — Find jobs, workers and return vehicles in your area with twelve selectable Indian languages." },
      { property: "og:title", content: "గాయత్రి వన్ · Gayatri One — Jobs & Return Vehicles" },
      { property: "og:description", content: "Gayatri One — Jobs, workers and return vehicles, with twelve selectable Indian languages." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const { ready: profileReady, me } = useProfileAccess();
  const { data: homeSettings = DEFAULT_HOME_SETTINGS } = useHomeSettings();
  const [devotional, setDevotional] = useState(0);
  const [day, setDay] = useState("");
  // The bell swings to invite the tap; once this phone has pressed Allow it stays still.
  const swing = useNotificationsAllowed() ? "home-bell-swing home-bell-still" : "home-bell-swing";
  useEffect(() => scheduleKeepAlive(), []);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      clearTimeout(timer);
      const now = new Date();
      setDevotional(dailyDevotionalIndex(now, 3)); setDay(indianDay(now));
      const midnight = Date.parse(`${indianDay(now)}T00:00:00+05:30`) + 86400000;
      timer = setTimeout(update, Math.max(1, midnight - now.getTime()));
    };
    update();
    const visible = () => { if (document.visibilityState === 'visible') update(); };
    document.addEventListener('visibilitychange', visible);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', visible); };
  }, []);
  return (
    <div className="mx-auto min-h-screen max-w-[480px] overflow-x-hidden bg-royal">
      <section className="home-devotional bg-royal px-4 pb-6 pt-4 text-on-royal">
        <div className="flex items-start justify-between gap-2">
          <h1 className="font-serif text-3xl font-bold leading-none text-gold [text-shadow:0_2px_12px_rgba(255,193,7,0.35)]" translate="no">
            <span className="sr-only">గాయత్రి వన్ · </span>Gayatri<span className="block">One<span className="text-xl">.com</span></span>
          </h1>
          <div className="max-w-[46%] pt-2"><BiodataPill /></div>
        </div>
        <div className="pt-3 empty:hidden"><SafeSection name="setup-guide"><SetupGuide /></SafeSection></div>
        <div className="relative pt-1">
          {/* Left of the bell: AI horoscope (the small admin link above it shows only for admins). */}
          <div className="absolute left-0 top-14 z-10 flex max-w-[36%] flex-col items-start gap-2">
            {me?.isAdmin === true && (
              <Button asChild variant="outline" size="sm" className="h-8 bg-royal px-2 text-xs">
                <Link to="/admin">నిర్వాహకులు</Link>
              </Button>
            )}
            <SafeSection name="horoscope"><HoroscopeButton /></SafeSection>
          </div>
          {/* Right of the bell: free 2027 rashi phalalu (search + WhatsApp share). */}
          <div className="absolute right-0 top-14 z-10 flex max-w-[36%] flex-col items-end gap-2">
            <SafeSection name="rashi-search"><RashiButton /></SafeSection>
          </div>
          {/* Top: language and Help (the in-app "మా సంస్థతో చాట్" popup, no WhatsApp). */}
          <div className="relative z-20 flex flex-wrap items-center justify-center gap-2">
            <LanguageButton className="rounded-xl px-4 text-sm font-bold" />
            <SafeSection name="org-chat"><OrgChatButton compact /></SafeSection>
          </div>
          {profileReady ? <BellJoin voiceSignup={homeSettings.showVoiceAvatar} chatBanner={false} profileRow
            belowTitle={homeSettings.showVoiceAvatar ? <SafeSection name="home-ask"><HomeAsk /></SafeSection> : undefined}>
            <span className={swing}><img key={day} src={[mata, mataGreen, mataIvory][devotional]} alt="గాయత్రి మాత చెక్కిన బంగారు గుడి గంట · Gayatri Mata engraved gold temple bell" className="home-engraved-bell" width={768} height={768} onError={event => { const el = event.currentTarget; const tried = (el.dataset["tried"] ?? "").split("|").filter(Boolean); const next = devotionalFallback(el.src, [mata, mataGreen, mataIvory], devotional, tried); if (next) { el.dataset["tried"] = [...tried, el.src].join("|"); el.src = next; } else el.style.visibility = "hidden"; }} /></span>
          </BellJoin> : <span className={swing}><img src={[mata, mataGreen, mataIvory][devotional]} alt="గాయత్రి మాత బంగారు గంట" className="home-engraved-bell" width={768} height={768} /></span>}
        </div>

        <SafeSection name="rashi-share-badge"><div className="flex justify-center px-3 pt-3 empty:hidden"><RashiShareBadge /></div></SafeSection>

        <div className="pt-3"><SafeSection name="panchang-referral"><HomeQuickTiles /></SafeSection></div>

        <div className="pt-3 empty:hidden"><SafeSection name="referral-ticker"><ReferralTop3Ticker /></SafeSection></div>

        <div className="pt-3"><SafeSection name="awards"><AwardsBox /></SafeSection></div>

        <div className="pt-3"><SafeSection name="top-profile"><TopProfileBox compact /></SafeSection></div>

        <SafeSection name="daily-welcome"><DailyWelcome /></SafeSection>
      </section>
      <section className="space-y-2 px-4 pb-6 pt-0">
        <SafeSection name="dec31-offer"><Dec31OfferBanner /></SafeSection>
        <SafeSection name="jobs-offer"><JobsOfferBanner withActions /></SafeSection>
        <SafeSection name="listings">{profileReady ? <HomeListings today={day} settings={homeSettings} /> : <GuestCategories />}</SafeSection>
        <SafeSection name="about-videos"><AboutVideos /></SafeSection>
        <SafeSection name="reels"><ReelsFeed preview /></SafeSection>
        <SafeSection name="announcements"><HomeAnnouncements /></SafeSection>
        {profileReady && homeSettings.showSharing && <SafeSection name="competition"><SharingImage /></SafeSection>}
        <Button asChild variant="secondary" size="xl" className="w-full">
          <Link to="/auth">ప్రారంభించండి · Get Started</Link>
        </Button>
        <Button asChild variant="ghost" className="w-full">
          <Link to="/feed">ఇప్పటికే అకౌంట్ ఉంది? Open app</Link>
        </Button>
      </section>
      <ResponsibilityNotice />
      <DesignFooter />
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LanguageButton } from '@/components/LanguageButton';
import { Button } from "@/components/ui/button";
import { AboutVideos } from '@/components/AboutVideos';
import emblem from "@/assets/gayatri-one-emblem.jpg";
import mata from "@/assets/gayatri-bell-daily.jpg";
import mataGreen from "@/assets/gayatri-bell-green-daily.jpg";
import mataIvory from "@/assets/gayatri-bell-ivory-daily.jpg";
import { dailyDevotionalIndex, devotionalFallback, indianDay } from "@/lib/daily-devotional";
import { DesignFooter } from "@/components/DesignFooter";
import { AboutDialog } from "@/components/AboutDialog";
import { AssistantPill, InstallPill } from "@/components/HeroSideButtons";
import { BellJoin } from "@/components/BellJoin";
import { DailyWelcome } from "@/components/DailyWelcome";
import { ResponsibilityNotice } from "@/components/ResponsibilityNotice";
import { HomeListings } from "@/components/HomeListings";
import { ServiceDirectory } from "@/components/ServiceDirectory";
import { DEFAULT_HOME_SETTINGS, useHomeSettings } from "@/lib/home-settings";
import { GuestCategories, useProfileAccess } from '@/components/TopProfileBox';
import { ReelsFeed } from '@/components/ReelsFeed';
import { SafeSection } from '@/components/SafeSection';
import { HomeAnnouncements } from '@/components/HomeAnnouncements';
import { SetupGuide } from '@/components/SetupGuide';
import { JobsOfferBanner } from '@/components/OfferBanners';
import { HomeScoreboard } from '@/components/HomeScoreboard';
import { HomeAsk } from '@/components/HomeAsk';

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
  const sections = homeSettings.sections;
  const listingsOn = sections.areaBox || sections.pioneerBox || sections.helpVideo || sections.routeSearch || sections.customCategories || homeSettings.showOldBoxes;
  const [devotional, setDevotional] = useState(0);
  const [day, setDay] = useState("");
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
        <div className="flex items-center justify-between gap-2">
          <h1 className="flex min-w-0 items-center gap-1 text-sm font-extrabold text-gold"><img src={emblem} alt="" width={28} height={28} className="size-7 shrink-0 object-contain" /><span>గాయత్రి వన్<span className="block text-xs">Gayatri One</span></span></h1>
          <div className="flex shrink-0 items-center gap-2">
            <LanguageButton />
            <AboutDialog />
          </div>
        </div>
        <p className="mt-2 text-center font-serif text-4xl font-extrabold text-gold">GAYATRI ONE</p>
        {sections.setupGuide && <div className="pt-3 empty:hidden"><SafeSection name="setup-guide"><SetupGuide /></SafeSection></div>}
        <div className="relative">
          <div className="absolute left-0 top-2 z-10 flex max-w-[34%] flex-col items-start gap-2">
            {me?.isAdmin === true && (
              <Button asChild variant="outline" className="h-auto min-h-11 bg-royal px-3">
                <Link to="/admin">నిర్వాహకులు</Link>
              </Button>
            )}
            <SafeSection name="admin-chat"><AssistantPill /></SafeSection>
          </div>
          <div className="absolute right-0 top-2 z-10 max-w-[34%]"><SafeSection name="install-app"><InstallPill /></SafeSection></div>
          {profileReady ? <BellJoin voiceSignup actionRow={sections.bellActions} foundingOffer={sections.foundingOffer} belowTitle={<SafeSection name="home-ask"><HomeAsk /></SafeSection>}>
            <img key={day} src={[mata, mataGreen, mataIvory][devotional]} alt="గాయత్రి మాత చెక్కిన బంగారు గుడి గంట · Gayatri Mata engraved gold temple bell" className="home-engraved-bell" width={768} height={768} onError={event => { const el = event.currentTarget; const tried = (el.dataset["tried"] ?? "").split("|").filter(Boolean); const next = devotionalFallback(el.src, [mata, mataGreen, mataIvory], devotional, tried); if (next) { el.dataset["tried"] = [...tried, el.src].join("|"); el.src = next; } else el.style.visibility = "hidden"; }} />
          </BellJoin> : <img src={[mata, mataGreen, mataIvory][devotional]} alt="గాయత్రి మాత బంగారు గంట" className="home-engraved-bell" width={768} height={768} />}
        </div>

        {!profileReady && <div className="pt-3"><SafeSection name="home-ask"><HomeAsk /></SafeSection></div>}

        {/* Competition details, prizes, Top 20 and referral offers live on /competition; only this line stays here. */}
        {sections.scoreboard && <div className="pt-3 empty:hidden"><SafeSection name="home-scoreboard"><HomeScoreboard /></SafeSection></div>}

        {sections.welcomeCards && <SafeSection name="daily-welcome"><DailyWelcome /></SafeSection>}
      </section>
      {/* Every block below follows the admin's Home Sections Master ON/OFF switches. */}
      <section className="flex flex-col gap-2 px-4 pb-6 pt-0">
        {sections.jobsOffer && <SafeSection name="jobs-offer"><JobsOfferBanner withActions /></SafeSection>}
        {profileReady
          ? listingsOn && <SafeSection name="listings"><HomeListings today={day} settings={homeSettings} /></SafeSection>
          : sections.guestCategories && <SafeSection name="listings"><GuestCategories /></SafeSection>}
        {(sections.video1 || sections.video2) && <SafeSection name="about-videos"><AboutVideos show={[sections.video1, sections.video2]} /></SafeSection>}
        {sections.reels && <SafeSection name="reels"><ReelsFeed preview /></SafeSection>}
        {sections.announcements && <SafeSection name="announcements"><HomeAnnouncements /></SafeSection>}
        {sections.getStarted && <>
          <Button asChild variant="secondary" size="xl" className="w-full">
            <Link to="/auth">ప్రారంభించండి · Get Started</Link>
          </Button>
          <Button asChild variant="ghost" className="w-full">
            <Link to="/feed">ఇప్పటికే అకౌంట్ ఉంది? Open app</Link>
          </Button>
        </>}
      </section>
      <ResponsibilityNotice />
      <DesignFooter />
    </div>
  );
}

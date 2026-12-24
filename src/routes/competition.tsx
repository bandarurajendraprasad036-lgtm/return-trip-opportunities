import { createFileRoute, Link } from '@tanstack/react-router';
import { ChevronLeft } from 'lucide-react';
import emblem from '@/assets/gayatri-one-emblem.jpg';
import { Button } from '@/components/ui/button';
import { AwardsBox } from '@/components/AwardsBox';
import { BellJoin } from '@/components/BellJoin';
import { DesignFooter } from '@/components/DesignFooter';
import { ReferralDhamaka } from '@/components/ReferralDhamaka';
import { ReferralTop3Ticker } from '@/components/ReferralTop3Ticker';
import { SafeSection } from '@/components/SafeSection';
import { SharingImage } from '@/components/SharingImage';
import { TopProfileBox, useProfileAccess } from '@/components/TopProfileBox';
import { useCompetitionEnabled } from '@/lib/use-public-settings';

export const Route = createFileRoute('/competition')({
  // "?ring=1": opened by the home bell, so the bell flow (sign in → mobile → vote) continues here.
  validateSearch: (search: Record<string, unknown>): { ring?: 1 } => (Number(search['ring']) === 1 ? { ring: 1 } : {}),
  head: () => ({
    meta: [
      { title: 'కాంపిటీషన్ · Competition — గాయత్రి వన్' },
      { name: 'description', content: 'గాయత్రి వన్ పోటీలు: అన్ని కేటగిరీలు, నియమాలు, ప్రైజ్ మనీ, టాప్ 20 మరియు లైవ్ ఓటింగ్.' },
    ],
  }),
  component: CompetitionPage,
});

const RULES = [
  'గంట కొట్టి, లాగిన్ అయి, మీ 10 అంకెల మొబైల్ నంబర్ ఇస్తేనే మీ ఓటు కౌంట్ అవుతుంది.',
  '1 మొబైల్ నంబర్ + 1 ఫోన్ = ఒక్కో కేటగిరీకి 1 ఓటు మాత్రమే. డూప్లికేట్ ఓట్లు లెక్కలోకి రావు.',
  'ఓట్లు లైవ్‌లో కనిపిస్తాయి. ప్రతి కేటగిరీలో టాప్ 20 చూడవచ్చు.',
  'ఫేక్ నంబర్లు, ఒకే ఫోన్ నుండి ఎక్కువ ఓట్లు గుర్తించబడితే తొలగిస్తాం.',
  'ప్రైజ్ మనీ మరియు గడువు నిర్వాహకులు ప్రకటించిన ప్రకారం ఉంటాయి.',
];

function CompetitionPage() {
  const search = Route.useSearch();
  const { ready: profileReady } = useProfileAccess();
  const competitionOn = useCompetitionEnabled();

  return <div className="mx-auto min-h-screen max-w-[480px] overflow-x-hidden bg-royal text-on-royal">
    <header className="flex items-center justify-between gap-2 px-4 pt-4">
      <Button asChild variant="ghost" size="sm" className="gap-1 px-2 text-gold">
        <Link to="/"><ChevronLeft className="size-5" aria-hidden="true" />హోమ్</Link>
      </Button>
      <p className="flex items-center gap-1 text-sm font-extrabold text-gold">
        <img src={emblem} alt="" width={24} height={24} className="size-6 object-contain" />గాయత్రి వన్
      </p>
    </header>

    <main className="flex flex-col gap-4 px-4 pb-8 pt-3">
      <h1 className="text-balance text-center font-serif text-3xl font-extrabold text-gold">కాంపిటీషన్ · Competition</h1>

      {!competitionOn ? <p className="rounded-xl border-2 border-gold p-4 text-center text-lg leading-relaxed">
        పోటీలు ప్రస్తుతం ఆపివేయబడ్డాయి. త్వరలో మళ్ళీ మొదలవుతాయి.
      </p> : <>
        <section aria-label="గంట కొట్టండి" className="flex flex-col items-center gap-2 rounded-xl border-2 border-gold p-3">
          {profileReady && <BellJoin autoRing={search.ring === 1} />}
        </section>

        <section aria-labelledby="rules-title" className="flex flex-col gap-2 rounded-xl border border-gold p-4">
          <h2 id="rules-title" className="text-lg font-extrabold text-gold">నియమాలు · Rules</h2>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-base leading-relaxed">
            {RULES.map(rule => <li key={rule}>{rule}</li>)}
          </ol>
        </section>

        <div id="competition-votes" className="scroll-mt-4"><SafeSection name="awards"><AwardsBox /></SafeSection></div>
        <SafeSection name="top-profile"><TopProfileBox compact /></SafeSection>
        <div className="empty:hidden"><SafeSection name="referral-dhamaka"><ReferralDhamaka /></SafeSection></div>
        <div className="empty:hidden"><SafeSection name="referral-ticker"><ReferralTop3Ticker /></SafeSection></div>
        {profileReady && <SafeSection name="competition"><SharingImage /></SafeSection>}
      </>}
    </main>
    <DesignFooter />
  </div>;
}

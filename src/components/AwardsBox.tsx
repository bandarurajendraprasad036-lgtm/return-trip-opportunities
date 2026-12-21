import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Radio, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { AWARD_DEADLINE, AWARD_STATES, type AwardState } from '@/lib/awards';
import { getAwardLeaders, getAwardOverallLeader } from '@/lib/awards.functions';
import { categoryLabel, categoryPrize, useAwardCategories } from '@/lib/use-award-categories';
import { AwardCategoryDialog } from '@/components/AwardCategoryDialog';
import { AwardEntryDialog } from '@/components/AwardEntryDialog';
import { CompetitionBoxes } from '@/components/CompetitionBoxes';
import { CompetitionPromoBanner } from '@/components/CompetitionPromoBanner';
import { useCompetitionEnabled } from '@/lib/use-public-settings';

const daysLeft = (now: number) => Math.max(0, Math.ceil((AWARD_DEADLINE - now) / 86_400_000));
export const OPEN_AWARDS_HASH = '#awards';

/** Home "Victory Box": a short live line on who leads; tapping opens the full contest page. */
export function AwardsBox() {
  const [open, setOpen] = useState(false);
  const leader = useQuery({ queryKey: ['award-overall-leader'], queryFn: () => getAwardOverallLeader(), refetchInterval: 30_000 });
  const leaders = useQuery({ queryKey: ['award-leaders'], queryFn: () => getAwardLeaders(), refetchInterval: 30_000 });
  const { data: categories } = useAwardCategories();
  useEffect(() => {
    const check = () => { if (window.location.hash === OPEN_AWARDS_HASH) setOpen(true); };
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, []);
  const competitionOn = useCompetitionEnabled('awards');
  const top = leader.data;
  const scored = (leaders.data ?? []).filter(l => l.score > 0).sort((a, b) => b.score - a.score).slice(0, 2);
  // Admin switched the competition OFF: no winners, voting or banners on the home page.
  if (!competitionOn) return null;

  return <section id="awards" aria-labelledby="victory-title" className="flex flex-col gap-3">
    <CompetitionPromoBanner />
    <CompetitionBoxes />
    <button type="button" onClick={() => setOpen(true)}
      className="flex w-full flex-col gap-2 rounded-xl border-2 border-gold bg-royal p-3 text-left text-foreground focus-visible:outline-2 focus-visible:outline-gold">
      <span className="flex items-center justify-between gap-2">
        <span id="victory-title" className="flex min-w-0 items-center gap-2 text-lg font-extrabold leading-tight text-gold">
          <Trophy className="size-6 shrink-0" aria-hidden="true" />{'🏆 విజేతల లైవ్ స్కోర్‌బోర్డ్ (Victory Box)'}
        </span>
        <span className="flex shrink-0 items-center gap-1 rounded-full border border-live px-2 py-0.5 text-xs font-bold text-live" suppressHydrationWarning>
          <Radio className="live-dot size-3" aria-hidden="true" />LIVE
        </span>
      </span>
      <span className="text-base leading-snug">
        {top ? <>ముందంజలో: <strong className="text-gold">{top.name}</strong> · {categoryLabel(categories, top.category)} · {top.score} పాయింట్లు</>
          : 'ఇంకా ఎవరికీ ఓట్లు రాలేదు — మొదటి ఓటు మీదే కావచ్చు!'}
      </span>
      {scored.length > 0 && <span className="flex flex-col gap-0.5 text-sm">
        {scored.map(l => <span key={`${l.state}-${l.category}`}>{categoryLabel(categories, l.category)} ({AWARD_STATES.find(s => s.key === l.state)?.label}): {l.name} · {l.score}</span>)}
      </span>}
      <span className="flex items-center justify-between text-sm" suppressHydrationWarning>
        <span>గడువు మార్చ్ 31, 2027 · ఇంకా {daysLeft(Date.now())} రోజులు</span>
        <span className="flex items-center font-bold text-accent-blue">పూర్తి వివరాలు<ChevronRight className="size-4" aria-hidden="true" /></span>
      </span>
    </button>
    <AwardsFull open={open} onOpenChange={value => { setOpen(value); if (!value && window.location.hash === OPEN_AWARDS_HASH) history.replaceState(history.state, '', window.location.pathname + window.location.search); }} />
  </section>;
}

/** Full contest page: announcement, prize rules, state tabs and the category leaderboards. */
function AwardsFull({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [state, setState] = useState<AwardState>('TG');
  const [category, setCategory] = useState<string | null>(null);
  const [entryOpen, setEntryOpen] = useState(false);
  const leaders = useQuery({ queryKey: ['award-leaders'], queryFn: () => getAwardLeaders(), refetchInterval: 30_000, enabled: open });
  const { data: categories = [] } = useAwardCategories();
  const leaderOf = (key: string) => leaders.data?.find(l => l.state === state && l.category === key);
  const prizes = categories.flatMap(c => { const prize = categoryPrize(c); return prize ? [{ key: c.key, label: c.label, prize }] : []; });

  return <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto">
        <DialogTitle className="text-balance text-gold">{'🏆 తెలుగువారి సత్తా — విజేతల లైవ్ లీడర్‌బోర్డ్'}</DialogTitle>
        <DialogDescription>మీకు నచ్చిన కేటగిరీ టచ్ చేసి టాప్ 20, మీ ర్యాంక్ చూడండి.</DialogDescription>
        <div className="flex flex-col gap-3 text-pretty text-base leading-relaxed">
          <p>సినీ ప్రముఖుల సమక్షంలో గ్రాండ్ అవార్డు ఫంక్షన్ నిర్వహించడం జరుగుతుంది. ఎలాంటి పెట్టుబడి లేకుండా మీ సత్తా నిరూపించుకునే సువర్ణావకాశం! ఫైనల్ గడువు: మార్చ్ 31, 2027.</p>
          {prizes.length > 0 && <div className="flex flex-col gap-2 rounded-lg border border-gold p-3">
            <p className="font-bold text-gold">ప్రైజ్ మనీ</p>
            <ul className="flex flex-col gap-1">
              {prizes.map(p => <li key={p.key}><span translate="no">{p.label}</span>: <strong className="text-gold">{p.prize}</strong></li>)}
            </ul>
          </div>}
          <p className="text-sm">గంట కొట్టి, మీ మొబైల్ నంబర్ ఇచ్చిన వారి ఓట్లు లెక్కలోకి వస్తాయి (1 మొబైల్ + 1 ఫోన్ = ఒక్కో కేటగిరీకి 1 ఓటు).</p>
        </div>
        <Button type="button" className="h-auto min-h-12 whitespace-normal text-base" onClick={() => setEntryOpen(true)}>నేను పోటీలో పాల్గొంటాను · Join the contest</Button>
        <div role="tablist" aria-label="రాష్ట్రం ఎంచుకోండి" className="grid grid-cols-3 gap-2">
          {AWARD_STATES.map(s => <Button key={s.key} type="button" role="tab" aria-selected={state === s.key} variant={state === s.key ? 'default' : 'outline'}
            className="h-auto min-h-11 whitespace-normal px-1 text-sm" onClick={() => setState(s.key)}>{s.label}</Button>)}
        </div>
        <ol className="grid grid-cols-2 gap-2" aria-label="కేటగిరీలు">
          {categories.map((c, index) => {
            const leader = leaderOf(c.key);
            return <li key={c.key}>
              <button type="button" onClick={() => setCategory(c.key)}
                className="flex h-full min-h-24 w-full flex-col items-start gap-1 rounded-lg border border-gold p-2.5 text-left transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-gold">
                <span className="text-sm font-extrabold leading-tight text-gold" translate="no">{index + 1}. {c.label}</span>
                {c.note && <span className="text-xs leading-tight" translate="no">{c.note}</span>}
                {categoryPrize(c) && <span className="text-xs font-bold leading-tight text-gold">ప్రైజ్: {categoryPrize(c)}</span>}
                <span className="mt-auto text-sm leading-snug">
                  {leaders.isPending ? 'చూస్తున్నాం…' : leader && leader.score > 0 ? <>1st: <strong>{leader.name}</strong> · {leader.score}</> : leader ? `${leader.entries} మంది పోటీలో` : 'ఇంకా ఎవరూ లేరు'}
                </span>
              </button>
            </li>;
          })}
        </ol>
      </DialogContent>
    </Dialog>
    {category && <AwardCategoryDialog category={category} initialState={state} onOpenChange={value => { if (!value) setCategory(null); }} onJoin={() => { setCategory(null); setEntryOpen(true); }} />}
    <AwardEntryDialog open={entryOpen} onOpenChange={setEntryOpen} />
  </>;
}

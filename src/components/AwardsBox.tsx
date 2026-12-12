import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Trophy, Radio } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AWARD_CATEGORIES, AWARD_DEADLINE, AWARD_STATES, type AwardCategory, type AwardState } from '@/lib/awards';
import { getAwardLeaders } from '@/lib/awards.functions';
import { AwardCategoryDialog } from '@/components/AwardCategoryDialog';
import { AwardEntryDialog } from '@/components/AwardEntryDialog';

function daysLeft(now: number) {
  return Math.max(0, Math.ceil((AWARD_DEADLINE - now) / 86_400_000));
}

export function AwardsBox() {
  const [state, setState] = useState<AwardState>('TG');
  const [category, setCategory] = useState<AwardCategory | null>(null);
  const [entryOpen, setEntryOpen] = useState(false);
  const leaders = useQuery({ queryKey: ['award-leaders'], queryFn: () => getAwardLeaders(), refetchInterval: 30_000 });
  const leaderOf = (key: AwardCategory) => leaders.data?.find(l => l.state === state && l.category === key);

  return <section id="awards" aria-labelledby="awards-title" className="space-y-4 rounded-xl border-2 border-gold bg-royal p-4 text-on-royal">
    <header className="flex items-start gap-3">
      <Trophy className="mt-1 size-9 shrink-0 text-gold" aria-hidden="true" />
      <div className="min-w-0">
        <h2 id="awards-title" className="text-balance text-xl font-extrabold leading-snug text-gold">
          {'తెలుగువారి సత్తా — రాష్ట్ర ఉత్తమ విజేతల వివరాలు & లైవ్ లీడర్‌బోర్డ్'}
        </h2>
        <p className="mt-1 flex items-center gap-1.5 text-sm font-bold" suppressHydrationWarning>
          <Radio className="size-4 animate-pulse" aria-hidden="true" />LIVE · గడువుకు ఇంకా {daysLeft(Date.now())} రోజులు
        </p>
      </div>
    </header>

    <div className="space-y-3 text-pretty text-base leading-relaxed">
      <p>{"మన తెలుగువారి సమాజంలో మీకున్న పలుకుబడిని, 'నేనున్నాను — నా సత్తా ఇంత ఉంది' అని నిరూపించుకునేందుకు సినీ ప్రముఖుల సమక్షంలో గ్రాండ్ అవార్డు ఫంక్షన్ నిర్వహించడం జరుగుతుంది. ఎలాంటి పెట్టుబడి లేకుండా మీ కెపాసిటీ నిరూపించుకునేందుకు ఇదొక సువర్ణావకాశం! మార్చ్ 31, 2027 ఫైనల్ గడువు."}</p>
      <p className="rounded-lg border border-gold p-3">{'ప్రైజ్ మనీ నియమం: మీ రిఫరల్ కోడ్ ద్వారా కనీసం 20,000 మంది దాటి (బెల్ కొట్టి జాయిన్ అయినవారు) మొదటి స్థానంలో నిలిచిన ఉత్తమ విజేతకు ₹1,00,000 (ఒక లక్ష రూపాయలు) బహుమతి! ఒకవేళ 20,000 లోపల ఉన్నవారిలో ప్రతి కేటగిరీలో మొదటి స్థానంలో నిలిచిన విజేతలకు ₹50,000 (యాభై వేల రూపాయలు) బహుమతి అందజేయబడుతుంది.'}</p>
      <p className="rounded-lg border border-gold p-3">{"ఓటు ఎలా వేయాలి?: ముందుగా పైన 'గంట కొట్టండి' నొక్కి మీ వివరాలు నింపండి. ఆ తర్వాత ఈ బాక్స్‌లో మీకు నచ్చిన కేటగిరీ ఎంచుకుని మీ అభిమాన వ్యక్తికి ఓటు వేయండి (1 మొబైల్ నంబర్ = 1 ఓటు), లేదా మీ కస్టమ్ రిఫరల్ కోడ్ ద్వారా కొత్తవారితో గంట కొట్టించి మీ ర్యాంక్ పెంచుకోండి!"}</p>
      <p className="text-sm">మొబైల్ నంబర్ ధృవీకరించిన వారి ఓట్లు, రిఫరల్స్ మాత్రమే లెక్కలోకి వస్తాయి.</p>
    </div>

    <Button type="button" size="lg" className="h-auto min-h-12 w-full whitespace-normal text-lg" onClick={() => setEntryOpen(true)}>
      నేను పోటీలో పాల్గొంటాను · Join the contest
    </Button>

    <div role="tablist" aria-label="రాష్ట్రం ఎంచుకోండి" className="grid grid-cols-3 gap-2">
      {AWARD_STATES.map(s => <Button key={s.key} type="button" role="tab" aria-selected={state === s.key} variant={state === s.key ? 'default' : 'outline'}
        className="h-auto min-h-11 whitespace-normal px-1 text-sm" onClick={() => setState(s.key)}>{s.label}</Button>)}
    </div>

    <ul className="grid grid-cols-2 gap-2" aria-label="కేటగిరీలు — టచ్ చేసి టాప్ 20 చూడండి">
      {AWARD_CATEGORIES.map(c => {
        const leader = leaderOf(c.key);
        return <li key={c.key}>
          <button type="button" onClick={() => setCategory(c.key)}
            className="flex h-full min-h-24 w-full flex-col items-start gap-1 rounded-lg border border-gold p-2.5 text-left transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-gold">
            <span className="text-sm font-extrabold leading-tight" translate="no">{c.label}</span>
            {'note' in c && <span className="text-xs leading-tight opacity-80" translate="no">{c.note}</span>}
            <span className="mt-auto text-sm leading-snug">
              {leaders.isPending ? 'చూస్తున్నాం…' : leader && leader.score > 0 ? <>ముందంజ: <strong>{leader.name}</strong> · {leader.score}</> : leader ? `${leader.entries} మంది పోటీలో` : 'ఇంకా ఎవరూ లేరు'}
            </span>
          </button>
        </li>;
      })}
    </ul>

    {category && <AwardCategoryDialog category={category} initialState={state} onOpenChange={open => { if (!open) setCategory(null); }} onJoin={() => { setCategory(null); setEntryOpen(true); }} />}
    <AwardEntryDialog open={entryOpen} onOpenChange={setEntryOpen} />
  </section>;
}

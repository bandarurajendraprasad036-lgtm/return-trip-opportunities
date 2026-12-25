import { useId, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Trophy } from 'lucide-react';
import { getAwardOverallLeader } from '@/lib/awards.functions';
import { categoryLabel, useAwardCategories } from '@/lib/use-award-categories';
import { useCompetitionEnabled, useHomeScoreboard } from '@/lib/use-public-settings';

/**
 * The only competition item on the home page: one small line. Admin OFF → just a "కాంపిటీషన్" bar whose small
 * button opens the line again. Everything else (categories, rules, voting) is on /competition.
 */
export function HomeScoreboard() {
  const board = useHomeScoreboard();
  const competitionOn = useCompetitionEnabled();
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const showLine = board.enabled || expanded;
  const leader = useQuery({ queryKey: ['award-overall-leader'], queryFn: () => getAwardOverallLeader(), refetchInterval: 60_000, enabled: competitionOn && showLine && !board.text });
  const { data: categories } = useAwardCategories();
  if (!competitionOn) return null;

  const top = leader.data;
  const line = board.text || (top ? `ముందంజలో: ${top.name} · ${categoryLabel(categories, top.category)} · ${top.score} పాయింట్లు` : 'మొదటి ఓటు మీదే కావచ్చు!');

  const details = <Link to="/competition" id={panelId}
    className="flex min-h-11 items-center justify-between gap-2 rounded-lg px-1 text-sm leading-snug text-on-royal focus-visible:outline-2 focus-visible:outline-gold">
    <span className="min-w-0 truncate">{line}</span>
    <span className="flex shrink-0 items-center font-bold text-gold">వివరాలు<ChevronRight className="size-4" aria-hidden="true" /></span>
  </Link>;

  if (!board.enabled) return <section aria-label="కాంపిటీషన్" className="flex flex-col rounded-lg border border-gold px-3 py-1">
    <div className="flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-gold"><Trophy className="size-4" aria-hidden="true" />కాంపిటీషన్</h2>
      <button type="button" aria-expanded={expanded} aria-controls={panelId} onClick={() => setExpanded(value => !value)}
        className="grid size-9 place-items-center rounded-full border border-gold text-gold focus-visible:outline-2 focus-visible:outline-gold">
        <ChevronDown className={`size-4 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
        <span className="sr-only">{expanded ? 'కాంపిటీషన్ వివరాలు మూసివేయండి' : 'కాంపిటీషన్ వివరాలు చూడండి'}</span>
      </button>
    </div>
    {expanded && details}
  </section>;

  return <section aria-label={board.title} className="flex flex-col rounded-lg border border-gold px-3 py-1.5">
    <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-gold"><Trophy className="size-4" aria-hidden="true" />{board.title}</h2>
    {details}
  </section>;
}

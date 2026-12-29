import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { getMemberPanchang } from '@/lib/horoscope-membership.functions';
import type { SavedMembership } from '@/lib/horoscope-member';

const dayLabel = (day: string) => new Date(`${day}T12:00:00+05:30`).toLocaleDateString('te-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long' });

/** Members: the next 7 days' tithi, vara and nakshatra at sunrise (Drik, Lahiri), with their end times. */
export function MemberPanchang({ membership }: { membership: SavedMembership }) {
  const week = useQuery({
    queryKey: ['member-panchang', membership.phone, new Date().toISOString().slice(0, 10)],
    queryFn: () => getMemberPanchang({ data: { phone: membership.phone, key: membership.key } }),
    staleTime: 60 * 60_000,
  });
  if (week.isPending) return <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="size-4 animate-spin" aria-hidden="true" />పంచాంగం వస్తోంది…</p>;
  if (week.isError) return <p role="alert" className="text-sm font-bold text-destructive">{week.error instanceof Error ? week.error.message : 'పంచాంగం రాలేదు'}</p>;
  return <ol aria-label="7 రోజుల పంచాంగం" className="flex flex-col gap-2">
    {week.data.map((p, index) => <li key={p.day} className={`rounded-lg border p-3 text-sm leading-relaxed ${index === 0 ? 'border-gold' : ''}`}>
      <p className="font-extrabold">{index === 0 ? 'ఈరోజు · ' : ''}{dayLabel(p.day)} · {p.vara}</p>
      <p><span className="font-bold">తిథి:</span> {p.tithi}{p.tithiEnds ? ` (${p.tithiEnds} వరకు)` : ''}</p>
      <p><span className="font-bold">నక్షత్రం:</span> {p.nakshatra}{p.nakshatraEnds ? ` (${p.nakshatraEnds} వరకు)` : ''}</p>
      <p><span className="font-bold">చంద్ర రాశి:</span> {p.rashi}</p>
    </li>)}
  </ol>;
}

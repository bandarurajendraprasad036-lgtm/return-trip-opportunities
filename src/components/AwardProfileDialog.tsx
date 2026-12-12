import { useQuery } from '@tanstack/react-query';
import { UserRound } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { awardCategoryLabel, awardStateLabel } from '@/lib/awards';
import { getAwardProfile } from '@/lib/awards.functions';

const day = (value: string) => new Date(value).toLocaleDateString('te-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });

export function AwardProfileDialog({ userId, onOpenChange }: { userId: string; onOpenChange: (open: boolean) => void }) {
  const profile = useQuery({ queryKey: ['award-profile', userId], queryFn: () => getAwardProfile({ data: { userId } }) });
  const p = profile.data;
  const facts: [string, React.ReactNode][] = p ? [
    ['కేటగిరీ', <span key="c" translate="no">{awardCategoryLabel(p.category, p.profession)}</span>],
    ['రాష్ట్రం', awardStateLabel(p.state)],
    ['ఊరు', p.town || '—'],
    ['ర్యాంక్', p.rank ? `#${p.rank}` : '—'],
    ['మొత్తం పాయింట్లు', p.score],
    ['ధృవీకరించిన ఓట్లు', p.votes],
    ['రిఫరల్ జాయిన్స్', p.referrals],
    ['రిఫరల్ కోడ్', <span key="r" translate="no">{p.referral_code ?? '—'}</span>],
    ['గాయత్రి వన్ లో చేరిన తేదీ', day(p.joined_at)],
    ['పోటీలో చేరిన తేదీ', day(p.entered_at)],
    ...(p.service ? [['సర్వీస్', [p.service.service, p.service.town].filter(Boolean).join(' · ')] as [string, React.ReactNode]] : []),
  ] : [];
  return <Dialog open onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90svh] overflow-y-auto">
      <DialogTitle>{p?.name ?? 'ప్రొఫైల్'}</DialogTitle>
      <DialogDescription>పూర్తి ప్రొఫైల్ వివరాలు · మొబైల్ నంబర్ చూపించబడదు</DialogDescription>
      {profile.isPending ? <p role="status">ప్రొఫైల్ చూస్తున్నాం…</p> : !p ? <p role="alert">ఈ ప్రొఫైల్ ఇప్పుడు అందుబాటులో లేదు.</p> : <>
        {p.photo ? <img src={p.photo} alt={p.name} className="mx-auto aspect-square w-40 rounded-xl border-2 border-gold object-cover" width={160} height={160} />
          : <span className="mx-auto grid size-40 place-items-center rounded-xl border-2 border-gold"><UserRound className="size-16" aria-hidden="true" /><span className="sr-only">ఫోటో లేదు</span></span>}
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 text-base">
          {facts.map(([term, value]) => <div key={term} className="contents"><dt className="font-bold">{term}</dt><dd className="break-words">{value}</dd></div>)}
        </dl>
        {p.about && <p className="text-pretty leading-relaxed">{p.about}</p>}
        {p.service?.bio && <p className="text-pretty leading-relaxed">{p.service.bio}</p>}
      </>}
    </DialogContent>
  </Dialog>;
}

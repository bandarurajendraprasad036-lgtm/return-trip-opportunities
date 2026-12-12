import { useQuery } from '@tanstack/react-query';
import { Flame, Trophy } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { categoryLabel, useAwardCategories } from '@/lib/use-award-categories';

type Gap = { category: string; rank: number; score: number; votes: number; referrals: number; total: number; gap: number | null };

/** Contestant's live place and the exact votes needed to move up; updates even with phone notifications off. */
export function AwardRankGap() {
  const { data: me } = useMe();
  const { data: categories } = useAwardCategories();
  const { data } = useQuery({
    queryKey: ['award-my-gap', me?.id],
    enabled: !!me,
    refetchInterval: 30_000,
    queryFn: async () => (await supabase.rpc('award_my_gap')).data as Gap | null,
  });
  if (!data) return null;
  const label = categoryLabel(categories, data.category);
  return <section aria-labelledby="my-award-rank" className="flex flex-col gap-2 rounded-xl border-2 border-gold p-3">
    <h2 id="my-award-rank" className="flex items-center gap-2 text-lg font-extrabold text-gold"><Trophy className="size-5" aria-hidden="true" />నా అవార్డు ర్యాంక్ · {label}</h2>
    <p className="text-base">ర్యాంక్ <strong>#{data.rank}</strong> / {data.total} · పాయింట్లు <strong>{data.score}</strong> (ఓట్లు {data.votes} + రిఫరల్స్ {data.referrals})</p>
    {data.rank === 1 ? <p className="font-bold text-live">మీరు మొదటి స్థానంలో ఉన్నారు!</p>
      : data.gap !== null && data.rank <= 5 ? <p className="flex items-start gap-2 leading-relaxed"><Flame className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden="true" />
        <span>మీ ముందున్న ప్రత్యర్థి కంటే కేవలం <strong>{data.gap}</strong> ఓట్ల తేడాతో వెనుకబడి ఉన్నారు! మరో <strong>{data.gap + 1}</strong> ఓట్లు సాధిస్తే మీరు పై స్థానానికి చేరుకుంటారు.</span></p>
      : data.gap !== null ? <p>పై స్థానానికి {data.gap + 1} ఓట్లు కావాలి.</p> : null}
  </section>;
}

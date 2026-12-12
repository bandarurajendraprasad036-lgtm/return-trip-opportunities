import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, Gift, Star, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { AwardEntryDialog } from '@/components/AwardEntryDialog';

const dateTe = (value: string) => new Date(value).toLocaleDateString('te-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric' });

/** Public banner: first 1,000 members get the ₹749 membership free for 3 months, with live places left. */
export function FoundingOfferBanner() {
  const { data: left } = useQuery({
    queryKey: ['founding-slots-left'],
    refetchInterval: 60_000,
    queryFn: async () => (await supabase.rpc('founding_slots_left')).data ?? null,
  });
  if (left === 0) return null;
  return <p role="note" className="flex items-start gap-2 rounded-xl border-2 border-gold bg-royal p-3 text-pretty text-base font-bold leading-relaxed">
    <Gift className="mt-1 size-5 shrink-0 text-gold" aria-hidden="true" />
    <span>{'🎉 ప్రత్యేక ఆఫర్: మొదటి 1,000 మందికి ₹749 మెంబర్‌షిప్ 3 నెలల పాటు పూర్తిగా ఉచితం!'}{' '}
      <span className="text-live">(ఇంకా {left ?? '…'} ఉచిత స్థానాలు మాత్రమే మిగిలి ఉన్నాయి)</span></span>
  </p>;
}

type Offers = {
  founding: { member_number: number; registered_at: string; free_until: string } | null;
  pioneer: { town: string; position: number; kind: string; free_until: string } | null;
};

/** "నా పేజీ": the founding-member card and the area Top 10 Pioneer card, when the member has them. */
export function MyFreeOffersCard() {
  const { data: me } = useMe();
  const { data } = useQuery({
    queryKey: ['my-free-offers', me?.id],
    enabled: !!me,
    queryFn: async () => (await supabase.rpc('my_free_offers')).data as Offers | null,
  });
  if (!data?.founding && !data?.pioneer) return null;
  return <div className="flex flex-col gap-3">
    {data.founding && <section aria-label="మొదటి 1,000 సభ్యత్వం" className="flex items-start gap-3 rounded-xl border-2 border-live bg-royal p-3">
      <BadgeCheck className="mt-0.5 size-7 shrink-0 text-live" aria-hidden="true" />
      <p className="text-pretty text-base leading-relaxed">
        <strong className="text-gold">{`✅ అభినందనలు! మీరు మొదటి 1,000 మందిలో ఒకరు (సభ్యత్వ సంఖ్య: #${data.founding.member_number}).`}</strong>{' '}
        మీకు ₹749 మెంబర్‌షిప్ 3 నెలల పాటు పూర్తిగా ఉచితంగా (100% FREE for 3 Months) అందించబడింది.{' '}
        <span className="font-bold text-live">(ఉచిత గడువు: {dateTe(data.founding.free_until)} వరకు)</span>
      </p>
    </section>}
    {data.pioneer && <section aria-label="Top 10 Pioneer" className="flex items-start gap-3 rounded-xl border-2 border-gold bg-royal p-3">
      <Star className="mt-0.5 size-7 shrink-0 fill-current text-gold" aria-hidden="true" />
      <p className="text-pretty text-base leading-relaxed">
        <strong className="text-gold">{'⭐ Top 10 Pioneer (3 Months Free)'}</strong>{' '}
        — {data.pioneer.town} లో మీరు #{data.pioneer.position}. మీ లిస్టింగ్ లోకల్ సెర్చ్‌లో పైన కనిపిస్తుంది.{' '}
        <span className="font-bold text-live">(ఉచిత గడువు: {dateTe(data.pioneer.free_until)} వరకు)</span>
      </p>
    </section>}
  </div>;
}

type Opportunity = { category: string; label: string; contestants: number };
export const AWARD_JOIN_HASH = '#award-join';

/** Dashboard invitation when the member's own category has few contestants; opens entry with it pre-selected. */
export function AwardOpportunityBanner() {
  const { data: me } = useMe();
  const [open, setOpen] = useState(false);
  const { data } = useQuery({
    queryKey: ['award-my-opportunity', me?.id],
    enabled: !!me,
    refetchInterval: 120_000,
    queryFn: async () => (await supabase.rpc('award_my_opportunity')).data as Opportunity | null,
  });
  useEffect(() => {
    const check = () => { if (window.location.hash === AWARD_JOIN_HASH) setOpen(true); };
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, []);
  const close = (value: boolean) => {
    setOpen(value);
    if (!value && window.location.hash === AWARD_JOIN_HASH) history.replaceState(history.state, '', window.location.pathname + window.location.search);
  };
  if (!data && !open) return null;
  return <>
    {data && <section id="award-opportunity" aria-label="అవార్డు సువర్ణావకాశం" className="flex flex-col gap-3 rounded-xl border-2 border-gold bg-royal p-3">
      <p className="flex items-start gap-2 text-pretty text-base font-bold leading-relaxed">
        <Trophy className="mt-1 size-5 shrink-0 text-gold" aria-hidden="true" />
        <span>{`🏆 సువర్ణావకాశం! ప్రస్తుతం మీ ${data.label} విభాగంలో పోటీదారులు చాలా తక్కువగా ఉన్నారు. మీరు ఇప్పుడే పోటీలో పాల్గొంటే సులభంగా విజేతగా లేదా రన్నర్-అప్ (Runner-up) అవార్డు గెలుచుకునే గొప్ప అవకాశం ఉంది! ఇప్పుడే జాయిన్ అవ్వండి.`}</span>
      </p>
      <p className="text-sm">ప్రస్తుతం ఈ విభాగంలో {data.contestants} మంది మాత్రమే ఉన్నారు.</p>
      <Button type="button" className="h-12 text-base" onClick={() => setOpen(true)}>ఇప్పుడే జాయిన్ అవ్వండి</Button>
    </section>}
    <AwardEntryDialog open={open} onOpenChange={close} {...(data ? { initialCategory: data.category } : {})} />
  </>;
}

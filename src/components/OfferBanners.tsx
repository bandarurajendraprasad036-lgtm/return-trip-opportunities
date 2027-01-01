import { Link } from '@tanstack/react-router';
import { BellRing, BriefcaseBusiness, Gift } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { VOTER_OFFER_NOTE, useGrowthOffers } from '@/lib/growth-offers';

/** "Vote and get the lifetime membership free" — home competition section and every voting box popup. */
export function VoterLifetimeBanner() {
  const { data } = useGrowthOffers();
  const offer = data?.voterLifetime;
  if (!offer?.enabled || !offer.text.trim()) return null;
  return <aside aria-label="ఓటర్లకు ఉచిత మెంబర్‌షిప్ ఆఫర్" className="flex items-start gap-2 rounded-xl border-2 border-gold bg-primary p-3 text-primary-foreground">
    <Gift aria-hidden="true" className="mt-0.5 size-6 shrink-0" />
    <div className="flex min-w-0 flex-col gap-1">
      <p className="text-pretty text-base font-extrabold leading-snug">{offer.text}</p>
      <p className="text-pretty text-xs leading-relaxed opacity-90">{VOTER_OFFER_NOTE}</p>
    </div>
  </aside>;
}

/** The 31 December joining offer: shown only while the admin keeps it ON, with the admin's own text. */
export function Dec31OfferBanner() {
  const { data } = useGrowthOffers();
  const offer = data?.dec31;
  const lines = (offer?.lines ?? []).map(line => line.trim()).filter(Boolean);
  if (!offer?.enabled || (!offer.title.trim() && !lines.length)) return null;
  return <aside aria-label={offer.title || 'డిసెంబర్ 31 ప్రత్యేక ఆఫర్'} className="flex flex-col gap-2 rounded-xl border-2 border-gold bg-royal p-3 text-on-royal">
    {offer.title.trim() && <p className="flex items-center gap-2 text-base font-extrabold text-gold"><Gift aria-hidden="true" className="size-5 shrink-0" />{offer.title}</p>}
    {lines.length > 0 && <ul className="flex flex-col gap-2 text-pretty text-sm font-bold leading-relaxed">
      {lines.map((line, index) => <li key={index} className="flex items-start gap-2">{index % 2 ? <BellRing aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-gold" /> : <BriefcaseBusiness aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-gold" />}{line}</li>)}
    </ul>}
    {offer.button.trim() && <Button asChild className="min-h-11 bg-gold text-royal hover:bg-gold/90"><Link to="/auth">{offer.button}</Link></Button>}
  </aside>;
}

/** Employers: 3 free job ads; seekers: posting & applying free. Home jobs area and the jobs pages. */
export function JobsOfferBanner({ withActions = false }: { withActions?: boolean }) {
  const { data } = useGrowthOffers();
  const offer = data?.jobs;
  if (!offer?.enabled || !offer.text.trim()) return null;
  return <aside aria-label="జాబ్స్ ఉచిత ఆఫర్" className="flex flex-col gap-2 rounded-xl border-2 border-gold bg-card p-3 text-card-foreground">
    <div className="flex items-start gap-2">
      <BriefcaseBusiness aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-gold" />
      <p className="whitespace-pre-line text-pretty text-sm font-bold leading-relaxed">{offer.text}</p>
    </div>
    {withActions && <div className="grid grid-cols-2 gap-2">
      <Button asChild className="h-auto min-h-11 whitespace-normal"><Link to="/post/new" search={{ kind: 'employer' }}>జాబ్ యాడ్ ఇవ్వండి (ఉచితం)</Link></Button>
      <Button asChild variant="outline" className="h-auto min-h-11 whitespace-normal"><Link to="/post/new" search={{ kind: 'seeker' }}>నాకు జాబ్ కావాలి</Link></Button>
    </div>}
  </aside>;
}

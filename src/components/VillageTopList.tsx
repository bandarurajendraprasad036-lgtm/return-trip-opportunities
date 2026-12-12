import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Phone, Truck, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';

type Person = { id: string; source: 'listing' | 'member'; name: string; category: string; vehicle_type?: string | null; phone?: string };
type VillageTop = { vehicles: Person[]; services: Person[] };

/** First thing a visitor sees for their village: local vehicle owners and service providers, no login needed. */
export function VillageTopList({ town }: { town: string }) {
  const place = town.replace(/[\s/]+$/, '').trim();
  const { data } = useQuery({
    queryKey: ['village-top', place.toLowerCase()],
    enabled: place.length >= 2,
    queryFn: async () => (await supabase.rpc('village_top', { _town: place })).data as VillageTop | null,
  });
  if (!data || (!data.vehicles.length && !data.services.length)) return null;
  return <section aria-labelledby="village-top" className="flex flex-col gap-3 rounded-xl border-2 border-gold p-3">
    <h2 id="village-top" className="text-lg font-extrabold text-gold text-balance">{place} లో అందుబాటులో ఉన్నవారు</h2>
    <Group title="ఆటో / గూడ్స్ వాహనాలు" icon={<Truck className="size-5" aria-hidden="true" />} people={data.vehicles} />
    <Group title="సర్వీస్ ప్రొవైడర్లు (Electrician, Plumber, Mechanic…)" icon={<Wrench className="size-5" aria-hidden="true" />} people={data.services} />
  </section>;
}

function Group({ title, icon, people }: { title: string; icon: React.ReactNode; people: Person[] }) {
  if (!people.length) return null;
  return <div className="flex flex-col gap-2">
    <h3 className="flex items-center gap-2 font-bold">{icon}{title} ({people.length})</h3>
    <ul className="flex flex-col gap-1.5">
      {people.map(p => <li key={`${p.source}-${p.id}`} className="flex items-center justify-between gap-2 rounded-lg border p-2">
        <span className="min-w-0">
          <span className="block truncate font-bold">{p.name}</span>
          <span className="block truncate text-sm">{[p.category, p.vehicle_type].filter(Boolean).join(' · ')}</span>
        </span>
        {p.source === 'listing' && p.phone
          ? <Button asChild size="sm" className="shrink-0 gap-1"><a href={`tel:+91${p.phone}`} aria-label={`${p.name} కు కాల్ చేయండి`}><Phone className="size-4" aria-hidden="true" />కాల్</a></Button>
          : <Button asChild size="sm" variant="outline" className="shrink-0"><Link to="/profile/$userId" params={{ userId: p.id }}>చూడండి</Link></Button>}
      </li>)}
    </ul>
  </div>;
}

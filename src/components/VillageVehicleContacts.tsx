import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { MessageCircle, Phone, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { contactTown, contactWhatsAppUrl, displayContactName, sortContacts, type VehicleContact } from '@/lib/vehicle-contacts';

/**
 * Every saved vehicle number in the searched village (admin uploads and members), with Call and WhatsApp,
 * so someone who needs a vehicle can contact a driver straight away, even when the driver's name is missing.
 */
export function VillageVehicleContacts({ town, vehicle, section }: { town: string; vehicle?: string; section?: 'goods' | 'returns' | 'cars' }) {
  const id = useId();
  const place = contactTown(town);
  const [type, setType] = useState(vehicle ?? '');
  const query = useQuery({
    queryKey: ['village-vehicle-contacts', place.toLowerCase(), section ?? ''],
    enabled: place.length >= 2,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('village_vehicle_contacts', { _town: place, _section: section ?? null });
      if (error) throw error;
      return sortContacts((data ?? []) as unknown as VehicleContact[]);
    },
  });
  if (place.length < 2) return null;

  const all = query.data ?? [];
  const types = [...new Set(all.map(c => c.vehicle.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const shown = type ? all.filter(c => c.vehicle.trim().toLowerCase() === type.toLowerCase()) : all;

  return <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-xl border-2 border-gold bg-card p-3 text-card-foreground">
    <h2 id={`${id}-title`} className="flex items-center gap-2 text-lg font-extrabold text-gold text-balance">
      <Truck aria-hidden="true" className="size-5 shrink-0" />{place} లో వాహనాల నంబర్లు · Vehicle numbers
    </h2>
    {query.isPending && <p role="status" className="text-sm">నంబర్లు వస్తున్నాయి…</p>}
    {query.isError && <div className="flex items-center gap-2"><p role="alert" className="text-sm">నంబర్లు రాలేదు.</p><Button size="sm" variant="outline" onClick={() => void query.refetch()}>మళ్ళీ చూడండి</Button></div>}
    {query.isSuccess && all.length === 0 && <p className="text-sm leading-relaxed">ఈ ఊరిలో ఇంకా వాహన నంబర్లు లేవు. పైన గంట కొడితే వాహనదారులకు తెలుస్తుంది.</p>}

    {types.length > 1 && <div role="group" aria-label="వాహన రకం ఎంచుకోండి" className="flex flex-wrap gap-2">
      <Button type="button" size="sm" variant={type ? 'outline' : 'default'} aria-pressed={!type} onClick={() => setType('')}>అన్నీ · All ({all.length})</Button>
      {types.map(t => <Button key={t} type="button" size="sm" variant={type.toLowerCase() === t.toLowerCase() ? 'default' : 'outline'} aria-pressed={type.toLowerCase() === t.toLowerCase()} onClick={() => setType(t)} translate="no">{t}</Button>)}
    </div>}

    {shown.length > 0 && <ul className="flex flex-col gap-2" aria-label={`${place} వాహన నంబర్లు`}>
      {shown.map(contact => <ContactRow key={`${contact.source}-${contact.id}`} contact={contact} />)}
    </ul>}
    {query.isSuccess && all.length > 0 && shown.length === 0 && <p className="text-sm">ఈ రకం వాహనాలు ఇక్కడ లేవు.</p>}
  </section>;
}

function ContactRow({ contact }: { contact: VehicleContact }) {
  const name = displayContactName(contact);
  return <li className="flex flex-col gap-2 rounded-lg border bg-background p-2 sm:flex-row sm:items-center sm:justify-between">
    <span className="min-w-0" translate="no">
      <span className="block truncate font-bold">{name}</span>
      <span className="block truncate text-sm text-muted-foreground">{contact.vehicle}{contact.phone ? ` · ${contact.phone}` : ''}</span>
    </span>
    {contact.phone
      ? <span className="flex shrink-0 gap-2">
        <Button asChild size="sm" className="min-h-11 flex-1 gap-1 sm:flex-none"><a href={`tel:+91${contact.phone}`} aria-label={`${name} కు కాల్ చేయండి`}><Phone aria-hidden="true" className="size-4" />కాల్ · Call</a></Button>
        <Button asChild size="sm" variant="outline" className="min-h-11 flex-1 gap-1 sm:flex-none"><a href={contactWhatsAppUrl(contact.phone)} target="_blank" rel="noopener noreferrer" aria-label={`${name} కు WhatsApp చేయండి`}><MessageCircle aria-hidden="true" className="size-4" />WhatsApp</a></Button>
      </span>
      : <Button asChild size="sm" variant="outline" className="min-h-11 shrink-0"><Link to="/profile/$userId" params={{ userId: contact.id }}>చూడండి · View</Link></Button>}
  </li>;
}

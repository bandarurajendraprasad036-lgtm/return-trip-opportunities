import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BookUser } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { IndiaPlaceInput } from '@/components/IndiaPlaceInput';
import { supabase } from '@/integrations/supabase/client';
import { inviteErrorMessage } from '@/lib/invites';
import { useMe } from '@/lib/session';

type Listing = { id: string; town: string; district: string | null; kind: 'vehicle' | 'service'; category: string; vehicle_type: string | null; name: string; phone: string; active: boolean };
const QUERY = ['my-directory-listings'];

/**
 * Village directory entries the admin added for this person's number, linked to the account once the number was
 * verified at login. The owner edits name, village, profession / vehicle and can hide the entry.
 */
export function MyDirectoryListings() {
  const { data: me } = useMe();
  const listings = useQuery({
    queryKey: [...QUERY, me?.id],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_directory_listings');
      if (error) throw error;
      return (data ?? []) as unknown as Listing[];
    },
  });
  if (!listings.data?.length) return null;
  return <section aria-labelledby="my-directory-title" className="flex flex-col gap-3 border-b px-3 py-5">
    <h2 id="my-directory-title" className="flex items-center gap-2 text-xl font-bold">
      <BookUser className="size-5 text-gold" aria-hidden="true" />ఊరి డైరెక్టరీలో నా వివరాలు · My directory listing
    </h2>
    <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
      మీ నంబర్ ({listings.data[0]!.phone}) తో ఇవి ముందే సేవ్ అయ్యాయి — ఇప్పుడు మీ ఖాతాకు లింక్ అయ్యాయి. మీ పేరు, ఊరు, వృత్తి / వాహనం మార్చుకోవచ్చు.
    </p>
    {listings.data.map(listing => <ListingForm key={listing.id} listing={listing} />)}
  </section>;
}

function ListingForm({ listing }: { listing: Listing }) {
  const qc = useQueryClient();
  const id = useId();
  const [name, setName] = useState(listing.name);
  const [town, setTown] = useState(listing.town);
  const [district, setDistrict] = useState(listing.district ?? '');
  const [category, setCategory] = useState(listing.category);
  const [vehicle, setVehicle] = useState(listing.vehicle_type ?? '');
  const [active, setActive] = useState(listing.active);
  const [busy, setBusy] = useState(false);
  const isVehicle = listing.kind === 'vehicle';

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    const { error } = await supabase.rpc('update_my_directory_listing', {
      _id: listing.id, _name: name, _town: town, _district: district, _category: category, _vehicle_type: isVehicle ? vehicle : null, _active: active,
    });
    setBusy(false);
    if (error) { toast.error(inviteErrorMessage(error)); return; }
    toast.success('డైరెక్టరీ వివరాలు సేవ్ అయ్యాయి');
    await qc.invalidateQueries({ queryKey: QUERY });
    await qc.invalidateQueries({ queryKey: ['village-top'] });
  };

  return <form onSubmit={save} className="flex flex-col gap-2 rounded-lg border p-3">
    <Label htmlFor={`${id}-name`}>పేరు · Name</Label>
    <Input id={`${id}-name`} value={name} maxLength={60} onChange={event => setName(event.target.value)} className="h-12 text-base" required minLength={2} />
    <Label htmlFor={`${id}-town`}>ఊరు · Village</Label>
    <IndiaPlaceInput id={`${id}-town`} value={town} maxLength={80} onChange={value => { setTown(value); setDistrict(''); }}
      onSelect={point => setDistrict(point.label?.split(' · ')[1]?.trim() ?? '')} />
    {district && <p className="text-xs text-muted-foreground">జిల్లా · District: {district}</p>}
    <Label htmlFor={`${id}-category`}>{isVehicle ? 'వాహనం రకం · Vehicle category' : 'వృత్తి · Profession'}</Label>
    <Input id={`${id}-category`} value={category} maxLength={40} onChange={event => setCategory(event.target.value)} className="h-12 text-base" required minLength={2} placeholder={isVehicle ? 'ఉదా: Lorry' : 'ఉదా: Plumber'} />
    {isVehicle && <>
      <Label htmlFor={`${id}-vehicle`}>వాహన వివరాలు · Vehicle details</Label>
      <Input id={`${id}-vehicle`} value={vehicle} maxLength={40} onChange={event => setVehicle(event.target.value)} className="h-12 text-base" placeholder="ఉదా: Tata Ace, 10 టైర్ లారీ" />
    </>}
    <div className="flex items-center justify-between gap-3 rounded-md border p-2">
      <Label htmlFor={`${id}-active`} className="text-sm">ఊరి డైరెక్టరీలో చూపించాలి · Show in directory</Label>
      <Switch id={`${id}-active`} checked={active} onCheckedChange={setActive} />
    </div>
    <Button type="submit" disabled={busy} className="min-h-12">{busy ? 'సేవ్ చేస్తున్నాం…' : 'వివరాలు సేవ్ చేయండి · Save'}</Button>
  </form>;
}

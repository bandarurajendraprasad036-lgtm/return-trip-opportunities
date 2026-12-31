import { ADMIN_DISPLAY_NAME, isAdminNumber } from '@/lib/phone';
import { useQuery } from '@tanstack/react-query';
import { Phone, Truck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { CallButtons } from '@/components/CallManager';
import { PostCard, type Post } from '@/components/PostCard';
import { SignedImg } from '@/components/SignedImg';
import { vehicleTypeLabel } from '@/lib/vehicle-types';
import { gapKmText, type RouteGap } from '@/lib/use-along-route';

type OwnerCard = { post_id: string; owner_id: string; full_name: string; phone: string; photo: string };

/**
 * Under the route map: every live vehicle on the searched route or within 30 km of it, with the owner's
 * name, photo, vehicle category, mobile and call / bell buttons. Contact fields follow the owner's
 * privacy choices (₹749 members and admins see them all).
 */
export function AvailableVehicles({ rows, loading, meId, gaps, searchFrom = '', searchTo = '' }: { rows: Post[]; loading: boolean; meId?: string | undefined; gaps?: ReadonlyMap<string, RouteGap> | undefined; searchFrom?: string; searchTo?: string }) {
  const ids = rows.map(post => post.id).slice(0, 30);
  const owners = useQuery({
    queryKey: ['vehicle-owner-cards', ids],
    enabled: ids.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('vehicle_owner_cards', { _posts: ids });
      if (error) throw error;
      return new Map((data ?? []).map((row: OwnerCard) => [row.post_id, row]));
    },
  });

  return <section aria-live="polite" aria-labelledby="available-vehicles-title" className="flex flex-col gap-2">
    <h3 id="available-vehicles-title" className="flex items-center gap-2 text-base font-bold">
      <Truck className="size-5 shrink-0 text-primary" aria-hidden="true" />
      అందుబాటులో ఉన్న వాహనాలు · Available Vehicles {!loading && `(${rows.length})`}
    </h3>
    {loading && <p role="status" className="text-sm">వాహనాలు వెతుకుతున్నాం…</p>}
    {!loading && rows.length === 0 && <p className="rounded-md border border-dashed p-3 text-center font-semibold">ప్రస్తుతం ఈ రూట్‌లో వెహికల్స్ అందుబాటులో లేవు</p>}
    {rows.slice(0, 30).map(post => {
      const owner = owners.data?.get(post.id);
      const name = owner?.full_name.trim() || 'వాహన ఓనర్';
      return <article key={post.id} className="flex flex-col gap-2 rounded-lg border bg-card p-2">
        <div className="flex items-center gap-3">
          {owner?.photo
            ? <SignedImg src={owner.photo} alt="" className="size-12 shrink-0 rounded-full border-2 border-primary object-cover" />
            : <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-primary text-xl font-bold text-primary-foreground">{(name[0] ?? '?').toUpperCase()}</span>}
          <span className="min-w-0 flex-1 break-words" translate="no">
            <span className="block font-bold leading-tight">{name}</span>
            <span className="block text-sm">{post.vehicle_name || vehicleTypeLabel(post.vehicle_type) || 'వాహనం'}</span>
            {owner?.phone && isAdminNumber(owner.phone)
              ? <span className="font-semibold">{ADMIN_DISPLAY_NAME}</span>
              : owner?.phone
              ? <a href={`tel:+91${owner.phone}`} className="flex items-center gap-1 font-semibold underline"><Phone className="size-4" aria-hidden="true" />{owner.phone}</a>
              : <span className="block text-xs text-muted-foreground">మొబైల్ నంబర్ ఓనర్ దాచారు · ₹749 ప్లాన్‌లో కనిపిస్తుంది</span>}
          </span>
        </div>
        {gaps?.get(post.id) && <RouteGapNote gap={gaps.get(post.id)!} post={post} searchFrom={searchFrom} searchTo={searchTo} />}
        <PostCard post={post} meId={meId} compact />
        {meId && meId !== post.user_id && <CallButtons peer={post.user_id} />}
      </article>;
    })}
  </section>;
}

/** Road km between the vehicle's towns and the searched towns, e.g. "మంచిర్యాల నుండి బెల్లంపల్లి 30.2 కి.మీ. (రోడ్డు దూరం)". */
function RouteGapNote({ gap, post, searchFrom, searchTo }: { gap: RouteGap; post: Post; searchFrom: string; searchTo: string }) {
  const lines = [
    gap.startGapKm >= 1 && searchFrom ? `${post.from_place || 'వాహనం దారి'} నుండి ${searchFrom} ${gapKmText(gap.startRoadKm, gap.startGapKm)}` : '',
    gap.endGapKm >= 1 && searchTo ? `${post.to_place || 'వాహనం దారి'} నుండి ${searchTo} ${gapKmText(gap.endRoadKm, gap.endGapKm)}` : '',
  ].filter(Boolean);
  return <p translate="no" className="rounded-md bg-muted px-2 py-1 text-sm leading-relaxed">
    {lines.length ? lines.join(' · ') : 'మీ రూట్ ఈ వాహనం దారిలోనే ఉంది'}
    <span className="block text-xs text-muted-foreground">{gap.radiusKm} కి.మీ. (మీ ప్రయాణ దూరంలో 25%) పరిధిలో సరిపోయింది</span>
  </p>;
}

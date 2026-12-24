import { useState } from 'react';
import { Bell } from 'lucide-react';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { BellPaymentNotice } from '@/components/BellPaymentNotice';
import type { VehiclePageKind } from '@/lib/vehicle-page';
import { ResponsibilityNotice } from '@/components/ResponsibilityNotice';
import { rememberAreaIfEmpty } from '@/lib/master-area';
import { playTapBell } from '@/lib/bell';
import { bellErrorMessage, OWN_POST_MESSAGE, requireCompleteProfile, retryBell, signedInUserId } from '@/lib/bell-request';
import { VEHICLE_BELL_ROLE_LABELS, vehicleBellLabel, vehicleDemandCategory, type VehicleBellRole } from '@/lib/vehicle-demand';

/**
 * All-India: ₹749 owners whose vehicle road passes these towns (either direction, within 30 km)
 * get an instant notice. Best effort; the bell itself is already saved.
 */
export async function alertRouteOwners(from: string, to: string) {
  try {
    const { placePoint } = await import('@/lib/place-points');
    const [a, b, demand] = await Promise.all([placePoint(from), placePoint(to), supabase.rpc('my_latest_vehicle_demand')]);
    if (!a || !b || demand.error || !demand.data) return;
    await supabase.rpc('notify_route_owners', { _demand: demand.data, _from_lat: a.latitude, _from_lng: a.longitude, _to_lat: b.latitude, _to_lng: b.longitude });
  } catch { /* Owners still see the bell in the bell list. */ }
}

export function VehicleDemandBell({ postId, ownerId, postRoute, category, from, to, vehicle, date }: { date?: string | undefined; postId?: string; ownerId?: string; postRoute?: { from_place: string | null; to_place: string | null; vehicle_type: string | null }; category?: VehiclePageKind; from?: string; to?: string; vehicle?: string }) {
  const nav = useNavigate();
  const [consent, setConsent] = useState(false), [payment, setPayment] = useState(false), [busy, setBusy] = useState(false);
  const [role, setRole] = useState<VehicleBellRole | null>(null);
  async function open() {
    try {
      const me = await signedInUserId();
      if (me && ownerId && me === ownerId) { toast.info(OWN_POST_MESSAGE, { duration: 7000 }); return; }
      await requireCompleteProfile();
      setRole(null);
      setConsent(true);
    } catch (error) { toast.error(bellErrorMessage(error), { duration: 8000 }); }
  }
  async function ring() {
    if (busy) return;
    if (!role) { toast.error('మీరు వెహికల్ ఓనరా లేక వెహికల్ కావాలా ఎంచుకోండి'); return; }
    playTapBell();
    setBusy(true);
    try {
      await requireCompleteProfile();
      const baseVehicle = vehicle ?? postRoute?.vehicle_type ?? '';
      const vehicleValue = vehicleBellLabel(baseVehicle, role);
      const args = { ...(postId ? { _post: postId, _vehicle: vehicleValue } : { _category: category ?? 'goods', _from: from ?? '', _to: to ?? '', _vehicle: vehicleValue }), _name_consent: false };
      // A chosen future day is kept with the bell, so the owner's list shows that day, not today.
      await retryBell(() => !postId && date ? supabase.rpc('ring_vehicle_demand_on_date', { ...args, _date: date }) : supabase.rpc('ring_vehicle_demand', args));
      if (!postId && from && to && (category === 'returns' || category === 'cars')) void alertRouteOwners(from, to);
      setConsent(false);
      setRole(null);
      if (from) rememberAreaIfEmpty(from);
      toast.success('గంట నమోదైంది. "గంట కొట్టిన వాళ్ళు" జాబితాలో మీరు కనిపిస్తారు', { duration: 7000 });
      const section = postId && postRoute ? vehicleDemandCategory(postRoute) : (category ?? 'goods');
      await nav({ to: '/bell-board', search: { section } });
    } catch (error) { toast.error(bellErrorMessage(error), { duration: 8000 }); } finally { setBusy(false); }
  }
  return <><Button type="button" variant="outline" size="icon" className="shrink-0" aria-label="గంట · Bell" disabled={busy} onClick={() => void open()}><Bell /></Button><Dialog open={consent} onOpenChange={openState => { setConsent(openState); if (!openState) setRole(null); }}><DialogContent aria-describedby={undefined}><DialogTitle>మీరు వెహికల్ ఓనరా లేక వెహికల్ కావాలా?</DialogTitle><div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup" aria-label="మీరు వెహికల్ ఓనరా లేక వెహికల్ కావాలా?">{(['owner', 'customer'] as const).map(option => <Button key={option} type="button" variant={role === option ? 'default' : 'outline'} aria-pressed={role === option} className="h-auto min-h-12 whitespace-normal py-2" onClick={() => setRole(option)}>{VEHICLE_BELL_ROLE_LABELS[option]}</Button>)}</div><ResponsibilityNotice prominent /><Button className="h-auto whitespace-normal" disabled={busy || !role} onClick={() => void ring()}><Bell />గంట కొట్టండి</Button></DialogContent></Dialog><BellPaymentNotice open={payment} onOpenChange={setPayment} /></>;
}

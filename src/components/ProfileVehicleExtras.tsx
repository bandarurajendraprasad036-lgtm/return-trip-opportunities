import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Extras = { vehicle_number: string | null; regular_tons: number | null };

/**
 * Vehicle owner: the vehicle number. Businessman: how many tons they regularly need.
 * Saved with its own button (it sits inside the profile form, so it never submits that form).
 */
export function ProfileVehicleExtras({ mode }: { mode: 'owner' | 'business' }) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['profile-vehicle-extras', me?.id], enabled: !!me,
    queryFn: async () => {
      const r = await supabase.from('profiles').select('vehicle_number,regular_tons').eq('id', me!.id).maybeSingle();
      if (r.error) throw r.error;
      return (r.data ?? { vehicle_number: null, regular_tons: null }) as Extras;
    },
  });
  const [plate, setPlate] = useState('');
  const [tons, setTons] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!data) return;
    setPlate(data.vehicle_number ?? '');
    setTons(data.regular_tons == null ? '' : String(data.regular_tons));
  }, [data]);
  if (!me) return null;

  const save = async () => {
    const tonValue = tons.trim() ? Number(tons) : null;
    if (tonValue !== null && !(tonValue > 0 && tonValue <= 100)) { toast.error('టన్నులు 0.1 నుండి 100 లోపు రాయండి'); return; }
    setBusy(true);
    try {
      const r = await supabase.rpc('save_my_vehicle_extras', {
        _vehicle_number: mode === 'owner' ? plate : data?.vehicle_number ?? '',
        _regular_tons: (mode === 'business' ? tonValue : data?.regular_tons ?? null) as number,
      });
      if (r.error) throw r.error;
      await qc.invalidateQueries({ queryKey: ['profile-vehicle-extras', me.id] });
      toast.success('భద్రపరిచాం');
    } catch (error) {
      toast.error(error instanceof Error && error.message.includes('BAD_VEHICLE_NUMBER') ? 'వాహనం నంబర్ సరిగ్గా రాయండి - ఉదా: TS 19 AB 1234' : 'భద్రపరచలేదు; మళ్ళీ ప్రయత్నించండి');
    } finally { setBusy(false); }
  };

  const id = mode === 'owner' ? 'account-vehicle-number' : 'account-regular-tons';
  return <div className="flex flex-col gap-1">
    <Label htmlFor={id}>{mode === 'owner' ? 'వాహనం నంబర్ · Vehicle number' : 'రెగ్యులర్‌గా ఎన్ని టన్నుల వాహనం అవసరం ఉంటుంది? · Regular tons needed'}</Label>
    <div className="flex gap-2">
      {mode === 'owner'
        ? <Input id={id} value={plate} onChange={event => setPlate(event.target.value.toUpperCase())} placeholder="ఉదా: TS 19 AB 1234" maxLength={15} autoCapitalize="characters" translate="no" className="min-w-0 flex-1" />
        : <Input id={id} type="number" inputMode="decimal" min="0.1" max="100" step="0.1" value={tons} onChange={event => setTons(event.target.value)} placeholder="ఉదా: 5" className="min-w-0 flex-1" />}
      <Button type="button" className="min-h-12" disabled={busy} onClick={() => void save()}>భద్రపరచండి</Button>
    </div>
  </div>;
}

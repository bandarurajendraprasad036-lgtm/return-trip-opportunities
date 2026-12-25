import { useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';

const isPaid = (profile: { is_prime?: boolean; prime_until?: string | null } | null | undefined) =>
  !!profile && (profile.is_prime === true || (!!profile.prime_until && profile.prime_until >= new Date().toISOString().slice(0, 10)));

/** Paid members only: "నేను ఎలాంటి నంబర్ ఇవ్వలేను" — ON means no number-request alerts at all. */
export function NumberRequestOptOut() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const [busy, setBusy] = useState(false);
  if (!me || !isPaid(me.profile)) return null;
  const on = me.profile?.no_number_requests === true;

  const change = async (next: boolean) => {
    setBusy(true);
    const { error } = await supabase.rpc('set_no_number_requests', { _on: next });
    setBusy(false);
    if (error) { toast.error('మార్చలేకపోయాం. మళ్ళీ ప్రయత్నించండి'); return; }
    toast.success(next ? 'సరే, మీకు నంబర్ అభ్యర్థనలు రావు' : 'నంబర్ అభ్యర్థనలు మళ్ళీ వస్తాయి');
    await qc.invalidateQueries({ queryKey: ['me'] });
  };

  return <div className="flex items-center justify-between gap-3 rounded-xl border border-gold p-3">
    <Label htmlFor={`${id}-optout`} className="flex flex-col gap-1 text-base leading-snug">
      <span className="font-bold">నేను ఎలాంటి నంబర్ ఇవ్వలేను</span>
      <span className="text-sm font-normal">ఆన్ చేస్తే, "ఎవరికైనా నంబర్ కావాలి" అలర్ట్స్ మీకు అస్సలు రావు.</span>
    </Label>
    <Switch id={`${id}-optout`} checked={on} disabled={busy} onCheckedChange={value => void change(value)} />
  </div>;
}

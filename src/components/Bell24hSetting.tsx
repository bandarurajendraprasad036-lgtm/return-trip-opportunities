import { useEffect, useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { bell24h, setBell24h } from '@/lib/bell';
import { useMe } from '@/lib/session';

/** Vehicle owners: keep the bell (Swiggy bell or normal notice) on 24 hours; only no internet stops it. */
export function Bell24hSetting() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const queryKey = ['bell-24h', me?.id];
  const saved = useQuery({
    queryKey,
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await supabase.from('notification_preferences').select('always_on').eq('user_id', me!.id).maybeSingle();
      if (error) throw error;
      return !!data?.always_on;
    },
  });
  // Keep this device's sound rule in step with the account setting.
  useEffect(() => { if (saved.data !== undefined && saved.data !== bell24h()) setBell24h(saved.data); }, [saved.data]);

  if (!me) return null;
  const on = saved.data ?? false;
  const toggle = async (next: boolean) => {
    setBusy(true);
    const { error } = await supabase.from('notification_preferences').upsert({ user_id: me.id, always_on: next }, { onConflict: 'user_id' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return; }
    setBell24h(next);
    qc.setQueryData(queryKey, next);
    toast.success(next ? '24 గంటల బెల్ ఆన్ అయింది' : '24 గంటల బెల్ ఆఫ్ అయింది');
  };

  return <div className="flex items-start justify-between gap-3 rounded-lg border-2 border-primary p-3">
    <Label htmlFor={id} className="flex flex-col gap-1">
      <span className="text-lg font-bold">24 గంటల బెల్ · 24 Hours Bell ON</span>
      <span className="text-sm font-normal leading-relaxed text-muted-foreground">వాహన ఓనర్స్ కోసం: రాత్రి, పగలు ఎప్పుడైనా స్విగ్గీ బెల్ / నోటిఫికేషన్ వస్తుంది. మీ ఫోన్‌లో నెట్ ఆఫ్ అయితేనే రాదు.</span>
    </Label>
    <Switch id={id} checked={on} disabled={busy || saved.isPending} onCheckedChange={value => void toggle(value)} />
  </div>;
}

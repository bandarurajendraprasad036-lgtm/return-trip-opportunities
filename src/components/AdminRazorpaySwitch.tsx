import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { RAZORPAY_KEY, parseRazorpay } from '@/lib/razorpay-setting';
import { PUBLIC_SETTINGS_QUERY } from '@/lib/use-public-settings';
import { useMe } from '@/lib/session';

/** Razorpay ON/OFF (default ON). The QR scanner payment is separate and keeps working either way. */
export function AdminRazorpaySwitch() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const queryKey = ['admin-razorpay'];
  const setting = useQuery({
    queryKey,
    enabled: !!me?.isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', RAZORPAY_KEY).maybeSingle();
      if (error) throw error;
      return parseRazorpay(data?.value);
    },
  });

  const toggle = async (enabled: boolean) => {
    setBusy(true);
    const { error } = await supabase.from('app_settings').upsert({ key: RAZORPAY_KEY, value: JSON.stringify({ enabled }), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return; }
    qc.setQueryData(queryKey, enabled);
    await qc.invalidateQueries({ queryKey: PUBLIC_SETTINGS_QUERY });
    toast.success(enabled ? 'Razorpay ఆన్ చేశాం' : 'Razorpay ఆఫ్ చేశాం');
  };

  return <section className="flex flex-col gap-3 rounded-xl border bg-card p-4" aria-labelledby={`${id}-title`}>
    <h3 id={`${id}-title`} className="text-xl font-bold">Razorpay · ON/OFF</h3>
    {setting.isPending && <p role="status">చూస్తున్నాం…</p>}
    {setting.isError && <p role="alert">సెట్టింగ్ రాలేదు</p>}
    {setting.data !== undefined && <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
      <Label htmlFor={`${id}-switch`} className="flex flex-col gap-0.5">
        <span className="text-base font-bold">Razorpay పేమెంట్ · {setting.data ? 'ON' : 'OFF'}</span>
        <span className="text-sm font-normal leading-relaxed text-muted-foreground">QR స్కానర్ పేమెంట్ దీనితో సంబంధం లేకుండా ఎప్పుడూ పనిచేస్తుంది.</span>
      </Label>
      <Switch id={`${id}-switch`} checked={setting.data} disabled={busy} onCheckedChange={value => void toggle(value)} />
    </div>}
  </section>;
}

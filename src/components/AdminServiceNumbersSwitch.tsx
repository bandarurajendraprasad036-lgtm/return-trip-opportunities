import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { parseJson } from '@/lib/whatsapp-settings';

/** Must stay in step with public.service_numbers_free_open() (drizzle/migrations/0222). */
export const SERVICE_NUMBERS_KEY = 'service_numbers_config';
type ServiceNumbersConfig = { free_users_see_numbers?: boolean };

/**
 * Admin: "Show 3 Numbers to Free Users". OFF (default): only paid members see the 3 service numbers straight away;
 * free members see them after sharing the poster. ON: everyone sees them. The database decides, not the page.
 */
export function AdminServiceNumbersSwitch() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const queryKey = ['admin-service-numbers-config'];
  const config = useQuery({
    queryKey,
    enabled: !!me?.isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', SERVICE_NUMBERS_KEY).maybeSingle();
      if (error) throw error;
      return parseJson<ServiceNumbersConfig>(data?.value, {});
    },
  });
  const on = !!config.data?.free_users_see_numbers;

  const toggle = async (next: boolean) => {
    setBusy(true);
    const value: ServiceNumbersConfig = { ...config.data, free_users_see_numbers: next };
    const { error } = await supabase.from('app_settings').upsert({ key: SERVICE_NUMBERS_KEY, value: JSON.stringify(value), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return; }
    qc.setQueryData(queryKey, value);
    await qc.invalidateQueries({ queryKey: ['requested-numbers'] });
    await qc.invalidateQueries({ queryKey: ['service-priority'] });
    toast.success(next ? 'ఫ్రీ యూజర్లకు కూడా 3 నంబర్లు: ON' : 'ఫ్రీ యూజర్లకు 3 నంబర్లు: OFF (షేర్ చేసిన తర్వాతే)');
  };

  return <section className="flex flex-col gap-3 rounded-xl border bg-card p-4" aria-labelledby={`${id}-title`}>
    <h3 id={`${id}-title`} className="text-xl font-bold text-balance">సర్వీస్ నంబర్ల నియంత్రణ · Service numbers</h3>
    {config.isPending && <p role="status">చూస్తున్నాం…</p>}
    {config.isError && <p role="alert">సెట్టింగ్ రాలేదు</p>}
    {config.data && <div className="flex items-start justify-between gap-3 rounded-lg border p-3">
      <Label htmlFor={`${id}-free`} className="flex flex-col gap-1">
        <span className="text-base font-bold">ఫ్రీ యూజర్లకు కూడా 3 సర్వీస్ నంబర్లు చూపించాలా? (Show 3 Numbers to Free Users)</span>
        <span className="text-sm font-normal leading-relaxed text-muted-foreground">
          {on
            ? 'ON: పేడ్ & ఫ్రీ యూజర్లు అందరికీ 3 నంబర్లు నేరుగా కనిపిస్తాయి (బ్లర్ / షేర్ లేదు).'
            : 'OFF: పేడ్ కస్టమర్లకు నేరుగా; ఫ్రీ యూజర్లకు పోస్టర్ WhatsApp లో షేర్ చేసిన తర్వాత కనిపిస్తాయి.'}
        </span>
      </Label>
      <Switch id={`${id}-free`} checked={on} disabled={busy} onCheckedChange={next => void toggle(next)} />
    </div>}
  </section>;
}

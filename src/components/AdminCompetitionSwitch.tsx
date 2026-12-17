import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { COMPETITION_KEY, parseCompetition } from '@/lib/competition';
import { PUBLIC_SETTINGS_QUERY } from '@/lib/use-public-settings';
import { useMe } from '@/lib/session';

/** Competition ON/OFF: when OFF, awards, voting and the "vote now / later" popup disappear everywhere. */
export function AdminCompetitionSwitch() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const queryKey = ['admin-competition'];
  const setting = useQuery({
    queryKey,
    enabled: !!me?.isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', COMPETITION_KEY).maybeSingle();
      if (error) throw error;
      return parseCompetition(data?.value);
    },
  });

  const toggle = async (enabled: boolean) => {
    setBusy(true);
    const { error } = await supabase.from('app_settings').upsert({ key: COMPETITION_KEY, value: JSON.stringify({ enabled }), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return; }
    qc.setQueryData(queryKey, enabled);
    await qc.invalidateQueries({ queryKey: PUBLIC_SETTINGS_QUERY });
    toast.success(enabled ? 'కాంపిటీషన్ ఆన్ చేశాం' : 'కాంపిటీషన్ ఆఫ్ చేశాం: యాప్‌లో ఎక్కడా కనిపించదు');
  };

  return <section className="flex flex-col gap-3 rounded-xl border bg-card p-4" aria-labelledby={`${id}-title`}>
    <h3 id={`${id}-title`} className="text-xl font-bold">కాంపిటీషన్ · Competition ON/OFF</h3>
    {setting.isPending && <p role="status">చూస్తున్నాం…</p>}
    {setting.isError && <p role="alert">సెట్టింగ్ రాలేదు</p>}
    {setting.data !== undefined && <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
      <Label htmlFor={`${id}-switch`} className="flex flex-col gap-0.5">
        <span className="text-base font-bold">కాంపిటీషన్ (విజేతలు, ఓటింగ్, పాప్-అప్స్, బ్యానర్లు) · {setting.data ? 'ON' : 'OFF'}</span>
        <span className="text-sm font-normal leading-relaxed text-muted-foreground">
          {setting.data
            ? 'హోమ్‌లో అవార్డులు / ఓటింగ్ కనిపిస్తాయి; మొదటిసారి గంట కొట్టాక "ఓటు వేస్తాను / తర్వాత" పాప్-అప్ వస్తుంది. కేటగిరీలు అడ్మిన్ పేజీలో ఎడిట్ చేయండి.'
            : 'యాప్‌లో ఎక్కడా కాంపిటీషన్ కనిపించదు; గంట కొట్టాక ఓటు పాప్-అప్ రాదు.'}
        </span>
      </Label>
      <Switch id={`${id}-switch`} checked={setting.data} disabled={busy} onCheckedChange={value => void toggle(value)} />
    </div>}
  </section>;
}

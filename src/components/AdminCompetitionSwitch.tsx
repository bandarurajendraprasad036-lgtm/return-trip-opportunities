import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { COMPETITION_KEY, COMPETITION_PARTS, parseCompetitionSetting, type CompetitionSetting } from '@/lib/competition';
import { PUBLIC_SETTINGS_QUERY } from '@/lib/use-public-settings';
import { useMe } from '@/lib/session';

type SettingKey = keyof CompetitionSetting;

/** ON and OFF as two buttons: the active one is filled, so the current state is clear at a glance. */
function OnOffButtons({ labelId, on, busy, onChange }: { labelId: string; on: boolean; busy: boolean; onChange: (on: boolean) => void }) {
  return <div role="group" aria-labelledby={labelId} className="grid shrink-0 grid-cols-2 gap-1">
    <Button type="button" size="sm" variant={on ? 'default' : 'outline'} aria-pressed={on} disabled={busy} className="h-10 min-w-16" onClick={() => onChange(true)}>ON</Button>
    <Button type="button" size="sm" variant={on ? 'outline' : 'destructive'} aria-pressed={!on} disabled={busy} className="h-10 min-w-16" onClick={() => onChange(false)}>OFF</Button>
  </div>;
}

/**
 * Competition ON/OFF: the master switch hides everything about the competition; each part (awards and voting,
 * the vote popup after the bell, Reels Battle) also has its own ON/OFF.
 */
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
      return parseCompetitionSetting(data?.value);
    },
  });

  const save = async (key: SettingKey, on: boolean) => {
    const current = setting.data;
    if (!current || current[key] === on) return;
    const next = { ...current, [key]: on };
    setBusy(true);
    const { error } = await supabase.from('app_settings').upsert({ key: COMPETITION_KEY, value: JSON.stringify(next), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return; }
    qc.setQueryData(queryKey, next);
    await qc.invalidateQueries({ queryKey: PUBLIC_SETTINGS_QUERY });
    if (key === 'enabled') toast.success(on ? 'కాంపిటీషన్ ఆన్ చేశాం' : 'కాంపిటీషన్ ఆఫ్ చేశాం: యాప్‌లో ఎక్కడా కనిపించదు');
    else toast.success(`${COMPETITION_PARTS.find(part => part.key === key)?.label ?? ''}: ${on ? 'ON' : 'OFF'}`);
  };

  const data = setting.data;
  return <section className="flex flex-col gap-3 rounded-xl border bg-card p-4" aria-labelledby={`${id}-title`}>
    <h3 id={`${id}-title`} className="text-xl font-bold">కాంపిటీషన్ · Competition ON/OFF</h3>
    {setting.isPending && <p role="status">చూస్తున్నాం…</p>}
    {setting.isError && <p role="alert">సెట్టింగ్ రాలేదు</p>}
    {data && <>
      <div className="flex items-center justify-between gap-3 rounded-lg border-2 border-gold p-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span id={`${id}-master`} className="text-base font-bold">మొత్తం కాంపిటీషన్ · All competition · {data.enabled ? 'ON' : 'OFF'}</span>
          <span className="text-sm leading-relaxed text-muted-foreground">
            {data.enabled ? 'కింద ON లో ఉన్న భాగాలు యాప్‌లో కనిపిస్తాయి.' : 'యాప్‌లో ఎక్కడా కాంపిటీషన్ కనిపించదు (విజేతలు, ఓటింగ్, పాప్-అప్స్, Reels Battle).'}
          </span>
        </div>
        <OnOffButtons labelId={`${id}-master`} on={data.enabled} busy={busy} onChange={on => void save('enabled', on)} />
      </div>
      <ul className="flex flex-col gap-2" aria-label="కాంపిటీషన్ భాగాలు">
        {COMPETITION_PARTS.map(part => {
          const visible = data.enabled && data[part.key];
          return <li key={part.key} className="flex items-center justify-between gap-3 rounded-lg border p-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span id={`${id}-${part.key}`} className="text-sm font-bold leading-relaxed">{part.label}</span>
              <span className="text-xs text-muted-foreground">{visible ? 'యాప్‌లో కనిపిస్తోంది' : data[part.key] ? 'మొత్తం కాంపిటీషన్ OFF వల్ల దాచబడింది' : 'దాచబడింది'}</span>
            </div>
            <OnOffButtons labelId={`${id}-${part.key}`} on={data[part.key]} busy={busy} onChange={on => void save(part.key, on)} />
          </li>;
        })}
      </ul>
    </>}
  </section>;
}

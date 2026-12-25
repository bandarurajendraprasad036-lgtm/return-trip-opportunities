import { useEffect, useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { DEFAULT_HOME_SCOREBOARD, HOME_SCOREBOARD_KEY, parseHomeScoreboard, type HomeScoreboard } from '@/lib/home-scoreboard';
import { PUBLIC_SETTINGS_QUERY } from '@/lib/use-public-settings';
import { useMe } from '@/lib/session';

/** Admin: home scoreboard ON/OFF, its title and its one line (empty line = live leader). */
export function AdminHomeScoreboard() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const [form, setForm] = useState<HomeScoreboard>(DEFAULT_HOME_SCOREBOARD);
  const [busy, setBusy] = useState(false);
  const saved = useQuery({
    queryKey: ['admin-home-scoreboard'],
    enabled: !!me?.isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', HOME_SCOREBOARD_KEY).maybeSingle();
      if (error) throw error;
      return parseHomeScoreboard(data?.value);
    },
  });
  useEffect(() => { if (saved.data) setForm(saved.data); }, [saved.data]);

  const save = async (next: HomeScoreboard) => {
    if (busy) return;
    setBusy(true);
    const value = parseHomeScoreboard(next);
    const { error } = await supabase.from('app_settings').upsert({ key: HOME_SCOREBOARD_KEY, value: JSON.stringify(value), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు · Not saved'); return; }
    setForm(value);
    toast.success(value.enabled ? 'స్కోర్‌బోర్డ్ ON · సేవ్ అయింది' : 'స్కోర్‌బోర్డ్ OFF — హోమ్‌లో "కాంపిటీషన్" బార్ మాత్రమే');
    await Promise.all([qc.invalidateQueries({ queryKey: ['admin-home-scoreboard'] }), qc.invalidateQueries({ queryKey: PUBLIC_SETTINGS_QUERY })]);
  };

  return <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-xl border-2 border-gold p-4">
    <h3 id={`${id}-title`} className="text-lg font-bold">హోమ్ స్కోర్‌బోర్డ్ · Home Scoreboard</h3>
    <div className="flex items-center justify-between gap-3">
      <Label htmlFor={`${id}-on`} className="flex flex-col gap-1 text-base">
        <span className="font-bold">{form.enabled ? 'ON — చిన్న స్కోర్‌బోర్డ్ కనిపిస్తుంది' : 'OFF — "కాంపిటీషన్" బార్ + చిన్న బటన్ మాత్రమే'}</span>
        <span className="text-sm font-normal">పూర్తి వివరాలు, కేటగిరీలు, ఓటింగ్ రెండో పేజీలో (/competition) ఉంటాయి.</span>
      </Label>
      <Switch id={`${id}-on`} checked={form.enabled} disabled={busy || saved.isPending} onCheckedChange={enabled => void save({ ...form, enabled })} />
    </div>
    <form className="flex flex-col gap-3" onSubmit={event => { event.preventDefault(); void save(form); }}>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-heading`}>టైటిల్ · Title</Label>
        <Input id={`${id}-heading`} maxLength={60} value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-line`}>ఒక్క లైన్ · One line (ఖాళీగా ఉంచితే లైవ్ లీడర్ చూపిస్తాం)</Label>
        <Input id={`${id}-line`} maxLength={140} value={form.text} placeholder="ఉదా: ఫైనల్ గడువు మార్చ్ 31 — ఇప్పుడే ఓటు వేయండి!" onChange={event => setForm({ ...form, text: event.target.value })} />
      </div>
      <p className="rounded-lg border border-gold px-3 py-2 text-sm"><span className="font-bold text-gold">{form.title || DEFAULT_HOME_SCOREBOARD.title}</span> — {form.text || 'ముందంజలో: (లైవ్ లీడర్)'}</p>
      <Button type="submit" disabled={busy} className="self-start">సేవ్ చేయండి · Save</Button>
    </form>
  </section>;
}

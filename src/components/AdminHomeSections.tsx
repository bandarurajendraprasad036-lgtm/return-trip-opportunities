import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { HOME_SECTION_LABELS, HOME_SETTINGS_KEY, parseHomeSettings, useHomeSettings, type HomeSections } from '@/lib/home-settings';

/** Admin dashboard, very bottom: one switch per home block; each change is saved at once. */
export function AdminHomeSections() {
  const { data, isPending, isError } = useHomeSettings();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState<keyof HomeSections | null>(null);

  const toggle = async (key: keyof HomeSections, on: boolean) => {
    if (saving) return;
    setSaving(key);
    // Re-read the saved row so a change made elsewhere (e.g. the settings page) is never overwritten.
    const { data: row, error: readError } = await supabase.from('app_settings').select('value').eq('key', HOME_SETTINGS_KEY).maybeSingle();
    const current = readError ? null : parseHomeSettings(row?.value);
    const { error } = current
      ? await supabase.from('app_settings').upsert({ key: HOME_SETTINGS_KEY, value: JSON.stringify({ ...current, sections: { ...current.sections, [key]: on } }), updated_at: new Date().toISOString() })
      : { error: readError };
    setSaving(null);
    if (error) { toast.error('సేవ్ కాలేదు, మళ్ళీ ప్రయత్నించండి'); return; }
    await queryClient.invalidateQueries({ queryKey: ['home-settings'] });
    toast.success(on ? 'హోమ్‌లో చూపిస్తున్నాం · ON' : 'హోమ్ నుండి దాచాం · OFF');
  };

  return <section aria-labelledby="home-sections-title" className="flex flex-col gap-3 rounded-xl border-2 border-gold p-4">
    <div className="flex flex-col gap-1">
      <h2 id="home-sections-title" className="text-xl font-bold text-gold">Home Sections Master ON/OFF</h2>
      <p className="text-sm leading-relaxed text-muted-foreground">హోమ్ స్క్రీన్‌లో ఏ బాక్స్ కనిపించాలో ఇక్కడే ఆన్ / ఆఫ్ చేయండి. గంట, వాయిస్ సెర్చ్, క్విక్ బటన్లు ఎప్పుడూ ఉంటాయి.</p>
    </div>
    {isPending && <p role="status">వస్తున్నాయి…</p>}
    {isError && <p role="alert">సెట్టింగ్స్ రాలేదు</p>}
    {data && <ul className="flex flex-col">
      {HOME_SECTION_LABELS.map(({ key, label }) => <li key={key} className="flex min-h-14 items-center justify-between gap-3 border-b py-2 last:border-0">
        <label htmlFor={`home-section-${key}`} className="text-pretty text-base leading-snug">{label}</label>
        <Switch id={`home-section-${key}`} checked={data.sections[key]} disabled={saving !== null}
          onCheckedChange={on => void toggle(key, on)} aria-label={`${label}: ${data.sections[key] ? 'ON' : 'OFF'}`} />
      </li>)}
    </ul>}
  </section>;
}

import { useEffect, useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { HELP_VIDEO_KEY, parseHelpVideo } from '@/lib/help-video';
import { VEHICLE_OWNERS_VIDEO_KEY } from '@/lib/vehicle-owners-video';
import { PUBLIC_SETTINGS_QUERY } from '@/lib/use-public-settings';
import { useMe } from '@/lib/session';

/** Admin: one YouTube link kept in app_settings (only youtube.com / youtu.be over https). */
function AdminYouTubeSetting({ settingKey, title, description }: { settingKey: string; title: string; description: string }) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const current = useQuery({
    queryKey: ['admin-youtube-setting', settingKey],
    enabled: !!me?.isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', settingKey).maybeSingle();
      if (error) throw error;
      return parseHelpVideo(data?.value);
    },
  });
  useEffect(() => { if (current.data !== undefined) setLink(current.data); }, [current.data]);

  const save = async (value: string) => {
    const clean = value.trim();
    if (clean && !parseHelpVideo(clean)) { toast.error('youtube.com లేదా youtu.be లింక్ మాత్రమే ఇవ్వండి'); return; }
    setBusy(true);
    const { error } = await supabase.from('app_settings').upsert({ key: settingKey, value: clean ? parseHelpVideo(clean) : '' }, { onConflict: 'key' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return; }
    await Promise.all([qc.invalidateQueries({ queryKey: ['admin-youtube-setting', settingKey] }), qc.invalidateQueries({ queryKey: PUBLIC_SETTINGS_QUERY })]);
    toast.success(clean ? 'లింక్ సేవ్ అయింది' : 'లింక్ తీసేశాం');
  };

  if (!me?.isAdmin) return null;
  return <section className="flex flex-col gap-3 border-y py-4" aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`} className="text-xl font-bold">{title}</h2>
    <p className="text-sm leading-relaxed">{description}</p>
    <form className="flex flex-col gap-2" onSubmit={event => { event.preventDefault(); void save(link); }}>
      <Label htmlFor={`${id}-link`}>YouTube లింక్</Label>
      <Input id={`${id}-link`} type="url" inputMode="url" value={link} onChange={event => setLink(event.target.value)} placeholder="https://youtu.be/..." className="h-11" />
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>సేవ్ చేయండి</Button>
        {current.data && <Button type="button" variant="outline" disabled={busy} onClick={() => { setLink(''); void save(''); }}>తీసేయండి</Button>}
      </div>
    </form>
  </section>;
}

/** The YouTube link opened by the home box "మీకు ఏది కావాలి అన్న ఇది టచ్ చేయండి", and the vehicle owners' video. */
export function AdminHelpVideo() {
  return <>
    <AdminYouTubeSetting settingKey={HELP_VIDEO_KEY} title="హోమ్ సహాయ వీడియో (YouTube)"
      description='హోమ్ పేజీలో "మీకు ఏది కావాలి అన్న ఇది టచ్ చేయండి" బాక్స్ టచ్ చేస్తే ఈ వీడియో తెరుచుకుంటుంది.' />
    <AdminYouTubeSetting settingKey={VEHICLE_OWNERS_VIDEO_KEY} title="వెహికల్ ఓనర్స్ సెక్షన్ వీడియో (YouTube)"
      description="వాహనాల పేజీల (లోకల్ గూడ్స్, రిటర్న్ వాహనాలు, కార్లు) పైన వెహికల్ ఓనర్స్ కోసం ఈ వీడియో బటన్ కనిపిస్తుంది. ఖాళీగా ఉంటే బటన్ కనిపించదు." />
  </>;
}

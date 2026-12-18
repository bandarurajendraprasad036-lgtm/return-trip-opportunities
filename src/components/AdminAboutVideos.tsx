import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { MAX_VIDEOS, parseManagedVideos, youtubeEmbed, YOUTUBE_VIDEOS_KEY, type ManagedVideo } from '@/lib/about-videos';
import { PUBLIC_SETTINGS_QUERY } from '@/lib/use-public-settings';
import { useMe } from '@/lib/session';

const EMPTY = { url: '', titleTe: '', titleEn: '' };

/** Admin: add, edit, delete and show/hide the Gayatri One YouTube videos shown under "మా గురించి". */
export function AdminAboutVideos() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const queryKey = ['admin-youtube-videos'];
  const videos = useQuery({
    queryKey,
    enabled: !!me?.isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', YOUTUBE_VIDEOS_KEY).maybeSingle();
      if (error) throw error;
      return parseManagedVideos(data?.value);
    },
  });
  const list = videos.data ?? [];

  const save = async (next: ManagedVideo[], done: string) => {
    setBusy(true);
    try {
      const { error } = await supabase.from('app_settings').upsert({ key: YOUTUBE_VIDEOS_KEY, value: JSON.stringify(next) }, { onConflict: 'key' });
      if (error) throw error;
      qc.setQueryData(queryKey, next);
      await qc.invalidateQueries({ queryKey: PUBLIC_SETTINGS_QUERY });
      toast.success(done);
      return true;
    } catch { toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return false; }
    finally { setBusy(false); }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const embed = youtubeEmbed(form.url.trim());
    if (!embed) { toast.error('సరైన YouTube లింక్ ఇవ్వండి'); return; }
    if (!form.titleTe.trim() && !form.titleEn.trim()) { toast.error('తెలుగు లేదా English టైటిల్ ఇవ్వండి'); return; }
    if (list.some(video => video.id !== editing && youtubeEmbed(video.url) === embed)) { toast.error('ఈ వీడియో ఇప్పటికే ఉంది'); return; }
    const entry = { url: form.url.trim(), titleTe: form.titleTe.trim().slice(0, 120), titleEn: form.titleEn.trim().slice(0, 120) };
    const next = editing
      ? list.map(video => video.id === editing ? { ...video, ...entry } : video)
      : [...list, { id: crypto.randomUUID().slice(0, 12), visible: true, ...entry }];
    if (next.length > MAX_VIDEOS) { toast.error(`గరిష్టంగా ${MAX_VIDEOS} వీడియోలు`); return; }
    if (await save(next, editing ? 'వీడియో మార్చాం' : 'వీడియో జోడించాం')) { setForm(EMPTY); setEditing(null); }
  };

  const edit = (video: ManagedVideo) => { setEditing(video.id); setForm({ url: video.url, titleTe: video.titleTe, titleEn: video.titleEn }); };
  const remove = (video: ManagedVideo) => {
    if (!window.confirm(`"${video.titleTe || video.titleEn}" తొలగించాలా?`)) return;
    void save(list.filter(row => row.id !== video.id), 'వీడియో తొలగించాం');
    if (editing === video.id) { setEditing(null); setForm(EMPTY); }
  };

  return <section className="flex flex-col gap-3 border-y py-4" aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`} className="text-xl font-bold">గాయత్రి వన్ వీడియోలు (YouTube Videos Manager)</h2>
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-lg border p-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-url`}>ఇక్కడ YouTube లింక్ పేస్ట్ చేయండి · Paste YouTube link</Label>
        <Input id={`${id}-url`} type="url" inputMode="url" required value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} placeholder="https://youtu.be/..." className="h-11" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-te`}>తెలుగు టైటిల్</Label>
        <Input id={`${id}-te`} maxLength={120} value={form.titleTe} onChange={e => setForm({ ...form, titleTe: e.target.value })} className="h-11" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-en`}>English title</Label>
        <Input id={`${id}-en`} maxLength={120} value={form.titleEn} onChange={e => setForm({ ...form, titleEn: e.target.value })} className="h-11" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy} className="min-h-11 flex-1"><Plus aria-hidden="true" />{editing ? 'మార్పు సేవ్ చేయండి' : 'వీడియో జోడించండి'}</Button>
        {editing && <Button type="button" variant="outline" className="min-h-11" onClick={() => { setEditing(null); setForm(EMPTY); }}>రద్దు</Button>}
      </div>
    </form>
    {videos.isPending && <p role="status">చూస్తున్నాం…</p>}
    {videos.isError && <p role="alert">వీడియోలు రాలేదు. <Button variant="link" className="px-1" onClick={() => void videos.refetch()}>మళ్లీ</Button></p>}
    {videos.data && !list.length && <p className="text-muted-foreground">ఇంకా వీడియోలు లేవు</p>}
    <ul className="flex flex-col gap-2">
      {list.map(video => <li key={video.id} className="flex flex-col gap-2 rounded-lg border p-3">
        <div translate="no" className="min-w-0">
          <p className="break-words font-bold">{video.titleTe || video.titleEn}</p>
          {video.titleTe && video.titleEn && <p className="break-words text-sm text-muted-foreground">{video.titleEn}</p>}
          <p className="break-all text-xs text-muted-foreground">{video.url}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Label className="flex min-h-11 items-center gap-2">
            <Switch checked={video.visible} disabled={busy} onCheckedChange={visible => void save(list.map(row => row.id === video.id ? { ...row, visible } : row), visible ? 'చూపిస్తున్నాం' : 'దాచాం')} />
            {video.visible ? 'చూపించు · Show' : 'దాచు · Hidden'}
          </Label>
          <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => edit(video)}><Pencil aria-hidden="true" />మార్చు</Button>
          <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => remove(video)}><Trash2 aria-hidden="true" />తొలగించు</Button>
        </div>
      </li>)}
    </ul>
  </section>;
}

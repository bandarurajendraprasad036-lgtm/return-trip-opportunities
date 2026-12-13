import { useState } from 'react';
import { Eye, EyeOff, Megaphone, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { AutoGrowTextarea } from '@/components/AutoGrowTextarea';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { newId, useJsonSetting, useSaveJsonSetting } from '@/lib/app-setting';
import { announcementsSchema, DEFAULT_ANNOUNCEMENTS, HOME_ANNOUNCEMENTS_KEY, type Announcement } from '@/lib/home-announcements';

/** Admin: add, edit, delete and show/hide the home and competition announcement cards. */
export function AdminHomeAnnouncements() {
  const { data: items = DEFAULT_ANNOUNCEMENTS, isPending } = useJsonSetting(HOME_ANNOUNCEMENTS_KEY, announcementsSchema, DEFAULT_ANNOUNCEMENTS);
  const save = useSaveJsonSetting(HOME_ANNOUNCEMENTS_KEY, announcementsSchema);
  const [draft, setDraft] = useState<Announcement | null>(null);
  const [busy, setBusy] = useState(false);

  const persist = async (next: Announcement[], message: string) => {
    setBusy(true);
    try { await save(next); toast.success(message); setDraft(null); }
    catch { toast.error('సేవ్ కాలేదు · Not saved'); }
    finally { setBusy(false); }
  };
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    if (!draft.title.trim() && !draft.body.trim()) { toast.error('శీర్షిక లేదా వివరాలు రాయండి'); return; }
    const exists = items.some(item => item.id === draft.id);
    void persist(exists ? items.map(item => (item.id === draft.id ? draft : item)) : [...items, draft], 'ప్రకటన సేవ్ అయింది');
  };
  const remove = (item: Announcement) => {
    if (!window.confirm(`"${item.title || item.body.slice(0, 40)}" ప్రకటన తీసేయాలా?`)) return;
    void persist(items.filter(other => other.id !== item.id), 'ప్రకటన తీసేశాం');
  };
  const toggle = (item: Announcement) => void persist(items.map(other => (other.id === item.id ? { ...other, visible: !other.visible } : other)), item.visible ? 'దాచాం · Hidden' : 'చూపిస్తున్నాం · Shown');

  const editor = draft && <form onSubmit={submit} className="flex flex-col gap-2 rounded-lg border border-primary/50 p-3">
    <Label htmlFor="announcement-title">శీర్షిక · Title</Label>
    <Input id="announcement-title" value={draft.title} maxLength={120} onChange={event => setDraft({ ...draft, title: event.target.value })} />
    <Label htmlFor="announcement-body">వివరాలు · Details</Label>
    <AutoGrowTextarea id="announcement-body" value={draft.body} maxLength={2000} onChange={event => setDraft({ ...draft, body: event.target.value })} />
    <div className="flex gap-2">
      <Button type="submit" size="sm" disabled={busy}>సేవ్ చేయండి · Save</Button>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setDraft(null)}>రద్దు</Button>
    </div>
  </form>;

  return <section aria-labelledby="admin-announcements-title" className="flex flex-col gap-3 rounded-xl border bg-card p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="admin-announcements-title" className="flex items-center gap-2 text-lg font-bold text-gold">
        <Megaphone className="size-4" aria-hidden="true" />హోమ్ పేజీ & కాంపిటీషన్ ప్రకటనలు (Home & Competition Announcements)
      </h2>
      <Button type="button" size="sm" disabled={busy} onClick={() => setDraft({ id: newId(), title: '', body: '', visible: true })}><Plus aria-hidden="true" />Add</Button>
    </div>
    {draft && !items.some(item => item.id === draft.id) && editor}
    {isPending ? <p role="status">వస్తున్నాయి…</p> : items.length === 0 ? <p className="text-sm">ప్రకటనలు ఏవీ లేవు.</p> :
      <ul className="flex flex-col gap-2">
        {items.map(item => <li key={item.id} className="flex flex-col gap-2 rounded-lg border p-3">
          {draft?.id === item.id ? editor : <>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-bold">{item.title || '(శీర్షిక లేదు)'}</p>
                <p className="whitespace-pre-line text-sm leading-relaxed">{item.body}</p>
              </div>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${item.visible ? 'border border-live text-live' : 'bg-muted text-muted-foreground'}`}>{item.visible ? 'Show' : 'Hidden'}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setDraft(item)}><Pencil aria-hidden="true" />Edit</Button>
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => toggle(item)}>{item.visible ? <><EyeOff aria-hidden="true" />Hide</> : <><Eye aria-hidden="true" />Show</>}</Button>
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => remove(item)}><Trash2 aria-hidden="true" />Delete</Button>
            </div>
          </>}
        </li>)}
      </ul>}
  </section>;
}

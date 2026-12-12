import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { DASHBOARD_NOTICES_KEY, joinDashboardNotices, parseDashboardNotices } from '@/lib/dashboard-notices';

/** Admin-only editor for the notices users read on their dashboard. */
export function AdminDashboardNotices() {
  const qc = useQueryClient();
  const { data: blocks = [], isPending } = useQuery({
    queryKey: ['admin-dashboard-notices'],
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', DASHBOARD_NOTICES_KEY).maybeSingle();
      if (error) throw error;
      return parseDashboardNotices(data?.value);
    },
  });
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  const persist = async (next: string[], message: string) => {
    setBusy(true);
    const { error } = await supabase.from('app_settings').upsert({ key: DASHBOARD_NOTICES_KEY, value: joinDashboardNotices(next) }, { onConflict: 'key' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు'); return; }
    toast.success(message);
    setEditing(null); setDraft('');
    await Promise.all([qc.invalidateQueries({ queryKey: ['admin-dashboard-notices'] }), qc.invalidateQueries({ queryKey: ['dashboard'] })]);
  };
  const save = () => {
    const text = draft.trim();
    if (!text) { toast.error('ఖాళీగా ఉంచలేరు'); return; }
    void persist(editing === 'new' ? [...blocks, text] : blocks.map((block, i) => (i === editing ? text : block)), 'నోటీసు సేవ్ అయింది');
  };
  const editor = <div className="flex flex-col gap-2">
    <label htmlFor="dashboard-notice-draft" className="sr-only">నోటీసు రాత</label>
    <Textarea id="dashboard-notice-draft" value={draft} rows={4} maxLength={1500} onChange={event => setDraft(event.target.value)} />
    <div className="flex gap-2">
      <Button type="button" size="sm" disabled={busy} onClick={save}>సేవ్ చేయండి</Button>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => { setEditing(null); setDraft(''); }}>రద్దు</Button>
    </div>
  </div>;

  return <section aria-labelledby="admin-dashboard-notices" className="flex flex-col gap-3 rounded-xl border bg-card p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="admin-dashboard-notices" className="text-lg font-bold">యూజర్ డ్యాష్‌బోర్డ్ నోటీసులు ({blocks.length})</h2>
      <Button type="button" size="sm" disabled={busy} onClick={() => { setEditing('new'); setDraft(''); }}><Plus aria-hidden="true" />Add New</Button>
    </div>
    <p className="text-sm text-muted-foreground">ఇవి యూజర్ల &quot;నా పేజీ&quot; లో చదవడానికి మాత్రమే కనిపిస్తాయి. మార్పులు ఇక్కడ మాత్రమే.</p>
    {editing === 'new' && editor}
    {isPending ? <p role="status">వస్తున్నాయి…</p> : <ul className="flex flex-col gap-2">
      {blocks.map((block, index) => <li key={index} className="rounded-lg border bg-background p-3">
        {editing === index ? editor : <div className="flex items-start justify-between gap-2">
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{block}</p>
          <div className="flex shrink-0 gap-1">
            <Button type="button" size="icon" variant="ghost" aria-label="Edit" disabled={busy} onClick={() => { setEditing(index); setDraft(block); }}><Pencil /></Button>
            <Button type="button" size="icon" variant="ghost" aria-label="Delete" disabled={busy}
              onClick={() => { if (window.confirm('ఈ నోటీసు తొలగించాలా?')) void persist(blocks.filter((_, i) => i !== index), 'నోటీసు తొలగించాం'); }}><Trash2 /></Button>
          </div>
        </div>}
      </li>)}
    </ul>}
  </section>;
}

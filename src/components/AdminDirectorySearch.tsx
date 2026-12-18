import { useId, useState } from 'react';
import { BookUser, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { IndiaPlaceInput } from '@/components/IndiaPlaceInput';
import { supabase } from '@/integrations/supabase/client';

export type DirectoryNumber = { name: string; phone: string; category: string | null; source: 'directory' | 'member' };

/**
 * Admin "Telephone Directory Search": village/area + optional category loads only that area's saved numbers,
 * which go into the send list below (Select All or one by one) for the WaSender auto-send.
 */
export function AdminDirectorySearch({ onFound }: { onFound: (rows: DirectoryNumber[]) => void }) {
  const id = useId();
  const [town, setTown] = useState('');
  const [category, setCategory] = useState('');
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<string | null>(null);

  const search = async () => {
    const place = town.trim();
    if (place.length < 2) { toast.error('ఊరు / ప్రాంతం పేరు ఇవ్వండి'); document.getElementById(`${id}-town`)?.focus(); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc('admin_directory_numbers', { _town: place, _category: category.trim() || null });
    setBusy(false);
    if (error) { toast.error('డైరెక్టరీ నంబర్లు రాలేదు. మళ్ళీ ప్రయత్నించండి.'); return; }
    const rows = (data ?? []) as DirectoryNumber[];
    const label = `${place}${category.trim() ? ` · ${category.trim()}` : ''}`;
    setLast(`${label}: ${rows.length} నంబర్లు`);
    if (!rows.length) { toast.info(`${label} లో సేవ్ అయిన నంబర్లు లేవు`); return; }
    onFound(rows);
    toast.success(`${rows.length} నంబర్లు కింది లిస్ట్‌లో వచ్చాయి — ఎంచుకుని పంపండి`);
  };

  return <form role="search" aria-labelledby={`${id}-title`} className="flex flex-col gap-1.5 rounded-md border p-2"
    onSubmit={event => { event.preventDefault(); void search(); }}>
    <h3 id={`${id}-title`} className="flex items-center gap-2 font-bold"><BookUser aria-hidden="true" className="size-5" />టెలిఫోన్ డైరెక్టరీ సెర్చ్ · Telephone Directory Search</h3>
    <Label htmlFor={`${id}-town`}>ఊరు / ప్రాంతం · Village / Area</Label>
    <IndiaPlaceInput id={`${id}-town`} value={town} maxLength={80} placeholder="ఉదా: Mancherial" onChange={setTown} onSelect={() => {}} />
    <Label htmlFor={`${id}-cat`}>విభాగం · Category (ఐచ్ఛికం)</Label>
    <Input id={`${id}-cat`} value={category} maxLength={40} placeholder="ఉదా: Plumber, ఎలక్ట్రిషన్, Auto — ఖాళీ అయితే అన్నీ" onChange={event => setCategory(event.target.value)} className="h-11" />
    <Button type="submit" disabled={busy} className="h-11 gap-2"><Search aria-hidden="true" />{busy ? 'వెతుకుతున్నాం…' : 'ఈ ఏరియా నంబర్లు లోడ్ చేయండి'}</Button>
    {last && <p role="status" className="text-xs text-muted-foreground">{last}</p>}
  </form>;
}

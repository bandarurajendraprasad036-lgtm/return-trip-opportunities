import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { EyeOff, MapPin, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ADMIN_LISTS_KEY, parsePlaceItem, placeItem, type AdminListEdit, type AdminLists } from '@/lib/admin-lists-schema';
import { ADMIN_LISTS_QUERY, useAdminLists } from '@/lib/admin-lists';

/** Add, rename, move and delete towns; hide wrong names from the bundled India town list. */
export function AdminPlacesEditor() {
  const qc = useQueryClient();
  const { data: lists = {} } = useAdminLists();
  const edit: AdminListEdit = lists.places ?? { added: [], removed: [] };
  const places = edit.added.map(parsePlaceItem).filter(place => place !== null);
  const [name, setName] = useState('');
  const [coords, setCoords] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [hide, setHide] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (next: AdminListEdit) => {
    setBusy(true);
    const all: AdminLists = { ...lists, places: next };
    const { error } = await supabase.from('app_settings').upsert({ key: ADMIN_LISTS_KEY, value: JSON.stringify(all), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు'); return false; }
    qc.setQueryData(ADMIN_LISTS_QUERY, all);
    toast.success('సేవ్ అయింది');
    return true;
  };

  const addOrUpdate = async () => {
    const town = name.replace(/\s+/g, ' ').trim().slice(0, 80);
    if (town.length < 2) return;
    let point: { latitude: number; longitude: number } | null = null;
    const typed = coords.trim();
    if (typed) {
      point = parsePlaceItem(`${town} @ ${typed.replace(/\s+/g, '')}`);
      if (!point) { toast.error('అక్షాంశం,రేఖాంశం ఇలా రాయండి: 18.87,79.44'); return; }
    } else {
      setBusy(true);
      const { lookupPlace } = await import('@/lib/route.functions');
      point = await lookupPlace({ data: { name: town } }).catch(() => null);
      setBusy(false);
      if (!point) { toast.error('ఈ ఊరి లొకేషన్ దొరకలేదు; అక్షాంశం,రేఖాంశం కూడా రాయండి'); return; }
    }
    const item = placeItem({ name: town, latitude: point.latitude, longitude: point.longitude });
    const others = edit.added.filter(value => parsePlaceItem(value)?.name !== (editing ?? town));
    const ok = await save({ added: [...others, item], removed: edit.removed.filter(value => value !== town) });
    if (ok) { setName(''); setCoords(''); setEditing(null); }
  };

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-3" aria-labelledby="admin-places-title">
      <h2 id="admin-places-title" className="flex items-center gap-2 font-bold"><MapPin className="size-4" aria-hidden="true" />ఊర్ల పేర్లు</h2>
      <form className="flex flex-col gap-2" onSubmit={event => { event.preventDefault(); void addOrUpdate(); }}>
        <Label htmlFor="admin-place-name">{editing ? `"${editing}" మార్చండి` : 'కొత్త ఊరు'}</Label>
        <Input id="admin-place-name" value={name} maxLength={80} disabled={busy} placeholder="ఉదా: శ్రీరాంపూర్" onChange={event => setName(event.target.value)} />
        <Label htmlFor="admin-place-coords" className="text-sm">అక్షాంశం,రేఖాంశం (ఖాళీగా ఉంచితే ఆటోమేటిక్‌గా వెతుకుతుంది)</Label>
        <Input id="admin-place-coords" value={coords} disabled={busy} inputMode="decimal" placeholder="18.87,79.44" onChange={event => setCoords(event.target.value)} />
        <div className="flex gap-2">
          <Button type="submit" disabled={busy || name.trim().length < 2}>{editing ? 'మార్చు' : 'జోడించు'}</Button>
          {editing && <Button type="button" variant="ghost" onClick={() => { setEditing(null); setName(''); setCoords(''); }}>రద్దు</Button>}
        </div>
      </form>

      {places.length > 0 && (
        <ul className="flex max-h-64 flex-col overflow-y-auto rounded-md border" aria-label="అడ్మిన్ జోడించిన ఊర్లు">
          {places.map(place => (
            <li key={place.name} className="flex items-center gap-2 border-b px-2 py-1 last:border-b-0">
              <span className="min-w-0 flex-1 text-sm" translate="no">{place.name} <small className="text-muted-foreground">{place.latitude.toFixed(3)}, {place.longitude.toFixed(3)}</small></span>
              <Button type="button" size="icon" variant="ghost" disabled={busy} aria-label={`${place.name} మార్చండి`} onClick={() => { setEditing(place.name); setName(place.name); setCoords(`${place.latitude},${place.longitude}`); }}><Pencil aria-hidden="true" /></Button>
              <Button type="button" size="icon" variant="ghost" disabled={busy} aria-label={`${place.name} తీసేయండి`} onClick={() => void save({ ...edit, added: edit.added.filter(value => parsePlaceItem(value)?.name !== place.name) })}><Trash2 aria-hidden="true" /></Button>
            </li>
          ))}
        </ul>
      )}

      <form className="flex flex-col gap-2 border-t pt-3" onSubmit={event => { event.preventDefault(); const town = hide.trim(); if (town) void save({ ...edit, removed: [...new Set([...edit.removed, town])] }).then(ok => ok && setHide('')); }}>
        <Label htmlFor="admin-place-hide">తప్పు ఊరి పేరు దాచండి (ఊర్ల జాబితా నుండి)</Label>
        <div className="flex gap-2">
          <Input id="admin-place-hide" value={hide} maxLength={80} disabled={busy} onChange={event => setHide(event.target.value)} />
          <Button type="submit" variant="outline" disabled={busy || !hide.trim()}><EyeOff aria-hidden="true" />దాచు</Button>
        </div>
        {edit.removed.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="దాచిన ఊర్లు">
            {edit.removed.map(town => (
              <li key={town}><Button type="button" size="sm" variant="secondary" disabled={busy} aria-label={`${town} మళ్లీ చూపించు`} onClick={() => void save({ ...edit, removed: edit.removed.filter(value => value !== town) })}>{town} ✕</Button></li>
            ))}
          </ul>
        )}
      </form>
    </section>
  );
}

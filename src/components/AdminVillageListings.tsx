import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileUp, Pencil, Plus, Trash2, X } from 'lucide-react';
import { AdminProfessions } from '@/components/AdminProfessions';
import { AdminContactCategories } from '@/components/AdminContactCategories';
import { shownContactCategory, useVisibleContactCategories } from '@/lib/contact-categories';
import { FALLBACK_PROFESSIONS, shownProfession, useProfessions } from '@/lib/professions';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { IndiaPlaceInput } from '@/components/IndiaPlaceInput';
import { supabase } from '@/integrations/supabase/client';
import { DIRECTORY_QUERY_KEYS, INVITE_PROFESSIONS, adminSaveErrorMessage, contactsFromFile, contactsFromPaste, inviteErrorMessage } from '@/lib/invites';
import { useBulkContactsEnabled } from '@/lib/use-public-settings';
import { CONTACT_CATEGORIES, saveDirectoryContacts, type ContactCategory } from '@/lib/whatsapp-settings';
import { sendWelcomeGuideWhatsApp } from '@/lib/whatsapp-notify';
import { typedMobile } from '@/lib/horoscope-offer';

type Row = { name: string; phone: string; profession: string };
type Listing = { id: string; town: string; district: string | null; kind: string; category: string; name: string; phone: string; claimed_by: string | null };
const MAX_ROWS = 5000;
/** Editable rows drawn at once; every row in the list is still saved. Thousands of inputs would freeze a phone. */
const SHOWN_ROWS = 100;
const blank = (): Row => ({ name: '', phone: '', profession: '' });
/** "ప్లంబర్ · Plumber" → "Plumber". */
const professionName = (value: string) => value.split(' · ')[1]?.trim() || value.trim();

/**
 * Admin bulk add into the village directory: village (+ district) from the place list, category and profession,
 * then numbers typed, pasted or read from a .vcf / .csv file. One Save puts them in that village's directory,
 * which users see as soon as they search the village. Numbers already listed there are skipped.
 */
export function AdminVillageListings() {
  const qc = useQueryClient();
  const id = useId();
  const fileImportOn = useBulkContactsEnabled();
  const [town, setTown] = useState('');
  const [district, setDistrict] = useState('');
  const contactCategories = useVisibleContactCategories();
  const [category, setCategory] = useState<ContactCategory>('service_providers');
  const shownCategory = shownContactCategory(category, contactCategories);
  const [editingCategories, setEditingCategories] = useState(false);
  const professions = useProfessions().data ?? FALLBACK_PROFESSIONS;
  const [profession, setProfession] = useState<string>(INVITE_PROFESSIONS[3]);
  const shown = shownProfession(profession, professions);
  const [otherProfession, setOtherProfession] = useState('');
  const [editingProfessions, setEditingProfessions] = useState(false);
  const [rows, setRows] = useState<Row[]>(() => Array.from({ length: 3 }, blank));
  const [pasted, setPasted] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data: listings = [] } = useQuery({
    queryKey: ['admin-village-listings'],
    queryFn: async () => {
      const { data, error } = await supabase.from('village_listings').select('id,town,district,kind,category,name,phone,claimed_by').eq('active', true).order('created_at', { ascending: false }).limit(200);
      if (error) throw error;
      return data as Listing[];
    },
  });
  const defaultProfession = professionName(shown === 'other' ? otherProfession : shown);
  const filled = rows.filter(r => r.name.trim() || r.phone.trim());

  /** Adds names + numbers to the list (empty rows first); a number already in the list is not added twice. */
  const fillRows = (found: { phone: string; name: string }[]) => {
    setRows(current => {
      const known = new Set(current.map(r => r.phone).filter(Boolean));
      const fresh = found.filter(r => !known.has(r.phone) && known.add(r.phone)).map(r => ({ name: r.name, phone: r.phone, profession: '' }));
      const kept = current.filter(r => r.name.trim() || r.phone.trim());
      const next = [...kept, ...fresh].slice(0, MAX_ROWS);
      if (kept.length + fresh.length > MAX_ROWS) toast.error(`ఒకేసారి గరిష్టంగా ${MAX_ROWS} నంబర్లు`);
      return next.length ? next : [blank()];
    });
  };

  const addPasted = () => {
    const found = contactsFromPaste(pasted);
    if (!found.length) { toast.error('పేస్ట్ చేసిన దాంట్లో సరైన 10 అంకెల మొబైల్ నంబర్లు లేవు'); return; }
    fillRows(found);
    setPasted('');
    toast.success(`${found.length} నంబర్లు లిస్ట్‌లో వచ్చాయి — Save నొక్కండి`);
  };

  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5_000_000) { toast.error('ఫైల్ చాలా పెద్దది (5 MB లోపు ఉండాలి)'); return; }
    const found = contactsFromFile(file.name, await file.text());
    if (!found.length) { toast.error('ఈ ఫైల్‌లో సరైన 10 అంకెల మొబైల్ నంబర్లు లేవు'); return; }
    fillRows(found);
    toast.success(`ఫైల్ నుండి ${found.length} పేర్లు & నంబర్లు లిస్ట్‌లో వచ్చాయి — Save నొక్కండి`);
  };

  const save = async () => {
    const village = town.trim();
    if (village.length < 2) { toast.error(inviteErrorMessage('VILLAGE_REQUIRED')); document.getElementById(`${id}-town`)?.focus(); return; }
    if (!filled.length) { toast.error('కనీసం ఒక మొబైల్ నంబర్ ఇవ్వండి'); return; }
    const bad = filled.find(r => !/^[6-9]\d{9}$/.test(r.phone));
    if (bad) { toast.error(`సరైన 10 అంకెల నంబర్ కాదు: ${bad.phone || bad.name}`); return; }
    const missing = filled.find(r => (r.profession.trim() || defaultProfession).length < 2);
    if (missing) { toast.error(inviteErrorMessage('PROFESSION_REQUIRED')); return; }
    if (!consent) { toast.error('వారి అనుమతి తీసుకున్నట్లు టిక్ చేయండి'); return; }
    setBusy(true);
    // One save per profession (rows may override the default profession).
    const groups = new Map<string, { phone: string; name: string }[]>();
    for (const r of filled) {
      const key = r.profession.trim() || defaultProfession;
      groups.set(key, [...(groups.get(key) ?? []), { phone: r.phone, name: r.name.trim() }]);
    }
    const place = { town: village, district: district.trim() || 'Mancherial' };
    let saved = 0, duplicates = 0;
    for (const [name, group] of groups) {
      const result = await saveDirectoryContacts(group, place, category, name);
      if ('error' in result) { setBusy(false); toast.error(`సేవ్ కాలేదు: ${adminSaveErrorMessage(result.error)}`); return; }
      saved += result.saved; duplicates += result.duplicates;
    }
    setBusy(false);
    const where = `${place.town} (${place.district})`;
    (saved ? toast.success : toast.info)(`✅ ${saved} కొత్త నంబర్లు సేవ్ అయ్యాయి (${duplicates} పాత నంబర్లు స్కిప్ చేయబడ్డాయి) · ${where}`, { duration: 8000 });
    if (saved) {
      sendWelcomeGuideWhatsApp(filled.map(r => r.phone));
      toast.info('కొత్త నంబర్లకు వాట్సాప్‌లో A-to-Z గైడ్ వెళ్తోంది');
    }
    setRows(Array.from({ length: 3 }, blank)); setConsent(false);
    await Promise.all(DIRECTORY_QUERY_KEYS.map(queryKey => qc.invalidateQueries({ queryKey })));
  };

  const remove = async (listingId: string) => {
    if (!window.confirm('ఈ వ్యక్తిని లిస్ట్ నుండి తీసేయాలా?')) return;
    const { error } = await supabase.rpc('admin_remove_village_listing', { _id: listingId });
    if (error) { toast.error('తీసేయలేకపోయాం'); return; }
    await qc.invalidateQueries({ queryKey: ['admin-village-listings'] });
  };
  const update = (index: number, patch: Partial<Row>) => setRows(list => list.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const selectClass = 'h-12 rounded-md border border-input bg-background px-3 text-base text-foreground';

  return <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-xl border bg-card p-3">
    <h2 id={`${id}-title`} className="text-lg font-bold text-gold">ఊరి డైరెక్టరీ బల్క్ యాడ్ · Village Bulk Add</h2>

    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-category`}>విభాగం · Category</Label>
      <select id={`${id}-category`} value={shownCategory} onChange={e => setCategory(e.target.value)} className={selectClass}>
        {contactCategories.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
      </select>
      <Button type="button" variant="outline" size="sm" className="min-h-10 self-start" aria-expanded={editingCategories} onClick={() => setEditingCategories(open => !open)}>
        <Pencil aria-hidden="true" />{editingCategories ? 'విభాగాల లిస్ట్ మూసివేయండి' : 'విభాగాల లిస్ట్ మార్చండి · Add / Edit / Delete'}
      </Button>
      {editingCategories && <AdminContactCategories />}
    </div>
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-profession`}>వృత్తి · Profession</Label>
      <select id={`${id}-profession`} value={shown} onChange={e => setProfession(e.target.value)} className={selectClass}>
        {professions.map(p => <option key={p.label} value={p.label}>{p.label}</option>)}
        <option value="other">ఇతర వృత్తి · Other</option>
      </select>
      {shown === 'other' && <Input aria-label="వృత్తి పేరు" value={otherProfession} maxLength={40} placeholder="ఉదా: Tailor" onChange={e => setOtherProfession(e.target.value)} className="h-12 text-base" />}
      <Button type="button" variant="outline" size="sm" className="min-h-10 self-start" aria-expanded={editingProfessions} onClick={() => setEditingProfessions(open => !open)}>
        <Pencil aria-hidden="true" />{editingProfessions ? 'వృత్తుల లిస్ట్ మూసివేయండి' : 'వృత్తుల లిస్ట్ మార్చండి · Add / Edit / Delete'}
      </Button>
      {editingProfessions && <AdminProfessions />}
    </div>
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-town`}>ఊరు / Village (తప్పనిసరి)</Label>
      <IndiaPlaceInput id={`${id}-town`} value={town} maxLength={80} placeholder="ఉదా: Mancherial"
        onChange={value => { setTown(value); setDistrict(''); }}
        onSelect={point => setDistrict(point.label?.split(' · ')[1]?.trim() ?? '')} />
      <p className="text-xs leading-relaxed text-muted-foreground">
        {town.trim().length >= 2 ? `${town.trim()} · జిల్లా: ${district || 'Mancherial'}` : 'లిస్ట్ నుండి ఎంచుకోండి లేదా ఏ ఊరు / ఏరియా పేరైనా టైప్ చేయండి (ఉదా: CCC Naspur)'}
      </p>
    </div>

    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-paste`}>బల్క్ పేస్ట్ · Bulk paste (పేరు + నంబర్, నంబర్ + పేరు, లేదా నంబర్ మాత్రమే — ఒక్కో లైన్‌లో)</Label>
      <Textarea id={`${id}-paste`} rows={4} value={pasted} aria-describedby={`${id}-paste-hint`} onChange={e => setPasted(e.target.value.slice(0, 250000))} placeholder={'Ravi 9848012345\n9123456780 Sita\n9876543210'} className="text-base" />
      <p id={`${id}-paste-hint`} className="text-sm leading-relaxed text-muted-foreground">పేరు లేకపోతే "Driver / Member" గా సేవ్ అవుతుంది. ఇదే ఊరిలో ఇప్పటికే ఉన్న నంబర్లు ఆటోమేటిక్‌గా వదిలేస్తాం.</p>
      <Button type="button" variant="outline" className="h-11" disabled={!pasted.trim()} onClick={addPasted}>పేస్ట్ చేసినవి లిస్ట్‌లో జోడించు</Button>
    </div>
    {fileImportOn && <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-md border border-input px-3 text-sm font-medium focus-within:ring-2 focus-within:ring-ring">
      <FileUp aria-hidden="true" className="size-5" />Upload Contacts (.vcf / .csv) · కాంటాక్ట్స్ ఫైల్ అప్‌లోడ్
      <input type="file" accept=".vcf,.csv,text/vcard,text/x-vcard,text/csv" className="sr-only" onChange={e => { void loadFile(e.target.files?.[0]); e.target.value = ''; }} />
    </label>}

    <div className="flex flex-col gap-2">
      <p className="text-sm font-bold">{filled.length} నంబర్లు లిస్ట్‌లో · వృత్తి ఖాళీగా ఉంటే "{defaultProfession || '—'}"</p>
      <ul className="flex max-h-96 flex-col gap-1.5 overflow-y-auto overscroll-contain" aria-label="సేవ్ చేయాల్సిన నంబర్లు">
        {rows.slice(0, SHOWN_ROWS).map((row, index) => <li key={index}>
          <fieldset className="grid grid-cols-[1fr_1fr_1fr_auto] items-center gap-1.5">
            <legend className="sr-only">వరుస {index + 1}</legend>
            <Input aria-label={`పేరు ${index + 1}`} placeholder="పేరు" value={row.name} maxLength={60} onChange={e => update(index, { name: e.target.value })} />
            <Input aria-label={`మొబైల్ ${index + 1}`} placeholder="మొబైల్" inputMode="tel" value={row.phone} maxLength={18} onChange={e => update(index, { phone: typedMobile(e.target.value) })} />
            <Input aria-label={`వృత్తి ${index + 1}`} placeholder={defaultProfession || 'వృత్తి'} value={row.profession} maxLength={40} onChange={e => update(index, { profession: e.target.value })} />
            <Button type="button" size="icon" variant="ghost" className="size-9" aria-label={`వరుస ${index + 1} తీసేయండి`} onClick={() => setRows(list => list.length > 1 ? list.filter((_, i) => i !== index) : [blank()])}><X aria-hidden="true" /></Button>
          </fieldset>
        </li>)}
      </ul>
      {rows.length > SHOWN_ROWS && <p className="text-sm leading-relaxed text-muted-foreground">
        మొదటి {SHOWN_ROWS} మాత్రమే చూపిస్తున్నాం. మిగతా {rows.length - SHOWN_ROWS} నంబర్లు కూడా లిస్ట్‌లో ఉన్నాయి — Save నొక్కితే మొత్తం {filled.length} సేవ్ అవుతాయి.
      </p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={rows.length >= MAX_ROWS} onClick={() => setRows(list => [blank(), ...list])}><Plus aria-hidden="true" />మరో వరుస</Button>
        {filled.length > 0 && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => { if (window.confirm('లిస్ట్ మొత్తం ఖాళీ చేయాలా?')) setRows([blank()]); }}>లిస్ట్ ఖాళీ చేయి</Button>}
      </div>
    </div>

    <label className="flex items-start gap-2 text-sm leading-relaxed">
      <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-1 size-4" />
      వీరి పేరు, నంబర్ ఊరి లిస్ట్‌లో చూపించడానికి వారి అనుమతి తీసుకున్నాను
    </label>
    <Button type="button" className="min-h-12 text-base" disabled={busy} onClick={() => void save()}>{busy ? 'సేవ్ చేస్తున్నాం…' : `${filled.length} మందిని ${town.trim() || 'ఊరి'} డైరెక్టరీలో సేవ్ చేయండి`}</Button>

    {listings.length > 0 && <ul className="flex flex-col gap-1.5 border-t pt-3" aria-label="ఇప్పటికే సేవ్ అయినవారు">
      {listings.map(l => <li key={l.id} className="flex items-center justify-between gap-2 text-sm">
        <span className="min-w-0 break-words">{l.town}{l.district ? ` (${l.district})` : ''} · {l.kind === 'vehicle' ? 'వాహనం' : 'సర్వీస్'} · {l.category} · {l.name} · {l.phone}{l.claimed_by ? ' · ఖాతాకు లింక్ అయింది' : ''}</span>
        <Button type="button" size="icon" variant="ghost" aria-label={`${l.name} తీసేయండి`} onClick={() => void remove(l.id)}><Trash2 /></Button>
      </li>)}
    </ul>}
  </section>;
}

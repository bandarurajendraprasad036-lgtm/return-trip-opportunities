import { useId, useState } from 'react';
import { CalendarClock, Check, Contact, FileUp, MessageCircle, RotateCcw, X } from 'lucide-react';
import { PUBLIC_SETTINGS_QUERY, useBulkContactsEnabled } from '@/lib/use-public-settings';
import { useQueryClient } from '@tanstack/react-query';
import { WHATSAPP_MAX_MESSAGE, sendWelcomeGuideWhatsApp } from '@/lib/whatsapp-notify';
import { AdminDirectorySearch } from '@/components/AdminDirectorySearch';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { DIRECTORY_QUERY_KEYS, INVITE_PROFESSIONS, adminSaveErrorMessage, contactsFromFile, inviteErrorMessage, inviteMessage, inviteMessageWithoutCode, mobilesFromText, whatsappUrl } from '@/lib/invites';
import { duplicateSummary } from '@/lib/phone-dedupe';
import { FALLBACK_PROFESSIONS, shownProfession, useProfessions, type Profession } from '@/lib/professions';
import { shownContactCategory, useVisibleContactCategories } from '@/lib/contact-categories';
import { CONTACT_CATEGORIES, saveCategoryContacts, saveDirectoryContacts, type ContactCategory, type ContactSource } from '@/lib/whatsapp-settings';
import { IndiaPlaceInput } from '@/components/IndiaPlaceInput';

type ContactsManager = { select: (props: string[], options: { multiple: boolean }) => Promise<{ name?: string[]; tel?: string[] }[]> };
type Invitee = { phone: string; name: string; sent: boolean; selected: boolean };

/** "ప్లంబర్ · Plumber" → "Plumber" (the directory's category); typed professions stay as written. */
const professionName = (value: string) => value.split(' · ')[1]?.trim() || value.trim();

function ProfessionPicker({ id, profession, other, setProfession, setOther, professions }: {
  id: string; profession: string; other: string; setProfession: (value: string) => void; setOther: (value: string) => void; professions: readonly Profession[];
}) {
  return <div className="mb-2 flex flex-col gap-1.5">
    <Label htmlFor={`${id}-profession`}>వారి వృత్తి · Profession</Label>
    <select id={`${id}-profession`} value={profession} onChange={event => setProfession(event.target.value)} className="h-12 rounded-md border border-input bg-background px-3 text-base text-foreground">
      {professions.map(p => <option key={p.label} value={p.label}>{p.label}</option>)}
      <option value="other">ఇతర వృత్తి · Other</option>
    </select>
    {profession === 'other' && <Input aria-label="వృత్తి పేరు" value={other} maxLength={40} placeholder="ఉదా: Tailor" onChange={event => setOther(event.target.value)} />}
  </div>;
}

function contactsApi(): ContactsManager | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { contacts?: ContactsManager };
  return nav.contacts && typeof nav.contacts.select === 'function' ? nav.contacts : null;
}

/**
 * Invite new people over WhatsApp. Touching the number box opens the phone's contact list (with its own search,
 * any number of contacts); each chosen number then opens WhatsApp with the Gayatri One message already typed,
 * one Send tap each. The admin can also paste up to 500 numbers at once.
 */
export function InviteWhatsApp({ title = 'వాట్సాప్ ద్వారా ఆహ్వానించండి · Invite via WhatsApp', bulk = false, onAutoSend, onSchedule, defaultMessage }: {
  title?: string;
  bulk?: boolean;
  /** Sends the selected numbers automatically (admin); resolves with the phones the provider accepted. */
  onAutoSend?: (phones: string[], message: string) => Promise<string[]>;
  /** Saves the selected numbers to be sent automatically at `sendAt` (admin); resolves true when saved. */
  onSchedule?: (phones: string[], message: string, sendAt: Date) => Promise<boolean>;
  /** Text the auto-send message box starts with. */
  defaultMessage?: string;
}) {
  const { data: me } = useMe();
  const bulkContactsOn = useBulkContactsEnabled();
  const qc = useQueryClient();
  const [customAt, setCustomAt] = useState('');
  const [scheduling, setScheduling] = useState(false);
  const id = useId();
  const max = 500;
  const [phone, setPhone] = useState('');
  const [pasted, setPasted] = useState('');
  const [queue, setQueue] = useState<Invitee[]>([]);
  const professions = useProfessions().data ?? FALLBACK_PROFESSIONS;
  const [pickedProfession, setProfession] = useState<string>(INVITE_PROFESSIONS[0]);
  const profession = shownProfession(pickedProfession, professions);
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [autoSending, setAutoSending] = useState(false);
  const [customMessage, setCustomMessage] = useState<string | null>(null);
  const contactCategories = useVisibleContactCategories();
  const [pickedCategory, setCategory] = useState<ContactCategory>('service_providers');
  const category = shownContactCategory(pickedCategory, contactCategories);
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState('');
  if (!me) return null;
  const chosen = profession === 'other' ? other.trim() : profession;
  // Admin bulk add goes straight into the village directory, so the village is required there.
  const directory = bulk && me.isAdmin;
  const villageName = village.trim();
  const autoMessage = customMessage ?? defaultMessage ?? (chosen.length >= 2 ? inviteMessageWithoutCode(chosen) : '');
  // Contact picker and .vcf upload only while the admin's master switch is ON, on every device (the admin's too);
  // typing a number and the admin's bulk paste always work.
  const bulkAllowed = bulkContactsOn;
  const picker = bulkAllowed ? contactsApi() : null;
  const pending = queue.filter(row => !row.sent && row.selected);
  const unsent = queue.filter(row => !row.sent);
  const allSelected = unsent.length > 0 && unsent.every(row => row.selected);
  const selectAll = (value: boolean) => setQueue(current => current.map(row => row.sent ? row : { ...row, selected: value }));

  const addNumbers = (rows: { phone: string; name: string }[], source: ContactSource): boolean => {
    if (directory && rows.length) {
      if (villageName.length < 2) { toast.error(inviteErrorMessage('VILLAGE_REQUIRED')); document.getElementById(`${id}-village`)?.focus(); return false; }
      if (chosen.length < 2) { toast.error(inviteErrorMessage('PROFESSION_REQUIRED')); return false; }
      const place = { town: villageName, district: district.trim() || 'Mancherial' };
      void saveDirectoryContacts(rows, place, category, professionName(chosen)).then(totals => {
        if ('error' in totals) { toast.error(`డైరెక్టరీలో సేవ్ కాలేదు: ${adminSaveErrorMessage(totals.error)}`); return; }
        for (const queryKey of DIRECTORY_QUERY_KEYS) void qc.invalidateQueries({ queryKey });
        const where = `${place.town} (${place.district})`;
        (totals.saved ? toast.success : toast.info)(`${where} డైరెక్టరీలో ${totals.saved} కొత్తవి సేవ్ అయ్యాయి` + (totals.duplicates ? ` · ${totals.duplicates} ఇప్పటికే ఉన్నాయి` : ''));
        if (totals.saved) sendWelcomeGuideWhatsApp(rows.map(row => row.phone));
      });
    }
    setQueue(current => {
      const known = new Set(current.map(row => row.phone));
      const fresh = rows.filter(row => !known.has(row.phone) && known.add(row.phone));
      const next = [...current, ...fresh.map(row => ({ ...row, sent: false, selected: true }))].slice(0, max);
      if (current.length + fresh.length > max) toast.error(`ఒకేసారి గరిష్టంగా ${max} నంబర్లు`);
      return next;
    });
    if (!rows.length) return true;
    // Saved under the chosen category; numbers saved before (by anyone) are skipped and counted as duplicates.
    void saveCategoryContacts(rows.map(row => row.phone), category, source).then(totals => {
      if (!totals) { toast.error('నంబర్లు సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return; }
      if (!directory) (totals.saved ? toast.success : toast.info)(duplicateSummary(totals.saved, totals.duplicates));
    });
    return true;
  };

  const pickContacts = async () => {
    if (!picker || picking) return;
    setPicking(true);
    try {
      const picked = await picker.select(['name', 'tel'], { multiple: true });
      const rows = picked.flatMap(contact => mobilesFromText((contact.tel ?? []).join(' ')).slice(0, 1).map(mobile => ({ phone: mobile, name: contact.name?.[0]?.trim() ?? '' })));
      if (!rows.length && picked.length) toast.error('ఎంచుకున్న కాంటాక్ట్స్‌లో సరైన 10 అంకెల మొబైల్ నంబర్ లేదు');
      addNumbers(rows, 'picker');
      if (picked.length) await afterImport();
    } catch { /* Picker closed without choosing. */ }
    finally { setPicking(false); }
  };

  /** The phone's exported contacts file (.vcf vCard or .csv), any number of contacts: names + 10-digit mobiles. */
  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5_000_000) { toast.error('ఫైల్ చాలా పెద్దది (5 MB లోపు ఉండాలి)'); return; }
    const rows = contactsFromFile(file.name, await file.text());
    if (!rows.length) { toast.error('ఈ ఫైల్‌లో సరైన 10 అంకెల మొబైల్ నంబర్లు లేవు'); return; }
    if (!addNumbers(rows, 'vcf')) return;
    toast.success(`ఫైల్ నుండి ${rows.length} నంబర్లు లిస్ట్‌లో వచ్చాయి`);
    await afterImport();
  };

  /** The switch stays as the admin set it; this only refreshes it in case it was changed on another device. */
  const afterImport = async () => {
    await qc.invalidateQueries({ queryKey: PUBLIC_SETTINGS_QUERY });
  };

  /** One typed number: saved to the list and WhatsApp opens with the message in the same tap. Several: just listed. */
  const addTyped = () => {
    const rows = mobilesFromText(bulk ? `${phone} ${pasted}` : phone).map(mobile => ({ phone: mobile, name: '' }));
    if (!rows.length) {
      const digits = phone.replace(/\D/g, '').length;
      toast.error(digits && digits !== 10 ? `${inviteErrorMessage('VALID_MOBILE_REQUIRED')} (మీరు ${digits} అంకెలు ఇచ్చారు)` : inviteErrorMessage('VALID_MOBILE_REQUIRED'));
      return;
    }
    if (!addNumbers(rows, rows.length > 1 ? 'paste' : 'single')) return;
    setPhone(''); setPasted('');
    const only = rows.length === 1 ? rows[0] : undefined;
    if (only && !queue.some(row => row.phone === only.phone && row.sent)) void send({ ...only, sent: false, selected: true });
  };

  /** Opens WhatsApp for one number with the join message typed in; the person taps Send there. */
  const send = async (target: Invitee) => {
    if (chosen.length < 2) { toast.error(inviteErrorMessage('PROFESSION_REQUIRED')); return; }
    // Open the tab during the tap so phones do not block it as a pop-up, then point it at WhatsApp.
    const win = window.open('about:blank', '_blank');
    if (win) win.opener = null;
    setBusy(true);
    let code: string | null = null;
    try {
      const { data, error } = await supabase.rpc('create_invite', { _phone: target.phone, _profession: chosen });
      if (error || !data) throw error ?? new Error('NO_CODE');
      code = data;
    } catch (error) {
      const reason = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : 'unknown';
      if (/ALREADY_MEMBER/.test(reason)) toast.info(`${target.phone}: ${inviteErrorMessage(reason)}`);
      else void supabase.rpc('report_client_alert', { _kind: 'whatsapp', _code: reason.slice(0, 200) });
    }
    const url = whatsappUrl(target.phone, code ? inviteMessage(chosen, code) : inviteMessageWithoutCode(chosen));
    if (win) win.location.href = url;
    else if (!window.open(url, '_blank')) window.location.href = url;
    setQueue(current => current.map(row => row.phone === target.phone ? { ...row, sent: true } : row));
    setBusy(false);
  };

  const autoSend = async () => {
    if (!onAutoSend || autoSending) return;
    const message = autoMessage.trim();
    if (!message) { toast.error(customMessage === null ? inviteErrorMessage('PROFESSION_REQUIRED') : 'పంపాల్సిన మెసేజ్ రాయండి'); return; }
    if (message.length > WHATSAPP_MAX_MESSAGE) { toast.error(`మెసేజ్ ${WHATSAPP_MAX_MESSAGE} అక్షరాల లోపు ఉండాలి`); return; }
    const phones = pending.map(row => row.phone);
    setAutoSending(true);
    try {
      const accepted = new Set((await onAutoSend(phones, message)).map(phone => phone.replace(/\D/g, '').slice(-10)));
      setQueue(current => current.map(row => accepted.has(row.phone) ? { ...row, sent: true } : row));
    } finally { setAutoSending(false); }
  };

  const schedule = async (sendAt: Date) => {
    if (!onSchedule || scheduling) return;
    const message = autoMessage.trim();
    if (!message) { toast.error('పంపాల్సిన మెసేజ్ రాయండి'); return; }
    if (message.length > WHATSAPP_MAX_MESSAGE) { toast.error(`మెసేజ్ ${WHATSAPP_MAX_MESSAGE} అక్షరాల లోపు ఉండాలి`); return; }
    if (!(sendAt.getTime() > Date.now())) { toast.error('రాబోయే తేదీ, సమయం ఎంచుకోండి'); return; }
    setScheduling(true);
    try {
      if (await onSchedule(pending.map(row => row.phone), message, sendAt)) {
        const scheduled = new Set(pending.map(row => row.phone));
        setQueue(current => current.filter(row => !scheduled.has(row.phone)));
        setCustomAt('');
      }
    } finally { setScheduling(false); }
  };
  const afterDays = (days: number) => new Date(Date.now() + days * 86_400_000);

  return <section className="flex flex-col gap-3 rounded-lg border border-gold p-3" aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`} className="font-bold text-gold">{title}</h2>
    <form className="flex flex-col gap-1.5" onSubmit={event => { event.preventDefault(); addTyped(); }}>
      <Label htmlFor={`${id}-category`}>ఈ నంబర్లు ఏ విభాగం? · Category</Label>
      <select id={`${id}-category`} value={category} onChange={event => setCategory(event.target.value as ContactCategory)}
        className="mb-2 h-12 rounded-md border border-input bg-background px-3 text-base text-foreground">
        {contactCategories.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
      </select>
      {directory && <>
        <Label htmlFor={`${id}-village`}>ఊరు / Village (తప్పనిసరి)</Label>
        <IndiaPlaceInput id={`${id}-village`} value={village} maxLength={80} placeholder="ఉదా: Mancherial"
          onChange={value => { setVillage(value); setDistrict(''); }}
          onSelect={point => setDistrict(point.label?.split(' · ')[1]?.trim() ?? '')} />
        <p className="mb-2 text-xs leading-relaxed text-muted-foreground">
          {villageName.length >= 2
            ? `${villageName}${district ? ` · జిల్లా: ${district}` : ''} — ఈ నంబర్లు ఈ ఊరి డైరెక్టరీలో వెంటనే కనిపిస్తాయి`
            : 'లిస్ట్ నుండి ఊరు ఎంచుకోండి — జిల్లా ఆటోమేటిక్‌గా వస్తుంది'}
        </p>
        <ProfessionPicker id={id} profession={profession} other={other} setProfession={setProfession} setOther={setOther} professions={professions} />
      </>}
      <Label htmlFor={`${id}-phone`}>కొత్తవారి మొబైల్ నంబర్ {picker ? '(టచ్ చేస్తే కాంటాక్ట్స్ తెరుచుకుంటాయి)' : ''}</Label>
      <div className="flex gap-2">
        <Input id={`${id}-phone`} type="tel" inputMode="numeric" value={phone} maxLength={14} placeholder="9XXXXXXXXX"
          onClick={() => { if (picker && !phone) void pickContacts(); }}
          onChange={event => setPhone(event.target.value.replace(/[^\d+\s]/g, '').slice(0, 14))} className="h-12 min-w-0 flex-1 text-lg" />
        <Button type="submit" variant="outline" className="h-12 shrink-0">జోడించు</Button>
      </div>
      {bulkAllowed && (picker
        ? <Button type="button" variant="outline" className="h-12 gap-2" disabled={picking} onClick={() => void pickContacts()}><Contact aria-hidden="true" />{picking ? 'కాంటాక్ట్స్ తెరుస్తున్నాం…' : 'కాంటాక్ట్స్ నుండి ఎంచుకోండి (ఎంతమంది అయినా)'}</Button>
        : <p className="text-xs leading-relaxed text-muted-foreground">ఈ ఫోన్ / బ్రౌజర్ కాంటాక్ట్ లిస్ట్ తెరవడానికి అనుమతించదు (Android Chrome లో పనిచేస్తుంది). నంబర్ టైప్ చేసి జోడించండి.</p>)}
      {bulkAllowed && <label className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-md border border-input px-3 text-sm font-medium focus-within:ring-2 focus-within:ring-ring">
        <FileUp aria-hidden="true" className="size-5" />Upload Contacts (.vcf / .csv) · కాంటాక్ట్స్ ఫైల్ అప్‌లోడ్
        <input type="file" accept=".vcf,.csv,text/vcard,text/x-vcard,text/csv" className="sr-only" onChange={event => { void loadFile(event.target.files?.[0]); event.target.value = ''; }} />
      </label>}
      {bulk && <>
        <Label htmlFor={`${id}-bulk`} className="mt-2">ఒకేసారి 500 నంబర్ల వరకు పేస్ట్ చేయండి · Bulk paste</Label>
        <Textarea id={`${id}-bulk`} rows={4} value={pasted} onChange={event => setPasted(event.target.value.slice(0, 12000))} placeholder={'9XXXXXXXXX\n8XXXXXXXXX, 7XXXXXXXXX …'} className="text-base" />
        <Button type="submit" variant="outline" className="h-11">పేస్ట్ చేసిన నంబర్లు జోడించు</Button>
      </>}
    </form>

    {!directory && <ProfessionPicker id={id} profession={profession} other={other} setProfession={setProfession} setOther={setOther} professions={professions} />}

    {onAutoSend && me.isAdmin && <AdminDirectorySearch onFound={rows => setQueue(current => {
      const known = new Set(current.map(row => row.phone));
      const fresh = rows.filter(row => !known.has(row.phone) && known.add(row.phone)).map(row => ({ phone: row.phone, name: [row.name, row.category].filter(Boolean).join(' · '), sent: false, selected: true }));
      return [...current, ...fresh].slice(0, max);
    })} />}

    {onAutoSend && <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={`${id}-message`}>ఆటో-సెండ్ మెసేజ్ · Auto-send message</Label>
        {customMessage !== null && <Button type="button" variant="ghost" size="sm" className="h-9" onClick={() => setCustomMessage(null)}>
          <RotateCcw aria-hidden="true" />అసలు మెసేజ్ · Reset
        </Button>}
      </div>
      <Textarea id={`${id}-message`} rows={5} value={autoMessage} maxLength={WHATSAPP_MAX_MESSAGE}
        onChange={event => setCustomMessage(event.target.value)} aria-describedby={`${id}-message-count`}
        placeholder="వాట్సాప్‌లో పంపాల్సిన మెసేజ్ రాయండి" className="text-base leading-relaxed" />
      <p id={`${id}-message-count`} className="text-xs text-muted-foreground">
        {autoMessage.length} / {WHATSAPP_MAX_MESSAGE} · ఎంచుకున్న నంబర్లన్నిటికీ ఇదే మెసేజ్ వెళ్తుంది
      </p>
    </div>}

    {queue.length > 0 && <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="font-bold">{queue.length - pending.length} / {queue.length} పంపారు</p>
        <Button type="button" variant="ghost" className="h-10" onClick={() => setQueue([])}>లిస్ట్ క్లియర్</Button>
      </div>
      {unsent.length > 0 && <label className="flex min-h-11 items-center gap-2 rounded-md border p-2 font-semibold">
        <input type="checkbox" className="size-5 accent-primary" checked={allSelected} onChange={event => selectAll(event.target.checked)} />
        అన్నీ ఎంచుకోండి · Select All ({unsent.filter(row => row.selected).length} / {unsent.length})
      </label>}
      {pending[0] && <Button type="button" disabled={busy} className="h-12 gap-2 text-base" onClick={() => void send(pending[0]!)}>
        <MessageCircle aria-hidden="true" />{busy ? 'వేచి ఉండండి…' : `తర్వాతి నంబర్‌కు పంపండి: ${pending[0].name || pending[0].phone}`}
      </Button>}
      {onAutoSend && pending.length > 0 && <Button type="button" variant="outline" disabled={autoSending} className="h-12 gap-2 text-base" onClick={() => void autoSend()}>
        <MessageCircle aria-hidden="true" />{autoSending ? 'ఆటోమేటిక్‌గా పంపుతున్నాం…' : `ఎంచుకున్న ${pending.length} నంబర్లకు ఇప్పుడే పంపండి · Send Now`}
      </Button>}
      {onSchedule && pending.length > 0 && <fieldset className="flex flex-col gap-2 rounded-md border p-2" disabled={scheduling}>
        <legend className="px-1 text-sm font-bold">తర్వాత పంపండి · Schedule ({pending.length} నంబర్లు)</legend>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" onClick={() => void schedule(afterDays(15))}><CalendarClock aria-hidden="true" />15 రోజుల తర్వాత · After 15 Days</Button>
          <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" onClick={() => void schedule(afterDays(20))}><CalendarClock aria-hidden="true" />20 రోజుల తర్వాత · After 20 Days</Button>
        </div>
        <Label htmlFor={`${id}-at`}>మీకు నచ్చిన తేదీ & సమయం · Custom Date & Time</Label>
        <div className="flex gap-2">
          <Input id={`${id}-at`} type="datetime-local" value={customAt} min={new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16)} onChange={event => setCustomAt(event.target.value)} className="h-11 min-w-0 flex-1" />
          <Button type="button" className="h-11 shrink-0" disabled={!customAt} onClick={() => void schedule(new Date(customAt))}>షెడ్యూల్</Button>
        </div>
      </fieldset>}
      <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto overscroll-contain" aria-label="పంపాల్సిన నంబర్లు">
        {queue.map(row => <li key={row.phone} className="flex items-center gap-2 rounded-md border p-2">
          {!row.sent && <input type="checkbox" aria-label={`${row.name || row.phone} ఎంచుకోండి`} className="size-5 shrink-0 accent-primary" checked={row.selected} onChange={event => setQueue(current => current.map(item => item.phone === row.phone ? { ...item, selected: event.target.checked } : item))} />}
          <span className="min-w-0 flex-1 break-words" translate="no">{row.name ? `${row.name} · ` : ''}{row.phone}</span>
          {row.sent
            ? <span className="flex items-center gap-1 text-sm text-live"><Check className="size-4" aria-hidden="true" />పంపారు</span>
            : <Button type="button" size="sm" variant="outline" className="h-10" disabled={busy} onClick={() => void send(row)}>పంపండి</Button>}
          <Button type="button" size="icon" variant="ghost" className="size-10" aria-label={`${row.phone} తీసేయండి`} onClick={() => setQueue(current => current.filter(item => item.phone !== row.phone))}><X aria-hidden="true" /></Button>
        </li>)}
      </ul>
    </div>}
    <p className="text-xs leading-relaxed">ప్రతి నంబర్‌కు వాట్సాప్ గాయత్రి వన్ మెసేజ్‌తో తెరుచుకుంటుంది — అక్కడ Send నొక్కండి. వారు లింక్ నొక్కి జాయిన్ అయితే మీ రిఫరల్‌గా లెక్కిస్తాం.</p>
  </section>;
}

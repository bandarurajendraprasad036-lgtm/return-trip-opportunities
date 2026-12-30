import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Camera, Download, Loader2, Printer, RotateCcw, Save, Share2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BiodataSheet } from '@/components/BiodataSheet';
import {
  BIODATA_FORMS, CUSTOM_KEY, HIDDEN_KEY, MAX_CUSTOM_FIELDS, customFields, hasDetails, hiddenKeys, loadBiodata, saveBiodata, serializeCustom, sheetToPdf, shrinkPhoto, withHidden,
  type BiodataKind, type BiodataStore, type CustomField,
} from '@/lib/biodata';
import { openWhatsapp } from '@/lib/horoscope-profile';
import { gayatriWhatsappLink } from '@/lib/rashi-search';

const FILE_NAMES: Record<BiodataKind, string> = { marriage: 'marriage-biodata-gayatrione.pdf', job: 'resume-gayatrione.pdf' };
const SHARE_TEXT = 'నా బయోడేటా · gayatrione.com';

export function BiodataBuilder() {
  const [store, setStore] = useState<BiodataStore | null>(null);
  const [kind, setKind] = useState<BiodataKind>('marriage');
  useEffect(() => { setStore(loadBiodata()); }, []);

  // Every change is kept on this phone right away, so nothing typed is lost if the app closes.
  const update = (key: string, value: string) => setStore(current => {
    if (!current) return current;
    const next = { ...current, [kind]: { ...current[kind], [key]: value } };
    saveBiodata(next);
    return next;
  });

  if (!store) return <p role="status" className="p-4 text-sm text-muted-foreground">వస్తోంది…</p>;
  return <Tabs value={kind} onValueChange={value => setKind(value as BiodataKind)} className="flex flex-col gap-4">
    <TabsList className="grid h-auto w-full grid-cols-2">
      <TabsTrigger value="marriage" className="min-h-11 text-sm font-bold">💍 పెళ్లి బయోడేటా</TabsTrigger>
      <TabsTrigger value="job" className="min-h-11 text-sm font-bold">💼 జాబ్ బయోడేటా (Resume)</TabsTrigger>
    </TabsList>
    {(['marriage', 'job'] as const).map(tab => <TabsContent key={tab} value={tab} className="mt-0">
      <BiodataEditor kind={tab} values={store[tab]} onChange={update} onClear={() => setStore(current => {
        if (!current) return current;
        const next = { ...current, [tab]: {} };
        saveBiodata(next);
        return next;
      })} />
    </TabsContent>)}
  </Tabs>;
}

function BiodataEditor({ kind, values, onChange, onClear }: {
  kind: BiodataKind; values: Record<string, string>; onChange: (key: string, value: string) => void; onClear: () => void;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'pdf' | 'share' | null>(null);
  const form = BIODATA_FORMS[kind];
  const ready = hasDetails(values);
  const hidden = hiddenKeys(values);
  const custom = customFields(values);
  const setCustom = (next: CustomField[]) => onChange(CUSTOM_KEY, serializeCustom(next));

  const makePdf = async () => {
    if (!sheet.current) throw new Error('NO_SHEET');
    return sheetToPdf(sheet.current, FILE_NAMES[kind]);
  };

  const download = async () => {
    setBusy('pdf');
    try {
      const file = await makePdf();
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url; link.download = file.name; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch { toast.error('PDF తయారు కాలేదు. మళ్ళీ ప్రయత్నించండి'); }
    finally { setBusy(null); }
  };

  // Goes straight to Gayatri One's WhatsApp (917995799088), never to the share sheet: the PDF is downloaded and the
  // chat opens with the text typed, so the member attaches it there and the webhook keeps their number.
  const share = async () => {
    const pending = window.open('', '_blank');
    setBusy('share');
    try {
      const file = await makePdf();
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url; link.download = file.name; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.info('PDF డౌన్‌లోడ్ అయింది. గాయత్రి వన్ WhatsApp లో అటాచ్ (📎) నొక్కి పంపండి');
      openWhatsapp(gayatriWhatsappLink(`నా బయోడేటా పంపుతున్నాను · ${SHARE_TEXT}`), pending);
    } catch (error) {
      pending?.close();
      if (!(error instanceof DOMException && error.name === 'AbortError')) toast.error('షేర్ కాలేదు. మళ్ళీ ప్రయత్నించండి');
    } finally { setBusy(null); }
  };

  const pickPhoto = async (file: File | undefined) => {
    if (!file?.type.startsWith('image/')) return;
    try { onChange('photo', await shrinkPhoto(file)); }
    catch { toast.error('ఫోటో తెరవలేకపోయాం'); }
  };

  return <div className="flex flex-col gap-5">
    <form className="flex flex-col gap-5" onSubmit={event => { event.preventDefault(); toast.success('మీ మొబైల్‌లో సేవ్ అయింది. ఎప్పుడైనా తిరిగి వచ్చి ఎడిట్ చేసుకోవచ్చు'); }}>
      <p className="text-pretty text-sm leading-relaxed text-muted-foreground">మీకు నచ్చిన ఏ భాషలోనైనా నింపండి. మీరు టైప్ చేసినవన్నీ మీ మొబైల్‌లోనే ఉంటాయి — ఎప్పుడైనా తిరిగి వచ్చి ఎడిట్ చేసుకోవచ్చు.</p>
      <div className="flex items-center gap-3">
        <input ref={photoInput} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={event => void pickPhoto(event.target.files?.[0])} />
        <Button type="button" variant="outline" className="min-h-11" onClick={() => photoInput.current?.click()}><Camera aria-hidden="true" />{values['photo'] ? 'ఫోటో మార్చండి' : 'ఫోటో జత చేయండి (ఐచ్ఛికం)'}</Button>
        {values['photo'] && <Button type="button" variant="ghost" className="min-h-11" onClick={() => onChange('photo', '')}>ఫోటో తీసేయండి</Button>}
      </div>
      {form.sections.map(section => {
        const shown = section.fields.filter(field => !hidden.has(field.key));
        if (!shown.length) return null;
        return <fieldset key={section.title} className="flex flex-col gap-3">
          <legend className="mb-2 text-base font-bold text-gold">{section.title}</legend>
          {shown.map(field => {
            const id = `${kind}-${field.key}`;
            const common = { id, value: values[field.key] ?? '', maxLength: field.max ?? 120, onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(field.key, event.target.value) };
            return <div key={field.key} className="flex flex-col gap-1.5">
              <Label htmlFor={id}>{field.label}</Label>
              <div className="flex items-start gap-2">
                {field.type === 'textarea'
                  ? <Textarea {...common} rows={3} className="leading-relaxed" />
                  : <Input {...common} type={field.type ?? 'text'} className="min-h-11"
                      {...(field.type === 'tel' ? { inputMode: 'tel' as const, autoComplete: 'tel' } : {})}
                      {...(field.type === 'email' ? { autoComplete: 'email' } : {})}
                      {...(field.key === 'fullName' ? { autoComplete: 'name' } : {})} />}
                <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0 text-destructive" aria-label={`${field.label} బాక్స్ తీసేయండి`}
                  onClick={() => onChange(HIDDEN_KEY, withHidden(values, field.key, true))}>
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
            </div>;
          })}
        </fieldset>;
      })}
      {hidden.size > 0 && <Button type="button" variant="outline" className="h-auto min-h-11 self-start whitespace-normal" onClick={() => onChange(HIDDEN_KEY, '')}>
        <RotateCcw aria-hidden="true" />తీసేసిన {hidden.size} బాక్సులు తిరిగి చూపించండి
      </Button>}
      <fieldset className="flex flex-col gap-3">
        {custom.length > 0 && <legend className="mb-2 text-base font-bold text-gold">మీ సొంత వివరాలు</legend>}
        {custom.map((field, index) => <div key={field.id} className="flex flex-col gap-2 rounded-lg border border-gold p-3">
          <div className="flex items-center gap-2">
            <Label htmlFor={`${kind}-custom-title-${field.id}`} className="sr-only">కొత్త బాక్స్ {index + 1} హెడ్డింగ్</Label>
            <Input id={`${kind}-custom-title-${field.id}`} value={field.title} maxLength={80} placeholder="హెడ్డింగ్ (ఉదా: ఆస్తి వివరాలు, సోదరులు, అదనపు అర్హతలు)"
              className="min-h-11 font-bold" onChange={event => setCustom(custom.map(item => item.id === field.id ? { ...item, title: event.target.value } : item))} />
            <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0 text-destructive" aria-label={`కొత్త బాక్స్ ${index + 1} తీసేయండి`}
              onClick={() => setCustom(custom.filter(item => item.id !== field.id))}>
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
          <Label htmlFor={`${kind}-custom-body-${field.id}`} className="sr-only">కొత్త బాక్స్ {index + 1} వివరాలు</Label>
          <Textarea id={`${kind}-custom-body-${field.id}`} value={field.body} maxLength={800} rows={3} placeholder="వివరాలు ఇక్కడ రాయండి" className="leading-relaxed"
            onChange={event => setCustom(custom.map(item => item.id === field.id ? { ...item, body: event.target.value } : item))} />
        </div>)}
        <Button type="button" variant="secondary" className="h-auto min-h-12 whitespace-normal text-base font-bold" disabled={custom.length >= MAX_CUSTOM_FIELDS}
          onClick={() => setCustom([...custom, { id: crypto.randomUUID(), title: '', body: '' }])}>
          ➕ కొత్త వివరాలు / బాక్స్ యాడ్ చేయండి (Add Custom Field)
        </Button>
      </fieldset>
      <div className="grid grid-cols-2 gap-2">
        <Button type="submit" className="min-h-12"><Save aria-hidden="true" />సేవ్ చేయండి</Button>
        <Button type="button" variant="outline" className="min-h-12" disabled={!ready && !values['photo']}
          onClick={() => { if (window.confirm('ఈ బయోడేటా వివరాలన్నీ తీసేయాలా?')) onClear(); }}><Trash2 aria-hidden="true" />అన్నీ తీసేయండి</Button>
      </div>
    </form>

    <section aria-labelledby={`${kind}-preview`} className="flex flex-col gap-3 border-t pt-4">
      <h2 id={`${kind}-preview`} className="text-lg font-bold">ముందుగా చూడండి</h2>
      <div className="biodata-print overflow-hidden rounded-md border">
        <BiodataSheet ref={sheet} kind={kind} values={values} />
      </div>
      {!ready && <p className="text-sm text-muted-foreground">పైన వివరాలు నింపితే ఇక్కడ కనిపిస్తాయి.</p>}
      <div className="grid grid-cols-3 gap-2">
        <Button type="button" className="h-auto min-h-12 flex-col gap-1 text-xs" disabled={!ready || busy !== null} onClick={() => void download()}>
          {busy === 'pdf' ? <Loader2 className="animate-spin" /> : <Download aria-hidden="true" />}PDF డౌన్‌లోడ్
        </Button>
        <Button type="button" variant="outline" className="h-auto min-h-12 flex-col gap-1 text-xs" disabled={!ready} onClick={() => window.print()}>
          <Printer aria-hidden="true" />ప్రింట్
        </Button>
        <Button type="button" variant="secondary" className="h-auto min-h-12 flex-col gap-1 text-xs" disabled={!ready || busy !== null} onClick={() => void share()}>
          {busy === 'share' ? <Loader2 className="animate-spin" /> : <Share2 aria-hidden="true" />}వాట్సాప్ షేర్
        </Button>
      </div>
    </section>
  </div>;
}

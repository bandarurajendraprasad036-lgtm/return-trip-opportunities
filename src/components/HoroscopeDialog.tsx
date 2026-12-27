import { useEffect, useEffectEvent, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import { Loader2, MessageCircle, Plus, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { paymentDestination } from '@/lib/payment-destination';
import { DEFAULT_OFFER, indianMobile, useHoroscopeOffer } from '@/lib/horoscope-offer';
import { checkHoroscopeCode, submitHoroscope } from '@/lib/horoscope.functions';
import { EMPTY_PROFILE, horoscopeWhatsappUrl, loadHoroscopeProfile, openWhatsapp, profileReady, saveHoroscopeProfile, type HoroscopeProfile } from '@/lib/horoscope-profile';
import { RASHI_NAMES } from '@/lib/panchang';
import { useLanguage } from '@/lib/language';

type Step = 'saved' | 'pay' | 'details' | 'edit' | 'opening';
type Access = { kind: 'free'; code: string } | { kind: 'screenshot'; image: string | null };

const MAX_SIDE = 1600;

/** Phone screenshots can be several MB; a 1600px JPEG keeps every detail of a payment receipt well under 4MB. */
async function shrinkImage(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}

/** The red "AI తో జాతకం చెప్పించుకోండి" box on the bell's right shoulder. */
export function HoroscopeButton() {
  const [open, setOpen] = useState(false);
  return <>
    <Button type="button" variant="destructive" onClick={() => setOpen(true)}
      aria-label="AI తో జాతకం చెప్పించుకోండి"
      className="horoscope-glow h-auto min-h-12 max-w-full gap-1.5 whitespace-normal rounded-full border-2 border-gold px-2.5 py-1.5 text-left text-xs font-extrabold leading-tight">
      <Sparkles className="size-4 shrink-0" aria-hidden="true" />
      <span className="flex flex-col"><span>AI తో జాతకం</span><span>చెప్పించుకోండి</span></span>
    </Button>
    {open && <HoroscopeDialog open={open} onOpenChange={setOpen} />}
  </>;
}

function HoroscopeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { data: offer = DEFAULT_OFFER } = useHoroscopeOffer();
  const [outside, setOutside] = useState(() => new URLSearchParams(window.location.search).get('offer') === '20');
  const [profile, setProfile] = useState<HoroscopeProfile>(() => loadHoroscopeProfile());
  // Unlocked once on this phone: straight to WhatsApp with the saved details, no password again.
  const [step, setStep] = useState<Step>(() => (profileReady(loadHoroscopeProfile()) ? 'saved' : 'pay'));
  const [access, setAccess] = useState<Access | null>(null);
  const [whatsappUrl, setWhatsappUrl] = useState('');
  const price = outside ? offer.outside : offer.local;

  const keep = (next: HoroscopeProfile) => { saveHoroscopeProfile(next); setProfile(next); };

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="flex max-h-[92svh] max-w-[calc(100%-1.5rem)] flex-col gap-4 overflow-y-auto overscroll-contain p-4 sm:max-w-md">
      <DialogTitle className="text-xl text-gold">AI తో జాతకం చెప్పించుకోండి</DialogTitle>
      <DialogDescription className="sr-only">చెల్లింపు లేదా పాస్‌వర్డ్, తర్వాత మీ వివరాలు, తర్వాత వాట్సాప్</DialogDescription>
      {step === 'saved' && <SavedStep profile={profile} onEdit={() => setStep('edit')}
        onOpened={url => { setWhatsappUrl(url); setStep('opening'); }} />}
      {step === 'pay' && <PayStep price={price} outsidePrice={offer.outside} outside={outside} qr={offer.qr} onOutside={() => setOutside(true)}
        onDone={next => { setAccess(next); setStep('details'); }} />}
      {step === 'details' && access && <DetailsStep initial={profile} access={access} price={price} local={offer.local} outside={outside}
        onSent={(next, url) => { keep(next); setWhatsappUrl(url); setStep('opening'); }} />}
      {step === 'edit' && <DetailsStep initial={profile} price={price} local={offer.local} outside={outside}
        onSent={next => { keep(next); setStep('saved'); toast.success('వివరాలు మార్చబడ్డాయి'); }} />}
      {step === 'opening' && <OpeningStep url={whatsappUrl || horoscopeWhatsappUrl(profile)} />}
    </DialogContent>
  </Dialog>;
}

function SavedStep({ profile, onEdit, onOpened }: { profile: HoroscopeProfile; onEdit: () => void; onOpened: (url: string) => void }) {
  const rows: [string, string][] = [
    ['పేరు', profile.name],
    ['పుట్టిన తేదీ', profile.dob.split('-').reverse().join('-')],
    ['పుట్టిన సమయం', profile.time || '-'],
    ['ఊరు / రాశి', [profile.place, profile.rashi].filter(Boolean).join(' / ') || '-'],
    ['మొబైల్', profile.phone],
    ...(profile.question.trim() ? [['మీ ప్రశ్న', profile.question] as [string, string]] : []),
  ];
  const send = () => {
    const url = horoscopeWhatsappUrl(profile);
    openWhatsapp(url);
    onOpened(url);
  };
  return <div className="flex flex-col gap-4">
    <p className="rounded-md bg-muted px-3 py-2 text-center text-sm font-bold">మీ వివరాలు ఈ మొబైల్‌లో సేవ్ అయ్యాయి</p>
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 rounded-lg border border-gold p-3 text-sm leading-relaxed">
      {rows.map(([label, value]) => <div key={label} className="contents">
        <dt className="font-bold text-muted-foreground">{label}</dt>
        <dd className="whitespace-pre-line break-words font-semibold">{value}</dd>
      </div>)}
    </dl>
    <Button type="button" className="h-auto min-h-14 whitespace-normal bg-success text-base font-extrabold text-success-foreground hover:bg-success/90" onClick={send}>
      🟢 WhatsApp లో జాతకం పొందండి
    </Button>
    <Button type="button" variant="outline" className="h-auto min-h-12 whitespace-normal text-base font-bold" onClick={onEdit}>
      ✏️ వివరాలు మార్చుకోండి (Edit)
    </Button>
  </div>;
}

function PayStep({ price, outsidePrice, outside, qr, onOutside, onDone }: {
  price: number; outsidePrice: number; outside: boolean; qr: string; onOutside: () => void; onDone: (access: Access) => void;
}) {
  const unlock = useEffectEvent((typed: string) => onDone({ kind: 'free', code: typed }));
  const [generated, setGenerated] = useState('');
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [reading, setReading] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (qr) return;
    let active = true;
    QRCode.toDataURL(paymentDestination(price), { width: 480, margin: 3 }).then(url => { if (active) setGenerated(url); }, () => {});
    return () => { active = false; };
  }, [qr, price]);

  // Checked on the server the moment a password-length word is typed (case and spaces ignored), so it opens at once.
  useEffect(() => {
    const typed = code.replace(/\s+/g, '');
    if (typed.length < 8 || typed.length > 12) return;
    let active = true;
    setChecking(true);
    checkHoroscopeCode({ data: { code: typed } })
      .then(result => { if (active && result.free) unlock(typed); })
      .catch(() => {})
      .finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, [code]);

  const pick = async (chosen: File | undefined) => {
    if (!chosen) return;
    if (!chosen.type.startsWith('image/')) { toast.error('స్క్రీన్‌షాట్ ఫోటో మాత్రమే జత చేయండి'); return; }
    setReading(true);
    try { onDone({ kind: 'screenshot', image: await shrinkImage(chosen) }); }
    catch { toast.error('ఫోటో తెరవలేకపోయాం. మరో స్క్రీన్‌షాట్ ప్రయత్నించండి'); }
    finally { setReading(false); }
  };

  return <div className="flex flex-col gap-4">
    <p className="text-center text-3xl font-extrabold text-gold">₹{price}/-</p>
    <div className="mx-auto w-full max-w-56 rounded-xl border bg-scanner-paper p-2">
      {qr || generated ? <img src={qr || generated} alt={`₹${price} చెల్లింపు QR స్కానర్`} className="h-auto w-full object-contain" />
        : <div className="aspect-square w-full" role="status" aria-label="స్కానర్ వస్తోంది" />}
    </div>
    {!outside && <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" onClick={onOutside}>
      పాస్‌వర్డ్ లేదు - బయటి వాళ్ల స్పెషల్ ఆఫర్ ₹{outsidePrice}
    </Button>}
    <p className="text-pretty text-sm leading-relaxed">మరో మొబైల్‌తో ఈ QR స్కాన్ చేసి చెల్లించండి, ఆ తర్వాత కింది + (ప్లస్) సింబల్ నొక్కి పేమెంట్ స్క్రీన్‌షాట్ అప్‌లోడ్ చేయండి (లేదా వాట్సాప్‌లో స్క్రీన్‌షాట్ పంపండి).</p>
    <div className="flex flex-col items-center gap-2 rounded-lg border border-primary p-3">
      <input ref={file} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={event => void pick(event.target.files?.[0])} />
      <Button type="button" size="icon" className="size-16" aria-label="పేమెంట్ స్క్రీన్‌షాట్ అప్‌లోడ్ చేయండి" disabled={reading} onClick={() => file.current?.click()}>
        {reading ? <Loader2 className="size-8 animate-spin" /> : <Plus className="size-9" />}
      </Button>
      <Button type="button" variant="link" className="h-auto min-h-11 whitespace-normal text-sm" onClick={() => onDone({ kind: 'screenshot', image: null })}>
        వాట్సాప్‌లో స్క్రీన్‌షాట్ పంపుతాను · ముందుకు వెళ్ళండి
      </Button>
    </div>
    <div className="flex flex-col gap-2 rounded-lg border border-gold p-3">
      <Label htmlFor="horoscope-code" className="text-pretty text-sm font-bold leading-relaxed">🤫 సీక్రెట్ పాస్‌వర్డ్ ఎంటర్ చేస్తే పూర్తిగా ఉచితం:</Label>
      <div className="relative">
        <Input id="horoscope-code" value={code} onChange={event => setCode(event.target.value)} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={20} className="min-h-11 pr-10" />
        {checking && <Loader2 className="absolute right-3 top-3 size-5 animate-spin text-muted-foreground" aria-label="చూస్తున్నాం" />}
      </div>
    </div>
  </div>;
}

/**
 * First time (`access` given): saves the request on the server, then opens WhatsApp with every detail typed in.
 * Editing (`access` absent): only updates the details kept on this phone; the next WhatsApp message carries them.
 */
function DetailsStep({ initial, access, price, local, outside, onSent }: {
  initial: HoroscopeProfile; access?: Access; price: number; local: number; outside: boolean; onSent: (profile: HoroscopeProfile, url: string) => void;
}) {
  const language = useLanguage();
  const [form, setForm] = useState<HoroscopeProfile>({ ...EMPTY_PROFILE, ...initial });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key: keyof Omit<HoroscopeProfile, 'unlocked'>) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm(f => ({ ...f, [key]: event.target.value }));
  const today = new Date().toISOString().slice(0, 10);

  const send = async () => {
    if (busy) return;
    if (!form.name.trim()) { setError('మీ పేరు రాయండి'); return; }
    if (!form.dob) { setError('పుట్టిన తేదీ ఇవ్వండి'); return; }
    const phone = indianMobile(form.phone);
    if (!phone) { setError('6, 7, 8 లేదా 9 తో మొదలయ్యే 10 అంకెల వాట్సాప్ నంబర్ ఇవ్వండి'); return; }
    setError('');
    const next: HoroscopeProfile = { ...form, phone, name: form.name.trim(), place: form.place.trim(), question: form.question.trim(), unlocked: true };
    const url = horoscopeWhatsappUrl(next);
    if (!access) { onSent(next, url); return; }
    setBusy(true);
    // Opened inside the tap so the browser allows it; it is pointed at WhatsApp once the request is saved.
    const pending = window.open('', '_blank');
    try {
      await submitHoroscope({ data: {
        name: next.name, birthDate: next.dob, birthTime: next.time, birthPlace: next.place, rashi: next.rashi, phone,
        question: next.question, language, offer: outside ? 'outside' : 'local',
        ...(access.kind === 'free' ? { code: access.code } : access.image ? { screenshot: access.image } : {}),
      } });
    } catch (failure) {
      pending?.close();
      setBusy(false);
      setError(failure instanceof Error ? failure.message : 'వివరాలు నమోదు కాలేదు. మళ్ళీ ప్రయత్నించండి');
      return;
    }
    openWhatsapp(url, pending);
    onSent(next, url);
  };

  return <form className="flex flex-col gap-3" onSubmit={event => { event.preventDefault(); void send(); }}>
    {access && <p className="rounded-md bg-muted px-3 py-2 text-center text-sm font-bold">
      {access.kind === 'free'
        ? <><s className="text-muted-foreground">₹{local}</s> ₹0 ఉచితం</>
        : <>₹{price} · స్క్రీన్‌షాట్ ఓకే అయింది</>}
    </p>}
    <div className="flex flex-col gap-1.5"><Label htmlFor="h-name">మీ పేరు</Label><Input id="h-name" value={form.name} onChange={set('name')} maxLength={80} autoComplete="name" className="min-h-11" required /></div>
    <div className="grid grid-cols-2 gap-2">
      <div className="flex flex-col gap-1.5"><Label htmlFor="h-date">పుట్టిన తేదీ</Label><Input id="h-date" type="date" value={form.dob} onChange={set('dob')} min="1900-01-01" max={today} className="min-h-11" required /></div>
      <div className="flex flex-col gap-1.5"><Label htmlFor="h-time">పుట్టిన సమయం (తెలిస్తే)</Label><Input id="h-time" type="time" value={form.time} onChange={set('time')} className="min-h-11" /></div>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <div className="flex flex-col gap-1.5"><Label htmlFor="h-place">పుట్టిన ఊరు</Label><Input id="h-place" value={form.place} onChange={set('place')} maxLength={80} className="min-h-11" /></div>
      <div className="flex flex-col gap-1.5"><Label htmlFor="h-rashi">రాశి (తెలిస్తే)</Label>
        <select id="h-rashi" value={form.rashi} onChange={set('rashi')} className="min-h-11 rounded-md border border-input bg-background px-2 text-sm">
          <option value="">తెలియదు</option>
          {RASHI_NAMES.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      </div>
    </div>
    <div className="flex flex-col gap-1.5"><Label htmlFor="h-phone">10 అంకెల వాట్సాప్ మొబైల్ నంబర్</Label><Input id="h-phone" type="tel" inputMode="numeric" value={form.phone} onChange={set('phone')} maxLength={14} autoComplete="tel-national" className="min-h-11" required /></div>
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="h-question" className="text-pretty leading-relaxed">మీ ప్రత్యేక ప్రశ్న / సందేహం (ఉదా: పెళ్లి, ఉద్యోగం, వ్యాపారం గురించి)</Label>
      <Textarea id="h-question" value={form.question} onChange={set('question')} maxLength={500} rows={3} className="leading-relaxed" />
    </div>
    {error && <p role="alert" className="text-sm font-bold text-destructive">{error}</p>}
    {access
      ? <Button type="submit" disabled={busy} className="h-auto min-h-14 whitespace-normal bg-success text-base font-extrabold text-success-foreground hover:bg-success/90">
          {busy ? <Loader2 className="animate-spin" /> : null}🟢 WhatsApp లో జాతకం పొందండి
        </Button>
      : <Button type="submit" className="min-h-12 text-base font-bold">వివరాలు సేవ్ చేయండి</Button>}
    {access && <p className="text-pretty rounded-md border border-gold px-3 py-2 text-sm font-bold leading-relaxed">💬 WhatsApp తెరుచుకోగానే మీ వివరాలన్నీ మెసేజ్ బాక్స్‌లో వస్తాయి — అక్కడ Send (➤) నొక్కితే చాలు, మీ జాతకం వస్తుంది!</p>}
  </form>;
}

function OpeningStep({ url }: { url: string }) {
  return <div className="flex flex-col items-center gap-4 py-4 text-center">
    <MessageCircle className="size-12 text-primary" aria-hidden="true" />
    <p role="status" className="text-pretty text-lg font-bold leading-relaxed">💬 మీ వాట్సాప్ చాట్ ఓపెన్ అవుతోంది... అక్కడ మీ వివరాలతో వచ్చిన మెసేజ్‌ను Send (➤) చేయండి!</p>
    <Button asChild className="min-h-12 w-full text-base">
      <a href={url} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />WhatsApp తెరవండి</a>
    </Button>
  </div>;
}

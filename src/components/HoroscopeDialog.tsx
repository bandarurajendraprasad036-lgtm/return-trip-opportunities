import { useEffect, useEffectEvent, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import { Bell, Loader2, MessageCircle, Plus, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { paymentDestination } from '@/lib/payment-destination';
import { DEFAULT_OFFER, HOROSCOPE_WHATSAPP, indianMobile, useHoroscopeOffer } from '@/lib/horoscope-offer';
import { checkHoroscopeCode, submitHoroscope } from '@/lib/horoscope.functions';
import { RASHI_NAMES } from '@/lib/panchang';
import { enablePush, deviceSound, pushDeviceId } from '@/lib/firebase-push';
import { registerPushDevice } from '@/lib/push-client';
import { useLanguage } from '@/lib/language';
import { useMe } from '@/lib/session';

type Step = 'pay' | 'details' | 'opening';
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
  const [step, setStep] = useState<Step>('pay');
  const [access, setAccess] = useState<Access | null>(null);
  const price = outside ? offer.outside : offer.local;

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="flex max-h-[92svh] max-w-[calc(100%-1.5rem)] flex-col gap-4 overflow-y-auto overscroll-contain p-4 sm:max-w-md">
      <DialogTitle className="text-xl text-gold">AI తో జాతకం చెప్పించుకోండి</DialogTitle>
      <DialogDescription className="sr-only">చెల్లింపు లేదా పాస్‌వర్డ్, తర్వాత మీ వివరాలు, తర్వాత వాట్సాప్</DialogDescription>
      {step === 'pay' && <PayStep price={price} outsidePrice={offer.outside} outside={outside} qr={offer.qr} onOutside={() => setOutside(true)}
        onDone={next => { setAccess(next); setStep('details'); }} />}
      {step === 'details' && access && <DetailsStep access={access} price={price} local={offer.local} outside={outside} onSent={() => setStep('opening')} />}
      {step === 'opening' && <OpeningStep />}
    </DialogContent>
  </Dialog>;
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

  // Checked on the server the moment a password-length word is typed, so the right one opens at once.
  useEffect(() => {
    const typed = code.replace(/\s+/g, '');
    if (typed.length < 8 || typed.length > 10) return;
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
      <Label htmlFor="horoscope-code" className="text-pretty text-sm font-bold leading-relaxed">🤫 మన మంచిర్యాల వాళ్లకు స్పెషల్ ఆఫర్! సీక్రెట్ పాస్‌వర్డ్ ఎంటర్ చేస్తే పూర్తిగా ఉచితం:</Label>
      <div className="relative">
        <Input id="horoscope-code" value={code} onChange={event => setCode(event.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} className="min-h-11 pr-10" />
        {checking && <Loader2 className="absolute right-3 top-3 size-5 animate-spin text-muted-foreground" aria-label="చూస్తున్నాం" />}
      </div>
    </div>
  </div>;
}

function DetailsStep({ access, price, local, outside, onSent }: { access: Access; price: number; local: number; outside: boolean; onSent: () => void }) {
  const language = useLanguage();
  const { data: me } = useMe();
  const [form, setForm] = useState({ name: '', birthDate: '', birthTime: '', birthPlace: '', rashi: '', phone: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm(f => ({ ...f, [key]: event.target.value }));
  const today = new Date().toISOString().slice(0, 10);

  const ring = async () => {
    if (busy) return;
    if (!form.name.trim()) { setError('మీ పేరు రాయండి'); return; }
    if (!form.birthDate) { setError('పుట్టిన తేదీ ఇవ్వండి'); return; }
    if (!indianMobile(form.phone)) { setError('6, 7, 8 లేదా 9 తో మొదలయ్యే 10 అంకెల వాట్సాప్ నంబర్ ఇవ్వండి'); return; }
    setError('');
    setBusy(true);
    // Permission must start inside the tap itself; the request is saved meanwhile.
    const push = enablePush();
    try {
      await submitHoroscope({ data: {
        ...form, language, offer: outside ? 'outside' : 'local',
        ...(access.kind === 'free' ? { code: access.code } : access.image ? { screenshot: access.image } : {}),
      } });
    } catch (failure) {
      setBusy(false);
      setError(failure instanceof Error ? failure.message : 'వివరాలు నమోదు కాలేదు. మళ్ళీ ప్రయత్నించండి');
      return;
    }
    const result = await push;
    if (result.status === 'registered' && result.token && me) {
      await registerPushDevice({ data: { id: pushDeviceId(), token: result.token, sound: deviceSound() } }).catch(() => undefined);
    }
    onSent();
    if (result.status === 'registered') window.setTimeout(() => window.location.assign(HOROSCOPE_WHATSAPP), 1200);
  };

  return <form className="flex flex-col gap-3" onSubmit={event => { event.preventDefault(); void ring(); }}>
    <p className="rounded-md bg-muted px-3 py-2 text-center text-sm font-bold">
      {access.kind === 'free'
        ? <><s className="text-muted-foreground">₹{local}</s> ₹0 ఉచితం</>
        : <>₹{price} · స్క్రీన్‌షాట్ ఓకే అయింది</>}
    </p>
    <div className="flex flex-col gap-1.5"><Label htmlFor="h-name">మీ పేరు</Label><Input id="h-name" value={form.name} onChange={set('name')} maxLength={80} autoComplete="name" className="min-h-11" required /></div>
    <div className="grid grid-cols-2 gap-2">
      <div className="flex flex-col gap-1.5"><Label htmlFor="h-date">పుట్టిన తేదీ</Label><Input id="h-date" type="date" value={form.birthDate} onChange={set('birthDate')} min="1900-01-01" max={today} className="min-h-11" required /></div>
      <div className="flex flex-col gap-1.5"><Label htmlFor="h-time">పుట్టిన సమయం (తెలిస్తే)</Label><Input id="h-time" type="time" value={form.birthTime} onChange={set('birthTime')} className="min-h-11" /></div>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <div className="flex flex-col gap-1.5"><Label htmlFor="h-place">పుట్టిన ఊరు</Label><Input id="h-place" value={form.birthPlace} onChange={set('birthPlace')} maxLength={80} className="min-h-11" /></div>
      <div className="flex flex-col gap-1.5"><Label htmlFor="h-rashi">రాశి (తెలిస్తే)</Label>
        <select id="h-rashi" value={form.rashi} onChange={set('rashi')} className="min-h-11 rounded-md border border-input bg-background px-2 text-sm">
          <option value="">తెలియదు</option>
          {RASHI_NAMES.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      </div>
    </div>
    <div className="flex flex-col gap-1.5"><Label htmlFor="h-phone">10 అంకెల వాట్సాప్ మొబైల్ నంబర్</Label><Input id="h-phone" type="tel" inputMode="numeric" value={form.phone} onChange={set('phone')} maxLength={14} autoComplete="tel-national" className="min-h-11" required /></div>
    {error && <p role="alert" className="text-sm font-bold text-destructive">{error}</p>}
    <Button type="submit" size="icon" disabled={busy} aria-label="బెల్ నొక్కండి · జాతకం వాట్సాప్‌కు పంపండి" className="mx-auto size-20 rounded-full border-4 border-gold bg-royal text-gold hover:bg-royal">
      {busy ? <Loader2 className="size-9 animate-spin" /> : <Bell className="size-10" />}
    </Button>
    <p className="text-pretty rounded-md border border-gold px-3 py-2 text-sm font-bold leading-relaxed">🔔 గమనిక: పైన ఉన్న బెల్ సింబల్ టచ్ చేయగానే మీ స్క్రీన్ పై &apos;Allow&apos; ఆప్షన్ వస్తుంది. మీరు ఆ &apos;Allow&apos; ఆప్షన్ టచ్ చేస్తేనే — మీ పూర్తి జాతకం వివరాలు ఆటోమేటిక్‌గా మీ WhatsApp కు చేరుతాయి!</p>
  </form>;
}

function OpeningStep() {
  return <div className="flex flex-col items-center gap-4 py-4 text-center">
    <MessageCircle className="size-12 text-primary" aria-hidden="true" />
    <p role="status" className="text-pretty text-lg font-bold leading-relaxed">💬 మీ వాట్సాప్ చాట్ ఓపెన్ అవుతోంది... అక్కడ &apos;Hi&apos; అని మెసేజ్ (కామెంట్) పంపండి!</p>
    <Button asChild className="min-h-12 w-full text-base">
      <a href={HOROSCOPE_WHATSAPP} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />WhatsApp తెరవండి</a>
    </Button>
  </div>;
}

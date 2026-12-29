import { useEffect, useEffectEvent, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, MessageCircle, Sparkles, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { PaymentBox } from '@/components/horoscope/PaymentBox';
import { HoroscopeReportView } from '@/components/horoscope/HoroscopeReportView';
import { MembershipCard } from '@/components/horoscope/MembershipCard';
import { BellGate, needsBellGate } from '@/components/horoscope/BellGate';
import { useMe } from '@/lib/session';
import { DEFAULT_OFFER, indianMobile, reportPrice, useHoroscopeOffer } from '@/lib/horoscope-offer';
import { checkHoroscopeCode, getHoroscopeReport, submitHoroscope, type HoroscopeView } from '@/lib/horoscope.functions';
import { jathakamShareText, ownWhatsappLink } from '@/lib/rashi-search';
import { EMPTY_PROFILE, OPEN_HOROSCOPE_EVENT, loadHoroscopeProfile, openWhatsapp, profileReady, saveHoroscopeProfile, savedReport, type HoroscopeProfile } from '@/lib/horoscope-profile';
import { RASHI_NAMES } from '@/lib/panchang';
import { useLanguage } from '@/lib/language';

type Step = 'saved' | 'details' | 'generating' | 'report';
type Access = { kind: 'free'; code: string } | { kind: 'screenshot'; image: string };

/** The red "AI తో జాతకం చెప్పించుకోండి" box on the bell's right shoulder. */
export function HoroscopeButton() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_HOROSCOPE_EVENT, show);
    return () => window.removeEventListener(OPEN_HOROSCOPE_EVENT, show);
  }, []);
  return <>
    <Button type="button" variant="destructive" onClick={() => setOpen(true)}
      aria-label="AI తో జాతకం చెప్పించుకోండి"
      className="horoscope-glow h-auto min-h-12 max-w-full gap-1.5 whitespace-normal rounded-full border-2 border-gold px-2.5 py-1.5 text-left text-xs font-extrabold leading-tight">
      <Sparkles className="size-4 shrink-0" aria-hidden="true" />
      <span className="flex flex-col"><span>AI తో జాతకం</span><span>చెప్పించుకోండి</span></span>
    </Button>
    {/* Mounted only while open, so closing with X always starts the next visit from a clean form. */}
    {open && <HoroscopeDialog onOpenChange={setOpen} />}
  </>;
}

function HoroscopeDialog({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const { data: offer = DEFAULT_OFFER } = useHoroscopeOffer();
  const [profile, setProfile] = useState<HoroscopeProfile>(() => loadHoroscopeProfile());
  const [step, setStep] = useState<Step>(() => (profileReady(loadHoroscopeProfile()) ? 'saved' : 'details'));
  const [form, setForm] = useState<HoroscopeProfile>(profile);
  const [access, setAccess] = useState<Access | null>(null);
  const [view, setView] = useState<HoroscopeView | null>(null);
  const price = reportPrice(offer);
  const { data: me, isPending: meLoading } = useMe();
  const [bellDone, setBellDone] = useState(false);
  // Everyone who comes for jathakam rings the bell first (Allow + login), so notifications keep reaching them.
  const gate = !bellDone && (meLoading || needsBellGate(!!me));

  const keep = (next: HoroscopeProfile) => { saveHoroscopeProfile(next); setProfile(next); };
  const showReport = (next: HoroscopeView) => { setView(next); setStep('report'); };

  const openSaved = async () => {
    const saved = savedReport(profile);
    if (!saved) return;
    setStep('generating');
    try { showReport(await getHoroscopeReport({ data: saved })); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'జాతకం తెరవలేకపోయాం'); setStep('saved'); }
  };

  return <Dialog open onOpenChange={onOpenChange}>
    <DialogContent className="flex max-h-[92svh] max-w-[calc(100%-1.5rem)] flex-col gap-4 overflow-y-auto overscroll-contain p-4 sm:max-w-lg">
      <DialogTitle className="text-xl text-gold">AI తో జాతకం చెప్పించుకోండి</DialogTitle>
      <DialogDescription className="text-pretty text-sm leading-relaxed">
        {price > 0 ? `2027 సాధారణ జాతకం ₹${price}` : '2027 సాధారణ జాతకం అందరికీ 100% ఉచితం'} · మీ వివరాలు ఇవ్వగానే ఇక్కడే మరియు మీ WhatsApp కు వస్తుంది.
      </DialogDescription>
      <p className="text-pretty rounded-md border border-gold/40 px-3 py-2 text-xs leading-relaxed text-foreground">
        గణనలు: దృక్ సిద్ధాంతం (Drik Siddhanta) · లాహిరి (చిత్రపక్ష) అయనాంశం · బృహత్ పరాశర హోరా శాస్త్రం (BPHS) ప్రకారం మాత్రమే.
      </p>
      {gate && (meLoading
        ? <p role="status" className="flex items-center justify-center gap-2 py-6"><Loader2 className="size-6 animate-spin text-gold" aria-hidden="true" />వస్తోంది…</p>
        : <BellGate onDone={() => setBellDone(true)} />)}
      {!gate && <>
      {step !== 'generating' && step !== 'saved' && <MembershipCard defaultPhone={profile.phone} />}
      {step === 'saved' && <SavedStep profile={profile} hasReport={!!savedReport(profile)} onOpenReport={() => void openSaved()}
        onEdit={() => { setForm(profile); setAccess(null); setStep('details'); }}
        onSomeoneElse={() => { setForm({ ...EMPTY_PROFILE, phone: profile.phone }); setAccess(null); setStep('details'); }} />}
      {step === 'details' && price > 0 && !access && <PayStep price={price} onDone={setAccess} />}
      {step === 'details' && (price === 0 || access) && <DetailsStep initial={form} access={access} price={price}
        onStart={() => setStep('generating')} onError={() => setStep('details')}
        onDone={(next, report) => { keep({ ...next, reportId: report.id, reportKey: report.key }); setAccess(null); showReport(report); }} />}
      {step === 'generating' && <div role="status" className="flex flex-col items-center gap-3 py-8 text-center">
        <Loader2 className="size-10 animate-spin text-gold" aria-hidden="true" />
        <p className="text-pretty text-lg font-bold leading-relaxed">మీ 2027 జాతకం తయారవుతోంది… (సుమారు 20 సెకన్లు)</p>
      </div>}
      {step === 'report' && view && <>
        <HoroscopeReportView view={view} onChange={setView} />
        <Button asChild className="h-auto min-h-12 whitespace-normal bg-success font-extrabold text-success-foreground hover:bg-success/90">
          <a href={ownWhatsappLink(jathakamShareText(view.name, view.report ?? ''))} target="_blank" rel="noopener noreferrer">
            <MessageCircle aria-hidden="true" />పూర్తి జాతకం WhatsApp లో పంపండి / షేర్ చేయండి
          </a>
        </Button>
      </>}
      </>}
    </DialogContent>
  </Dialog>;
}

/** A returning member: the ₹ yearly membership QR guide (+ screenshot unlocks at once), then their report's buttons. */
function SavedStep({ profile, hasReport, onOpenReport, onEdit, onSomeoneElse }: {
  profile: HoroscopeProfile; hasReport: boolean; onOpenReport: () => void; onEdit: () => void; onSomeoneElse: () => void;
}) {
  const [sharing, setSharing] = useState(false);
  // Opened before the report loads, inside the tap, so phones do not block it as a pop-up.
  const shareOnWhatsapp = async () => {
    const saved = savedReport(profile);
    if (!saved) return;
    const pending = window.open('about:blank', '_blank');
    setSharing(true);
    try {
      const report = await getHoroscopeReport({ data: saved });
      openWhatsapp(ownWhatsappLink(jathakamShareText(report.name, report.report ?? '')), pending);
    } catch (error) {
      pending?.close();
      toast.error(error instanceof Error ? error.message : 'జాతకం తెరవలేకపోయాం');
    } finally { setSharing(false); }
  };
  return <div className="flex flex-col gap-3">
    <MembershipCard defaultPhone={profile.phone} startJoin />
    {hasReport && <Button type="button" className="h-auto min-h-14 whitespace-normal text-base font-extrabold" onClick={onOpenReport}>
      <Sparkles aria-hidden="true" />నా 2027 జాతకం చూడండి
    </Button>}
    {hasReport && <Button type="button" disabled={sharing} className="h-auto min-h-12 whitespace-normal bg-success text-base font-extrabold text-success-foreground hover:bg-success/90"
      onClick={() => void shareOnWhatsapp()}>
      {sharing ? <Loader2 className="animate-spin" aria-hidden="true" /> : <MessageCircle aria-hidden="true" />}నా జాతకం WhatsApp లో పంపండి / షేర్ చేయండి
    </Button>}
    <Button type="button" variant="outline" className="h-auto min-h-12 whitespace-normal text-base font-bold" onClick={onEdit}>
      వివరాలు మార్చి కొత్త జాతకం (Edit)
    </Button>
    <Button type="button" variant="outline" className="h-auto min-h-12 whitespace-normal text-base font-bold" onClick={onSomeoneElse}>
      <UserPlus aria-hidden="true" />వేరే వారి జాతకం
    </Button>
  </div>;
}

/** Only while the admin's Payment Mode is ON: the ₹ report (dynamic QR) or the secret password. */
function PayStep({ price, onDone }: { price: number; onDone: (access: Access) => void }) {
  const unlock = useEffectEvent((typed: string) => onDone({ kind: 'free', code: typed }));
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);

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

  return <div className="flex flex-col gap-4">
    <PaymentBox amount={price} title="2027 సాధారణ జాతకం" onScreenshot={image => onDone({ kind: 'screenshot', image })} />
    <div className="flex flex-col gap-2 rounded-lg border border-gold p-3">
      <Label htmlFor="horoscope-code" className="text-pretty text-sm font-bold leading-relaxed">సీక్రెట్ పాస్‌వర్డ్ ఉంటే సాధారణ జాతకం ఉచితం:</Label>
      <div className="relative">
        <Input id="horoscope-code" value={code} onChange={event => setCode(event.target.value)} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={20} className="min-h-11 pr-10" />
        {checking && <Loader2 className="absolute right-3 top-3 size-5 animate-spin text-muted-foreground" aria-label="చూస్తున్నాం" />}
      </div>
      <p className="text-xs text-muted-foreground">గ్రహ దోషాలు & పరిహారాలు, ప్రత్యేక ప్రశ్నలు పాస్‌వర్డ్‌తో రావు.</p>
    </div>
  </div>;
}

/** Writes the report on the server and shows it; the same details go into the WhatsApp message for the chat copy. */
function DetailsStep({ initial, access, price, onStart, onError, onDone }: {
  initial: HoroscopeProfile; access: Access | null; price: number;
  onStart: () => void; onError: () => void; onDone: (profile: HoroscopeProfile, report: HoroscopeView) => void;
}) {
  const language = useLanguage();
  const [form, setForm] = useState<HoroscopeProfile>({ ...EMPTY_PROFILE, ...initial });
  const [error, setError] = useState('');
  const set = (key: keyof Omit<HoroscopeProfile, 'unlocked' | 'reportId' | 'reportKey'>) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm(f => ({ ...f, [key]: event.target.value }));
  const today = new Date().toISOString().slice(0, 10);

  const send = async () => {
    if (!form.name.trim()) { setError('మీ పేరు రాయండి'); return; }
    if (!form.dob) { setError('పుట్టిన తేదీ ఇవ్వండి'); return; }
    const phone = indianMobile(form.phone);
    if (!phone) { setError('6, 7, 8 లేదా 9 తో మొదలయ్యే 10 అంకెల వాట్సాప్ నంబర్ ఇవ్వండి'); return; }
    setError('');
    const next: HoroscopeProfile = { ...form, phone, name: form.name.trim(), place: form.place.trim(), question: form.question.trim(), unlocked: true, reportId: undefined, reportKey: undefined };
    onStart();
    try {
      const report = await submitHoroscope({ data: {
        name: next.name, birthDate: next.dob, birthTime: next.time, birthPlace: next.place, rashi: next.rashi, phone, question: next.question, language,
        ...(access?.kind === 'free' ? { code: access.code } : access?.kind === 'screenshot' ? { screenshot: access.image } : {}),
      } });
      onDone(next, report);
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : 'వివరాలు నమోదు కాలేదు. మళ్ళీ ప్రయత్నించండి');
      onError();
    }
  };

  return <form className="flex flex-col gap-3" onSubmit={event => { event.preventDefault(); void send(); }}>
    {access && <p className="rounded-md bg-muted px-3 py-2 text-center text-sm font-bold">
      {access.kind === 'free' ? <><s className="text-muted-foreground">₹{price}</s> ₹0 ఉచితం</> : <>₹{price} · స్క్రీన్‌షాట్ ఓకే అయింది</>}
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
      <Label htmlFor="h-question" className="text-pretty leading-relaxed">మీ ప్రత్యేక ప్రశ్న (ఐచ్ఛికం · ప్రశ్నల ప్యాక్‌తో సమాధానం)</Label>
      <Textarea id="h-question" value={form.question} onChange={set('question')} maxLength={500} rows={2} placeholder="ఉదా: పెళ్లి, ఉద్యోగం, వ్యాపారం గురించి" className="leading-relaxed" />
    </div>
    {error && <p role="alert" className="text-sm font-bold text-destructive">{error}</p>}
    <Button type="submit" className="h-auto min-h-14 whitespace-normal text-base font-extrabold">
      <Sparkles aria-hidden="true" />నా 2027 జాతకం చూపించండి
    </Button>
  </form>;
}

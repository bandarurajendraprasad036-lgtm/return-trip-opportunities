import { useEffect, useEffectEvent, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Sparkles, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { PaymentBox } from '@/components/horoscope/PaymentBox';
import { HoroscopeReportView } from '@/components/horoscope/HoroscopeReportView';
import { MembershipCard } from '@/components/horoscope/MembershipCard';
import { ProfileRequired } from '@/components/ProfileRequiredNotice';
import { GurujiHeader } from '@/components/horoscope/GurujiHeader';
import { useGurujiText } from '@/components/horoscope/guruji-text';
import { DEFAULT_OFFER, indianMobile, reportPrice, useHoroscopeOffer } from '@/lib/horoscope-offer';
import { checkHoroscopeCode, getHoroscopeReport, submitHoroscope, type HoroscopeView } from '@/lib/horoscope.functions';
import { EMPTY_PROFILE, OPEN_HOROSCOPE_EVENT, loadHoroscopeProfile, profileReady, saveHoroscopeProfile, savedReport, type HoroscopeProfile } from '@/lib/horoscope-profile';
import { useJathakamDone } from '@/lib/use-jathakam-done';
import { useLanguage } from '@/lib/language';

type Step = 'saved' | 'details' | 'generating' | 'report';
type Access = { kind: 'free'; code: string } | { kind: 'screenshot'; image: string };

/**
 * The red "AI తో జాతకం చెప్పించుకోండి" box on the bell's right shoulder, the only one on home. It blinks until
 * this phone has a paid jathakam report.
 */
export function HoroscopeButton() {
  const [open, setOpen] = useState(false);
  const done = useJathakamDone();
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_HOROSCOPE_EVENT, show);
    return () => window.removeEventListener(OPEN_HOROSCOPE_EVENT, show);
  }, []);
  return <>
    <Button type="button" variant="destructive" onClick={() => setOpen(true)}
      aria-label="AI తో జాతకం చెప్పించుకోండి" data-blinking={done ? undefined : ''}
      className={`${done ? '' : 'horoscope-pulse'} h-auto min-h-12 max-w-full gap-1.5 whitespace-normal rounded-full border-2 border-gold px-2.5 py-1.5 text-left text-xs font-extrabold leading-tight`}>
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
  const text = useGurujiText();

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
      <DialogTitle className="sr-only">{text.title}</DialogTitle>
      <DialogDescription className="sr-only">{text.subtitle}</DialogDescription>
      <GurujiHeader />
      <p className="text-pretty rounded-md border border-gold/40 px-3 py-2 text-center text-xs leading-relaxed text-foreground">
        దృక్ సిద్ధాంతం (Drik Siddhanta) · లాహిరి అయనాంశం · బృహత్ పరాశర హోరా శాస్త్రం (BPHS)
      </p>
      {/* Full jathakam needs the simple 3-step profile (its last step is the bell + Allow). */}
      <ProfileRequired what="పూర్తి జాతకం" onNavigate={() => onOpenChange(false)}>
      {/* Free first: no ₹ box before the reading; the ₹30 unlock comes right under the free answer. */}
      {step === 'saved' && <SavedStep profile={profile} hasReport={!!savedReport(profile)} onOpenReport={() => void openSaved()}
        onEdit={() => { setForm(profile); setAccess(null); setStep('details'); }}
        onSomeoneElse={() => { setForm({ ...EMPTY_PROFILE, phone: profile.phone }); setAccess(null); setStep('details'); }} />}
      {step === 'details' && price > 0 && !access && <PayStep price={price} onDone={setAccess} />}
      {step === 'details' && (price === 0 || access) && <DetailsStep initial={form} access={access} price={price}
        onStart={() => setStep('generating')} onError={() => setStep('details')}
        onDone={(next, report) => { keep({ ...next, reportId: report.id, reportKey: report.key }); setAccess(null); showReport(report); }} />}
      {step === 'generating' && <div role="status" className="flex flex-col items-center gap-3 py-8 text-center">
        <Loader2 className="size-10 animate-spin text-gold" aria-hidden="true" />
        <p className="text-pretty text-lg font-bold leading-relaxed">{text.generating}</p>
      </div>}
      {step === 'report' && view && <>
        {/* The full report is shown right here on screen; nothing is sent through WhatsApp / Authkey. */}
        <HoroscopeReportView view={view} onChange={setView} />
      </>}
      </ProfileRequired>
    </DialogContent>
  </Dialog>;
}

/** A returning member: the ₹ yearly membership QR guide (+ screenshot unlocks at once), then their report's buttons. */
function SavedStep({ profile, hasReport, onOpenReport, onEdit, onSomeoneElse }: {
  profile: HoroscopeProfile; hasReport: boolean; onOpenReport: () => void; onEdit: () => void; onSomeoneElse: () => void;
}) {
  return <div className="flex flex-col gap-3">
    <MembershipCard defaultPhone={profile.phone} startJoin />
    {hasReport && <Button type="button" className="h-auto min-h-14 whitespace-normal text-base font-extrabold" onClick={onOpenReport}>
      <Sparkles aria-hidden="true" />నా 2027 జాతకం చూడండి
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
  const text = useGurujiText();
  const [form, setForm] = useState<HoroscopeProfile>({ ...EMPTY_PROFILE, ...initial });
  const [error, setError] = useState('');
  const set = (key: keyof Omit<HoroscopeProfile, 'unlocked' | 'reportId' | 'reportKey'>) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm(f => ({ ...f, [key]: event.target.value }));
  const today = new Date().toISOString().slice(0, 10);

  const send = async () => {
    if (!form.name.trim()) { setError(text.needName); return; }
    if (!form.dob) { setError(text.needDob); return; }
    const phone = indianMobile(form.phone);
    if (!phone) { setError(text.needPhone); return; }
    if (form.question.trim().length < 4) { setError(text.needQuestion); return; }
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
    <div className="flex flex-col gap-1.5"><Label htmlFor="h-name">{text.name}</Label><Input id="h-name" value={form.name} onChange={set('name')} maxLength={80} autoComplete="name" className="min-h-11" required /></div>
    <div className="flex flex-col gap-1.5"><Label htmlFor="h-date">{text.dob}</Label><Input id="h-date" type="date" value={form.dob} onChange={set('dob')} min="1900-01-01" max={today} className="min-h-11" required /></div>
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{text.timePlace}</legend>
      <div className="grid grid-cols-2 gap-2">
        <Input id="h-time" type="time" aria-label={text.time} value={form.time} onChange={set('time')} className="min-h-11" />
        <Input id="h-place" aria-label={text.place} placeholder={text.place} value={form.place} onChange={set('place')} maxLength={80} className="min-h-11" />
      </div>
    </fieldset>
    <div className="flex flex-col gap-1.5"><Label htmlFor="h-phone">{text.whatsapp}</Label><Input id="h-phone" type="tel" inputMode="numeric" value={form.phone} onChange={set('phone')} maxLength={14} autoComplete="tel-national" placeholder="98765 43210" className="min-h-11" required /></div>
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="h-question" className="text-pretty leading-relaxed">{text.question}</Label>
      <Textarea id="h-question" value={form.question} onChange={set('question')} maxLength={500} rows={3} placeholder={text.questionPlaceholder} className="leading-relaxed" required />
    </div>
    {error && <p role="alert" className="text-sm font-bold text-destructive">{error}</p>}
    <Button type="submit" className="h-auto min-h-14 whitespace-normal bg-gold text-base font-extrabold text-royal hover:bg-gold/90">
      {text.submit}
    </Button>
  </form>;
}

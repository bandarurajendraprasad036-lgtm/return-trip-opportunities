import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { BadgeCheck, FileDown, Loader2, Lock, MessageCircleQuestion, Share2 } from 'lucide-react';
import { loadMembership, saveMembership } from '@/lib/horoscope-member';
import { GAYATRI_PROMO, ownWhatsappLink } from '@/lib/rashi-search';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { PaymentBox } from '@/components/horoscope/PaymentBox';
import { QUESTIONS_PER_PACK } from '@/lib/horoscope-offer';
import { askHoroscopeQuestion, buyHoroscopeQuestions, unlockHoroscopeRemedies, type HoroscopeView } from '@/lib/horoscope.functions';

const SITE = 'https://gayatrione.com';
const SHARE_TEXT = 'నేను గాయత్రి వన్ లో నా 2027 AI జాతకం ఉచితంగా చూసుకున్నాను. మీరూ చూసుకోండి:';
const failure = (error: unknown) => (error instanceof Error ? error.message : 'ఇప్పుడు కాలేదు, మళ్ళీ ప్రయత్నించండి');

/** Shares Gayatri One's services and the site (never the personal report) from the visitor's own WhatsApp or share sheet. */
async function shareSite() {
  const url = `${SITE}/?utm_source=jatakam`;
  const text = `${GAYATRI_PROMO}\n${SHARE_TEXT} ${url}`;
  try {
    if (navigator.share) { await navigator.share({ title: 'గాయత్రి వన్ · 2027 AI జాతకం', text }); return; }
  } catch (error) { if (error instanceof DOMException && error.name === 'AbortError') return; }
  window.open(ownWhatsappLink(text), '_blank', 'noopener');
}

/**
 * The free 2027 report with its buttons, then the two paid parts: graha doshas & remedies (₹, locked until a payment
 * screenshot) and questions about this one chart (₹ for every 5). Used in the dialog and on the /jatakam report page.
 */
export function HoroscopeReportView({ view, onChange, fullPage = false }: { view: HoroscopeView; onChange: (next: HoroscopeView) => void; fullPage?: boolean }) {
  const questions = useRef<HTMLDivElement>(null);
  const reportHref = `/jatakam/${view.id}?k=${view.key}`;
  // A report on a member's number brings the membership to this phone too (the report key proves the number).
  useEffect(() => {
    if (view.memberUntil && !loadMembership()) saveMembership({ phone: view.phone, key: view.key, until: view.memberUntil });
  }, [view.memberUntil, view.phone, view.key]);
  return <div className="flex flex-col gap-4">
    <article aria-label={`${view.name} గారి 2027 జాతకం`} className="rounded-xl border border-gold bg-card p-3 print:border-0 print:p-0">
      <h3 className="text-pretty text-lg font-extrabold text-gold">{view.name} గారి 2027 AI జాతకం</h3>
      <div className={`mt-2 whitespace-pre-line break-words text-[15px] leading-relaxed ${fullPage ? '' : 'max-h-[45svh] overflow-y-auto overscroll-contain pr-1'}`}>{view.report}</div>
    </article>

    <div className="grid grid-cols-1 gap-2 print:hidden sm:grid-cols-3">
      {fullPage
        ? <Button type="button" className="h-auto min-h-12 whitespace-normal font-bold" onClick={() => window.print()}><FileDown aria-hidden="true" />PDF డౌన్‌లోడ్</Button>
        : <Button asChild className="h-auto min-h-12 whitespace-normal font-bold"><a href={reportHref} target="_blank" rel="noopener"><FileDown aria-hidden="true" />పూర్తి రిపోర్ట్ చూడండి / PDF డౌన్‌లోడ్</a></Button>}
      <Button type="button" variant="outline" className="h-auto min-h-12 whitespace-normal font-bold"
        onClick={() => questions.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
        <MessageCircleQuestion aria-hidden="true" />మరో ప్రశ్న అడగండి
      </Button>
      <Button type="button" variant="outline" className="h-auto min-h-12 whitespace-normal font-bold" onClick={() => void shareSite()}><Share2 aria-hidden="true" />షేర్ చేయండి</Button>
    </div>

    <RemediesPart view={view} onChange={onChange} />
    <div ref={questions} className="scroll-mt-4"><QuestionsPart view={view} onChange={onChange} /></div>
  </div>;
}

function RemediesPart({ view, onChange }: { view: HoroscopeView; onChange: (next: HoroscopeView) => void }) {
  const [busy, setBusy] = useState(false);
  if (view.remedies) {
    return <section aria-label="గ్రహ దోషాలు & పరిహారాలు" className="rounded-xl border border-primary bg-card p-3">
      <h3 className="text-lg font-extrabold">గ్రహ దోషాలు & నివారణ పరిహారాలు</h3>
      <div className="mt-2 whitespace-pre-line break-words text-[15px] leading-relaxed">{view.remedies}</div>
    </section>;
  }
  const unlock = async (image?: string) => {
    setBusy(true);
    try { onChange(await unlockHoroscopeRemedies({ data: { id: view.id, key: view.key, ...(image ? { screenshot: image } : {}) } })); toast.success('మీ గ్రహ దోషాలు & పరిహారాలు వచ్చాయి'); }
    catch (error) { toast.error(failure(error)); }
    finally { setBusy(false); }
  };
  if (view.memberUntil) {
    return <section aria-label="గ్రహ దోషాలు & పరిహారాలు" className="flex flex-col gap-2 print:hidden">
      <p className="flex items-start gap-2 text-pretty text-sm font-bold leading-relaxed">
        <BadgeCheck className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
        మీ వార్షిక సభ్యత్వంలో గ్రహ దోషాలు & పూర్తి నివారణ పరిహారాలు ఉచితం.
      </p>
      <Button type="button" disabled={busy} className="h-auto min-h-12 whitespace-normal font-extrabold" onClick={() => void unlock()}>
        {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}{busy ? 'తయారవుతోంది…' : 'గ్రహ దోషాలు & పరిహారాలు తెరవండి'}
      </Button>
    </section>;
  }
  return <section aria-label="గ్రహ దోషాలు & పరిహారాలు" className="flex flex-col gap-2 print:hidden">
    <p className="flex items-start gap-2 text-pretty text-sm font-bold leading-relaxed">
      <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      మీ జాతకంలో ఒక తేలికపాటి గ్రహ దోషం కనిపిస్తోంది. పూర్తి గ్రహ దోషాలు & A-to-Z నివారణ పరిహారాలు (ఏ రోజు, ఏ గుడిలో, ఏ పూజ/అభిషేకం) కావాలంటే మాత్రమే చెల్లించండి — ఎలాంటి ఒత్తిడి లేదు.
    </p>
    <PaymentBox amount={view.prices.remedies} title="గ్రహ దోషాలు & నివారణ పరిహారాలు" busy={busy} onScreenshot={unlock} />
  </section>;
}

function QuestionsPart({ view, onChange }: { view: HoroscopeView; onChange: (next: HoroscopeView) => void }) {
  const [question, setQuestion] = useState(view.question ?? '');
  const [busy, setBusy] = useState(false);
  const buy = async (image: string) => {
    setBusy(true);
    try { onChange(await buyHoroscopeQuestions({ data: { id: view.id, key: view.key, screenshot: image } })); toast.success(`${QUESTIONS_PER_PACK} ప్రశ్నలు అన్‌లాక్ అయ్యాయి`); }
    catch (error) { toast.error(failure(error)); }
    finally { setBusy(false); }
  };
  const ask = async () => {
    const text = question.trim();
    if (text.length < 4 || busy) return;
    setBusy(true);
    try { onChange(await askHoroscopeQuestion({ data: { id: view.id, key: view.key, question: text } })); setQuestion(''); }
    catch (error) { toast.error(failure(error)); }
    finally { setBusy(false); }
  };
  return <section aria-label="ప్రత్యేక ప్రశ్నలు" className="flex flex-col gap-3 print:hidden">
    <h3 className="text-lg font-extrabold">మీ జాతకం గురించి ప్రత్యేక ప్రశ్నలు</h3>
    {view.qa.length > 0 && <ol className="flex flex-col gap-2">
      {view.qa.map(item => <li key={item.at} className="rounded-lg border bg-card p-3 text-[15px] leading-relaxed">
        <p className="font-bold">ప్రశ్న: {item.q}</p>
        <p className="mt-1 whitespace-pre-line break-words">{item.a}</p>
      </li>)}
    </ol>}
    {view.questionCredits > 0 || view.memberUntil
      ? <form className="flex flex-col gap-2" onSubmit={event => { event.preventDefault(); void ask(); }}>
          <Label htmlFor={`q-${view.id}`} className="text-pretty leading-relaxed">
            {view.memberUntil ? 'మీ ప్రశ్న (వార్షిక సభ్యత్వం)' : `మీ ప్రశ్న (ఇంకా ${view.questionCredits} ప్రశ్నలు మిగిలాయి)`}
          </Label>
          <Textarea id={`q-${view.id}`} value={question} onChange={event => setQuestion(event.target.value)} maxLength={600} rows={3}
            placeholder="ఉదా: నా పెళ్లి ఎప్పుడు? ఉద్యోగం ఎప్పుడు వస్తుంది?" className="leading-relaxed" />
          <Button type="submit" disabled={busy || question.trim().length < 4} className="min-h-12 font-bold">
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}{busy ? 'సమాధానం వస్తోంది…' : 'ప్రశ్న అడగండి'}
          </Button>
        </form>
      : <PaymentBox amount={view.prices.questions} busy={busy} onScreenshot={buy}
          title={`${view.name} గారి జాతకంపై ${QUESTIONS_PER_PACK} ప్రశ్నలు (వేరే వారి జాతకానికి మళ్ళీ కొత్తగా)`} />}
  </section>;
}

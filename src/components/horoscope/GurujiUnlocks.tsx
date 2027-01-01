import { useState } from 'react';
import { toast } from 'sonner';
import { Check, Loader2, ScrollText } from 'lucide-react';
import paytmQr from '@/assets/paytm-merchant-qr.jpg';
import { Button } from '@/components/ui/button';
import { PaymentBox } from '@/components/horoscope/PaymentBox';
import { useGurujiText } from '@/components/horoscope/guruji-text';
import { saveMembership } from '@/lib/horoscope-member';
import { buyHoroscopeMembership } from '@/lib/horoscope-membership.functions';
import { unlockHoroscopeLifeReport, unlockHoroscopeRemedies, type HoroscopeView } from '@/lib/horoscope.functions';

const failure = (error: unknown) => (error instanceof Error ? error.message : 'ఇప్పుడు కాలేదు, మళ్ళీ ప్రయత్నించండి');

function Benefits({ items }: { items: string[] }) {
  return <ul className="flex flex-col gap-1.5 text-sm leading-relaxed">
    {items.map(item => <li key={item} className="flex items-start gap-2"><Check className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />{item}</li>)}
  </ul>;
}

/**
 * Right under the free answer: ₹30 buys the 365-day membership on this report's number, which then opens the complete
 * graha dosha remedies at once (and questions, panchang and marriage matching for the year).
 */
export function YearlyUnlockBox({ view, onChange }: { view: HoroscopeView; onChange: (next: HoroscopeView) => void }) {
  const text = useGurujiText();
  const [busy, setBusy] = useState(false);
  const price = view.prices.yearly;

  const unlock = async (screenshot: string) => {
    setBusy(true);
    try {
      const membership = await buyHoroscopeMembership({ data: { phone: view.phone, screenshot } });
      saveMembership(membership);
      onChange({ ...view, memberUntil: membership.until });
      toast.success(text.unlocked);
      onChange(await unlockHoroscopeRemedies({ data: { id: view.id, key: view.key } }));
    } catch (error) { toast.error(failure(error)); }
    finally { setBusy(false); }
  };

  return <section aria-label={text.unlockTitle} className="flex flex-col gap-3 rounded-xl border-2 border-gold bg-card p-3 print:hidden">
    <h3 className="text-pretty text-base font-extrabold leading-relaxed text-gold">{text.unlockTitle}</h3>
    <Benefits items={text.unlockBenefits} />
    <PaymentBox amount={price} title={text.unlockTitle.replace(/^🔒\s*/, '')} note="AI Jatakam 365 Days" busy={busy} onScreenshot={unlock}
      payLabel={text.payButton(price)} payHint={text.payHint} qrImage={paytmQr} qrAlt={text.qrAlt} screenshotHint={text.screenshotHint} />
  </section>;
}

/** Shown once the ₹30 membership is running: the optional ₹199 detailed life report, or the report itself. */
export function LifeReportPart({ view, onChange }: { view: HoroscopeView; onChange: (next: HoroscopeView) => void }) {
  const text = useGurujiText();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const price = view.prices.lifeReport;

  if (view.lifeReport) {
    return <article aria-label={text.lifeReady} className="rounded-xl border-2 border-gold bg-card p-3 print:border-0 print:p-0">
      <h3 className="flex items-center gap-2 text-pretty text-lg font-extrabold text-gold"><ScrollText className="size-5 shrink-0" aria-hidden="true" />{text.lifeReady}</h3>
      <div className="mt-2 whitespace-pre-line break-words text-[15px] leading-relaxed">{view.lifeReport}</div>
    </article>;
  }

  const request = async (screenshot?: string) => {
    setBusy(true);
    try { onChange(await unlockHoroscopeLifeReport({ data: { id: view.id, key: view.key, ...(screenshot ? { screenshot } : {}) } })); toast.success(text.lifeDone); }
    catch (error) { toast.error(failure(error)); }
    finally { setBusy(false); }
  };

  return <section aria-label={text.lifeTitle} className="flex flex-col gap-3 rounded-xl border border-gold/70 bg-card p-3 print:hidden">
    <h3 className="text-pretty text-base font-extrabold leading-relaxed">{text.lifeTitle}</h3>
    <Benefits items={text.lifeBenefits} />
    <p className="text-xs text-muted-foreground">{text.lifeOptional}</p>
    {busy && <p role="status" className="flex items-center gap-2 text-sm font-bold"><Loader2 className="size-4 animate-spin" aria-hidden="true" />{text.lifeWriting}</p>}
    {view.lifeReportStatus === 'failed'
      ? <Button type="button" disabled={busy} className="h-auto min-h-12 whitespace-normal font-extrabold" onClick={() => void request()}>{text.lifeRetry}</Button>
      : open
        ? <PaymentBox amount={price} title={text.lifeReady} note="AI Jatakam Life Report" busy={busy} onScreenshot={request}
            payLabel={text.payButton(price)} payHint={text.payHint} screenshotHint={text.screenshotHint} />
        : <Button type="button" variant="outline" className="h-auto min-h-12 whitespace-normal border-gold font-extrabold" onClick={() => setOpen(true)}>
            {text.lifeButton} · ₹{price}
          </Button>}
  </section>;
}

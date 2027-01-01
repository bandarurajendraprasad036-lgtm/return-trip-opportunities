import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import { Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PAYMENT_UPI, PAYMENT_NAME, paymentDestination, upiPayLink } from '@/lib/payment-destination';

const MAX_SIDE = 1600;

/** Phone screenshots can be several MB; a 1600px JPEG keeps every detail of a payment receipt well under 4MB. */
export async function shrinkImage(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}

/**
 * A UPI QR made for exactly `amount` (so it changes with the admin's price), and a + button for the screenshot.
 * With `payLabel`, a big green one-tap button above the QR opens PhonePe / GPay / Paytm with the amount filled in;
 * `qrImage` shows the owner's own merchant QR instead of the generated one.
 */
export function PaymentBox({ amount, title, onScreenshot, busy = false, note = PAYMENT_NAME, payLabel, payHint, qrImage, qrAlt, screenshotHint }: {
  amount: number; title: string; onScreenshot: (image: string) => Promise<void> | void; busy?: boolean;
  note?: string; payLabel?: string; payHint?: string; qrImage?: string; qrAlt?: string; screenshotHint?: string;
}) {
  const [qr, setQr] = useState('');
  const [reading, setReading] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (qrImage) return;
    let active = true;
    QRCode.toDataURL(paymentDestination(amount, note), { width: 480, margin: 3 }).then(url => { if (active) setQr(url); }, () => {});
    return () => { active = false; };
  }, [amount, note, qrImage]);

  const pick = async (chosen: File | undefined) => {
    if (file.current) file.current.value = '';
    if (!chosen) return;
    if (!chosen.type.startsWith('image/')) { toast.error('స్క్రీన్‌షాట్ ఫోటో మాత్రమే జత చేయండి'); return; }
    setReading(true);
    try { await onScreenshot(await shrinkImage(chosen)); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'ఫోటో తెరవలేకపోయాం. మరో స్క్రీన్‌షాట్ ప్రయత్నించండి'); }
    finally { setReading(false); }
  };
  const working = busy || reading;
  const shownQr = qrImage ?? qr;

  return <div className="flex flex-col items-center gap-3 rounded-xl border border-gold p-3">
    <p className="text-pretty text-center font-bold leading-relaxed">{title}</p>
    <p className="text-3xl font-extrabold text-gold">₹{amount}/-</p>
    {payLabel && <>
      <Button asChild className="h-auto min-h-14 w-full whitespace-normal bg-success px-3 py-3 text-base font-extrabold text-success-foreground shadow-lg hover:bg-success/90">
        <a href={upiPayLink(amount, note)}>{payLabel}</a>
      </Button>
      {payHint && <p className="text-pretty text-center text-xs leading-relaxed text-muted-foreground">{payHint}</p>}
    </>}
    <div className={`flex w-full flex-col items-center gap-1 rounded-xl border bg-scanner-paper p-2 ${qrImage ? 'max-w-60' : 'max-w-48'}`}>
      {qrImage && <p translate="no" className="pt-1 text-lg font-extrabold tracking-wide text-paper-ink">{PAYMENT_NAME}</p>}
      {shownQr ? <img src={shownQr} alt={qrAlt ?? `₹${amount} చెల్లింపు UPI QR`} className="h-auto w-full object-contain" />
        : <div className="aspect-square w-full" role="status" aria-label="స్కానర్ వస్తోంది" />}
    </div>
    <p className="break-all text-center text-xs text-muted-foreground">UPI: {PAYMENT_UPI}</p>
    <p className="text-pretty text-center text-sm leading-relaxed">{screenshotHint ?? 'QR స్కాన్ చేసి చెల్లించి, కింది + నొక్కి పేమెంట్ స్క్రీన్‌షాట్ జత చేయండి.'}</p>
    <input ref={file} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={event => void pick(event.target.files?.[0])} />
    <Button type="button" size="icon" className="size-16" aria-label={`₹${amount} పేమెంట్ స్క్రీన్‌షాట్ జత చేయండి`} disabled={working} onClick={() => file.current?.click()}>
      {working ? <Loader2 className="size-8 animate-spin" aria-hidden="true" /> : <Plus className="size-9" aria-hidden="true" />}
    </Button>
    {working && <p role="status" className="text-sm font-bold">తయారవుతోంది… దయచేసి ఆగండి</p>}
  </div>;
}

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useQuery } from '@tanstack/react-query';
import { Download, Plus, Smartphone } from 'lucide-react';
import { paymentDestination } from '@/lib/payment-destination';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';

export const PAYMENT_SCANNER_SETTING = 'payment_scanner_image';

/** The payment QR for one amount: the admin's uploaded scanner image, or a generated UPI QR. Never cropped. */
export function PaymentScanner({
  amount = 349,
  onPaid,
  compact = false,
}: {
  amount?: number;
  onPaid?: () => void;
  compact?: boolean;
}) {
  const [qr, setQr] = useState('');

  const { data: uploaded = '' } = useQuery({
    queryKey: ['payment-scanner-image'],
    queryFn: async () => {
      const r = await supabase.from('app_settings').select('value').eq('key', PAYMENT_SCANNER_SETTING).maybeSingle();
      if (r.error) throw r.error;
      const v = r.data?.value ?? '';
      return v.startsWith('data:image/') ? v : '';
    },
  });

  // Always generated too: the downloadable QR carries the UPI ID and amount, so a UPI app fills both in.
  useEffect(() => {
    let active = true;
    setQr('');
    QRCode.toDataURL(paymentDestination(amount), { width: 640, margin: 4, errorCorrectionLevel: 'M' })
      .then(url => { if (active) setQr(url); })
      .catch(() => { if (active) setQr(''); });
    return () => { active = false; };
  }, [amount]);

  const image = uploaded || qr;

  return (
    <section className="flex flex-col gap-3">
      <div className={`mx-auto w-full overflow-hidden rounded-xl border bg-scanner-paper p-2 ${compact ? 'max-w-48' : 'max-w-72'}`}>
        {image ? <img src={image} alt={`₹${amount} చెల్లింపు స్కానర్`} className="h-auto w-full object-contain" />
          : <div className="aspect-square w-full" role="status" aria-label="స్కానర్ వస్తోంది" />}
      </div>
      <p className="text-center text-sm font-bold">ఈ స్కానర్‌తో ₹{amount}/- చెల్లించండి</p>
      <div className="grid grid-cols-2 gap-2">
        {qr
          ? <Button asChild variant="outline" className="h-auto min-h-11 whitespace-normal">
              <a href={qr} download={`gayatri-one-upi-${amount}.png`}><Download aria-hidden="true" />QR డౌన్లోడ్ · Download QR</a>
            </Button>
          : <Button variant="outline" className="min-h-11" disabled><Download aria-hidden="true" />QR డౌన్లోడ్</Button>}
        <Button asChild className="h-auto min-h-11 whitespace-normal">
          <a href={paymentDestination(amount)}><Smartphone aria-hidden="true" />UPI యాప్‌తో పే చేయండి</a>
        </Button>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">డౌన్లోడ్ చేసిన QR ను Google Pay / PhonePe లో &quot;Scan from gallery / ఫోటో నుండి స్కాన్&quot; తో తెరిస్తే UPI ID, ₹{amount} ఆటోమేటిక్‌గా వస్తాయి — మీ UPI PIN ఇస్తే పేమెంట్ పూర్తి.</p>

      {onPaid && (
        <div className="flex flex-col items-center gap-2 border border-primary p-3">
          <Button type="button" size="icon" className="size-16" aria-label="పేమెంట్ స్క్రీన్ షాట్ జత చేయండి" onClick={onPaid}>
            <Plus className="size-9" />
          </Button>
          <span className="text-center text-xs">₹{amount}/- పేమెంట్ చేసిన తర్వాత + నొక్కి స్క్రీన్ షాట్ జత చేయండి</span>
        </div>
      )}
    </section>
  );
}

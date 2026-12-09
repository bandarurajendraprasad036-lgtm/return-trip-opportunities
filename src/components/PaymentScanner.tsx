import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useQuery } from '@tanstack/react-query';
import { Plus, MapPin, Sparkles } from 'lucide-react';
import { paymentDestination } from '@/lib/payment-destination';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';

export const PAYMENT_SCANNER_SETTING = 'payment_scanner_image';

export function PaymentScanner({
  amount = 349,
  onPaid,
  compact = false,
}: {
  amount?: number;
  onPaid?: () => void;
  heading?: string;
  compact?: boolean;
}) {
  const [selectedAmount, setSelectedAmount] = useState<number>(amount === 749 ? 749 : 349);
  const [qr, setQr] = useState('');

  useEffect(() => {
    if (amount === 349 || amount === 749) setSelectedAmount(amount);
  }, [amount]);

  const { data: uploaded = '' } = useQuery({
    queryKey: ['payment-scanner-image'],
    queryFn: async () => {
      const r = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', PAYMENT_SCANNER_SETTING)
        .maybeSingle();
      if (r.error) throw r.error;
      const v = r.data?.value ?? '';
      return v.startsWith('data:image/') ? v : '';
    },
  });

  useEffect(() => {
    if (uploaded) return;
    let active = true;
    setQr('');
    QRCode.toDataURL(paymentDestination(selectedAmount), {
      width: 640,
      margin: 4,
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQr(url);
      })
      .catch(() => {
        if (active) setQr('');
      });
    return () => {
      active = false;
    };
  }, [selectedAmount, uploaded]);

  const image = uploaded || qr;

  return (
    <section className="space-y-3">
      <div
        className={`mx-auto aspect-square w-full overflow-hidden rounded-xl border bg-scanner-paper ${
          compact ? 'max-w-44' : 'max-w-72'
        }`}
      >
        {image && <img src={image} alt="చెల్లింపు స్కానర్" className="h-full w-full object-contain" />}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant={selectedAmount === 349 ? 'default' : 'outline'}
          className="h-auto flex-col py-2.5 text-sm font-bold"
          onClick={() => setSelectedAmount(349)}
        >
          <span>₹349/- ప్యాకేజీ</span>
          <span className="text-[11px] font-normal">3 నెలలు · బేసిక్ ప్రైమ్</span>
        </Button>
        <Button
          type="button"
          variant={selectedAmount === 749 ? 'default' : 'outline'}
          className="h-auto flex-col border-amber-500 py-2.5 text-sm font-bold"
          onClick={() => setSelectedAmount(749)}
        >
          <span>₹749/- ప్యాకేజీ ⭐</span>
          <span className="text-[11px] font-normal">రిటర్న్ ట్రిప్స్ + మ్యాప్</span>
        </Button>
      </div>

      {selectedAmount === 349 ? (
        <div className="space-y-1 rounded-lg border bg-card p-3 text-xs">
          <p className="font-bold text-primary">₹349/- ప్యాకేజీ (3 నెలలు) ప్రయోజనాలు:</p>
          <p>• పోస్ట్ చేస్తే అప్పటికప్పుడు లైవ్ అవుతుంది (డిలే లేదు).</p>
          <p>• పేరు, ఫోటో, మొబైల్ నంబర్ డిస్ప్లే + Voice & Video Call.</p>
          <p>• Swiggy Bell నోటిఫికేషన్ + Live Location.</p>
        </div>
      ) : (
        <div className="space-y-1.5 rounded-lg border-2 border-amber-400 bg-amber-50/50 p-3 text-xs">
          <p className="flex items-center gap-1 font-bold text-amber-900">
            <MapPin className="size-4 shrink-0" /> ₹749/- ప్యాకేజీ (రిటర్న్ ట్రిప్స్ స్పెషల్):
          </p>
          <p>
            • <b>రిటర్న్ ట్రిప్స్ ఎక్కువగా ₹749/- ప్యాకేజీ వాళ్లకే వస్తాయి!</b>
          </p>
          <p>
            • <b>Live Route Map & మధ్యలో ఊర్ల నోటిఫికేషన్:</b> ఉదాహరణకు బండి <b>వైజాగ్ నుండి మంచిర్యాల</b> వస్తుంటే, మధ్యలో ఉండే <b>అనకాపల్లి, రాజమండ్రి, ఖమ్మం, వరంగల్, కరీంనగర్</b> లేదా ఆ దారిలో ఉండే ఏ చిన్న ఊరి నుండి బండి కావాలని అడిగినా మీకు వెంటనే నోటిఫికేషన్ అందుతుంది.
          </p>
          <p className="flex items-start gap-1 font-semibold text-primary">
            <Sparkles className="mt-0.5 size-3.5 shrink-0" />
            <span>
              ₹749/- లో జాయిన్ అయిన కొందరు యాక్టివ్ మెంబర్స్‌కు మా పబ్లిక్ యాడ్స్ & అడ్వర్టైజ్‌మెంట్లలో మీరు కనబడే అవకాశం ఉంటుంది!
            </span>
          </p>
        </div>
      )}

      {onPaid && (
        <div className="flex flex-col items-center gap-2 border border-primary p-3">
          <Button
            type="button"
            size="icon"
            className="size-16"
            aria-label="పేమెంట్ స్క్రీన్ షాట్ జత చేయండి"
            onClick={onPaid}
          >
            <Plus className="size-9" />
          </Button>
          <span className="text-center text-xs">
            ₹{selectedAmount}/- పేమెంట్ చేసిన తర్వాత + నొక్కి స్క్రీన్ షాట్ జత చేయండి
          </span>
        </div>
      )}
    </section>
  );
}

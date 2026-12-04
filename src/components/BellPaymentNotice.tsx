import { useState } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Prime99Payment } from '@/components/Prime99Payment';
import { Button } from '@/components/ui/button';

export const GAYATRI_PLANS = {
  amount: 349,
  validityDays: 90,
  validityLabel: '3 నెలలు',
  freeRules: [
    'చూడడం అందరికీ ఫ్రీ, చాట్ చేయడం అందరికీ ఫ్రీ.',
    'ఎవరితోనూ చాట్ చేయాలన్నా, లేదా ఫ్రీగా గంట (Bell) కొట్టాలన్నా గాయత్రీ వన్‌లో మీ పూర్తి వివరాలు (Profile) నింపాలి. పూర్తి వివరాలు నింపకపోతే గంట మోగదు, చాట్ కూడా పనిచేయదు.',
    'పేరు, ఫోటో, మొబైల్ నెంబర్ డిస్ప్లే కాదు.',
    'లొకేషన్, Live Location రాదు.',
    'Voice Call, Video Call రాదు.',
    'జస్ట్ Chat మాత్రమే, నెలకు 10 పోస్ట్లు.',
  ],
  pro349Benefits: [
    'చూడడం ఫ్రీ, చాట్ ఫ్రీ — ఎవరైనా చాట్ చేయొచ్చు.',
    'పోస్ట్ చేస్తే అప్పటికప్పుడు పోస్ట్ అవుతుంది (డిలే లేదు).',
    'అప్పటికప్పుడు చాట్ డిస్ప్లే అవుతుంది; ఇద్దరూ అప్పటికప్పుడు చాట్ చేసుకోవచ్చు.',
    'Bell కొట్టొచ్చు, అప్పటికప్పుడు తెలుస్తుంది.',
    'పేరు, ఫోటో, మొబైల్ నెంబర్ డిస్ప్లే అవుతుంది.',
    'Voice Call, Video Call చేయొచ్చు.',
    'స్క్రీన్ నోటిఫికేషన్‌తో పాటు Swiggy Bell టైప్ నోటిఫికేషన్ కూడా వస్తుంది.',
    'Live Location వస్తుంది.',
    'బండి ఎక్కడ ఉందో, ఎక్కడి నుండి ఎక్కడికి, డ్రైవర్ ఎక్కడ ఉన్నాడో, ఎక్కడ వరకు వచ్చాడో, బండి ఎక్కడ ఆపాడు A to Z తెలుస్తుంది.',
  ],
  followUpMessages: {
    day1: '🙏 Annayya, mee PROFILE PHOTO inka UPLOAD cheyaledu - okkasari PHOTO petti SUBSCRIBE chesthe - mee post andariki FAST ga kanipistundi!',
    day2: 'Meeru SUBSCRIBE cheyakapothe - mee post PENDING lone untundi Annayya - 2 nimishalu - okka PHOTO petti SUBSCRIBE cheyandi - PLEASE! 🙏',
    day3: 'Gatha 3 rojula nundi mee kosam WAIT chestunnam - meeru SUBSCRIBE chesthe ne - mee post LIVE cheyagalam - kshaminchandi - ila adugutunnanduku!',
  },
};

export function BellPaymentNotice({
  open,
  onOpenChange,
  reminderDay,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reminderDay?: 1 | 2 | 3;
}) {
  const [selectedPlan, setSelectedPlan] = useState<'FREE' | 'PRO_349'>('PRO_349');

  const activeReminder =
    reminderDay === 1
      ? GAYATRI_PLANS.followUpMessages.day1
      : reminderDay === 2
        ? GAYATRI_PLANS.followUpMessages.day2
        : reminderDay === 3
          ? GAYATRI_PLANS.followUpMessages.day3
          : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85svh] overflow-y-auto space-y-4">
        <DialogTitle className="text-xl font-bold leading-relaxed">
          మెంబర్‌షిప్ ప్లాన్స్ - గాయత్రీ వన్
        </DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">
          చూడడం అందరికీ ఫ్రీ, చాట్ చేయడం అందరికీ ఫ్రీ — మీ అవసరానికి తగ్గ ప్లాన్ ఎంచుకోండి.
        </DialogDescription>

        {activeReminder && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-50/60 p-3 text-sm font-medium text-foreground">
            {activeReminder}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant={selectedPlan === 'FREE' ? 'default' : 'outline'}
            className="h-auto py-2.5 font-bold"
            onClick={() => setSelectedPlan('FREE')}
          >
            1. FREE ప్లాన్
          </Button>
          <Button
            type="button"
            variant={selectedPlan === 'PRO_349' ? 'default' : 'outline'}
            className="h-auto py-2.5 font-bold"
            onClick={() => setSelectedPlan('PRO_349')}
          >
            2. ₹349 ప్లాన్ - 3 నెలలు
          </Button>
        </div>

        <div className="rounded-lg border bg-card p-3 space-y-2">
          <h3 className="text-base font-bold">
            {selectedPlan === 'FREE' ? '1. FREE ప్లాన్ నియమాలు' : '2. ₹349 ప్లాన్ - 3 నెలలు ప్రయోజనాలు'}
          </h3>
          <ul className="list-disc pl-5 space-y-1.5 text-sm">
            {(selectedPlan === 'FREE' ? GAYATRI_PLANS.freeRules : GAYATRI_PLANS.pro349Benefits).map(
              (item) => (
                <li key={item}>{item}</li>
              ),
            )}
          </ul>
        </div>

        {selectedPlan === 'PRO_349' && (
          <div className="space-y-3 rounded-lg border p-3">
            <div className="text-sm font-semibold">
              ₹{GAYATRI_PLANS.amount} ({GAYATRI_PLANS.validityLabel}) మెంబర్‌షిప్ పేమెంట్
            </div>
            <Prime99Payment compact bellPayment />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
    }

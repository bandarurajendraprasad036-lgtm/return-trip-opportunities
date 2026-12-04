import { useState } from 'react';
import { PaymentScanner } from '@/components/PaymentScanner';
import { MembershipEvidenceForm } from '@/components/MembershipEvidenceForm';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { CHAT_PACKAGE_AMOUNT, FULL_PACKAGE_AMOUNT } from '@/lib/vehicle-packages';

const PLAN_349_AMOUNT = 349;
const PLAN_649_AMOUNT = 649;

export function Prime99Payment({
  compact = false,
  bellPayment = false,
}: {
  bellPayment?: boolean;
  compact?: boolean;
}) {
  const [amount, setAmount] = useState<number>(
    bellPayment ? PLAN_649_AMOUNT : FULL_PACKAGE_AMOUNT || PLAN_349_AMOUNT
  );
  const [details, setDetails] = useState(false);
  const [fullDetails, setFullDetails] = useState(false);
  const [selectedPlanLabel, setSelectedPlanLabel] = useState<string>('₹349 ప్లాన్');

  const handleSelectPlan = (planAmount: number, label: string, openDetailModal = false) => {
    setAmount(planAmount);
    setSelectedPlanLabel(label);
    if (openDetailModal) {
      setFullDetails(true);
    }
  };

  return (
    <section
      className={
        compact
          ? 'space-y-3 profile-copy'
          : 'space-y-4 border-y py-4 profile-copy'
      }
    >
      <PaymentScanner amount={amount} compact={compact} />

      <Button
        variant="outline"
        className="w-full"
        onClick={() => setDetails(true)}
      >
        చందా వివరాలు &amp; ప్లాన్‌లు ({selectedPlanLabel})
      </Button>

      <MembershipEvidenceForm key={amount} amount={amount} />

      <Dialog open={details} onOpenChange={setDetails}>
        <DialogContent
          className="max-h-[85svh] overflow-y-auto space-y-4"
          aria-describedby={undefined}
        >
          <DialogTitle>చందా వివరాలు &amp; రోల్ నియమాలు</DialogTitle>

          {/* రోల్ నియమాలు */}
          <div className="rounded-md border p-3 space-y-1.5 text-sm">
            <p className="font-semibold">ముఖ్యమైన రోల్ నియమాలు:</p>
            <p>
              <strong>జస్ట్ చూడటం / ప్లంబర్లు &amp; ఇతరులు:</strong> చూడటం అందరికీ ఉచితం. ప్లంబర్లు లేదా ఇతరులు అదనపు ఆప్షన్స్ కోరకపోతే ప్లాన్ అవసరం లేదు.
            </p>
            <p>
              <strong>జాబ్ సీకర్స్ (అన్-ఎంప్లాయ్):</strong> 100% ఉచితం — ఫ్రీ Voice Call మరియు Video Call సదుపాయం ఉంటుంది.
            </p>
            <p>
              <strong>వ్యాపారస్తులు:</strong> జాబ్ పోస్టింగ్ పూర్తిగా ఉచితం. రిటర్న్ వెహికల్స్ / ట్రిప్ ఆప్షన్లకు ప్లాన్ &amp; ట్రాకింగ్ నియమాలు వర్తిస్తాయి.
            </p>
          </div>

          {/* FREE ప్లాన్ */}
          <div className="rounded-md border p-3 space-y-1.5">
            <Button
              variant={amount === 0 ? 'default' : 'outline'}
              className="w-full justify-start"
              onClick={() => handleSelectPlan(0, 'FREE ప్లాన్')}
            >
              FREE ప్లాన్ — ₹0
            </Button>
            <p className="text-sm">
              బెల్ అందరికీ కనిపిస్తుంది. నోటిఫికేషన్ 2 గంటల ఆలస్యంతో వస్తుంది. పేరు, ఫోటో, నెంబర్ హైడ్ అవుతాయి. కాల్స్ (Voice/Video) మరియు లైవ్ లొకేషన్ లేవు. నెలకు 10 చాట్ మెసేజ్‌లు మాత్రమే.
            </p>
          </div>

          {/* ₹349 ప్లాన్ */}
          <div className="rounded-md border p-3 space-y-1.5">
            <Button
              variant={amount === PLAN_349_AMOUNT ? 'default' : 'outline'}
              className="w-full justify-start"
              onClick={() => handleSelectPlan(PLAN_349_AMOUNT, '₹349 ప్లాన్', true)}
            >
              ₹349 ప్లాన్
            </Button>
            <p className="text-sm">
              బెల్ అందరికీ కనిపిస్తుంది. వెంటనే స్క్రీన్ నోటిఫికేషన్ మాత్రమే (Swiggy Bell లేదు). పేరు, ఫోటో, నెంబర్ కనిపిస్తాయి. చాట్, Voice Call మరియు Video Call ఉన్నాయి. లైవ్ లొకేషన్ లేదు.
            </p>
          </div>

          {/* ₹649 ప్లాన్ (3 నెలలు) */}
          <div className="rounded-md border p-3 space-y-1.5">
            <Button
              variant={amount === PLAN_649_AMOUNT ? 'default' : 'outline'}
              className="w-full justify-start"
              onClick={() => handleSelectPlan(PLAN_649_AMOUNT, '₹649 ప్లాన్ (3 నెలలు)', true)}
            >
              ₹649 ప్లాన్ (3 నెలలు)
            </Button>
            <p className="text-sm">
              బెల్ అందరికీ కనిపిస్తుంది. వెంటనే స్క్రీన్ + Swiggy Bell నోటిఫికేషన్. పేరు, ఫోటో, నెంబర్ కనిపిస్తాయి. చాట్ / Live Chat, Voice Call, Video Call మరియు పూర్తి Live Location &amp; ట్రిప్ ట్రాకింగ్ ఉన్నాయి.
            </p>
          </div>

          <p className="text-xs text-muted-foreground">
            చెల్లింపు ఫోటోను నిర్వాహకులు ఆమోదించిన తర్వాతే చందా మొదలవుతుంది.
          </p>

          <Button className="w-full" onClick={() => setDetails(false)}>
            ఈ చందాను ఎంచుకోండి ({selectedPlanLabel})
          </Button>
        </DialogContent>
      </Dialog>

      <Dialog open={fullDetails} onOpenChange={setFullDetails}>
        <DialogContent
          className="max-h-[85svh] overflow-y-auto space-y-3"
          aria-describedby={undefined}
        >
          <DialogTitle>{selectedPlanLabel} వివరాలు</DialogTitle>
          {amount === PLAN_649_AMOUNT ? (
            <>
              <p className="text-sm">
                ₹649 (3 నెలలు) ప్లాన్‌లో వెంటనే స్క్రీన్ నోటిఫికేషన్‌తో పాటు Swiggy Bell నోటిఫికేషన్ వస్తుంది. పేరు, ఫోటో, నెంబర్ కనిపిస్తాయి.
              </p>
              <p className="text-sm">
                చాట్ / Live Chat, Voice Call, Video Call తో పాటు పూర్తి Live Location &amp; ట్రిప్ ట్రాకింగ్ అందుబాటులో ఉంటాయి.
              </p>
            </>
          ) : (
            <>
              <p className="text-sm">
                ₹349 ప్లాన్‌లో వెంటనే స్క్రీన్ నోటిఫికేషన్ మాత్రమే వస్తుంది (Swiggy Bell లేదు). పేరు, ఫోటో, నెంబర్ కనిపిస్తాయి; లైవ్ లొకేషన్ లేదు.
              </p>
              <p className="text-sm">
                చాట్, Voice Call మరియు Video Call చేసుకోవచ్చు. అవతలి వ్యక్తి చూపించేందుకు అనుమతించిన వివరాలు మాత్రమే కనిపిస్తాయి.
              </p>
            </>
          )}
          <Button
            className="w-full"
            onClick={() => {
              setFullDetails(false);
              setDetails(false);
            }}
          >
            {selectedPlanLabel} ఎంచుకోండి
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  );
            }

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

  const handleSelectPlan = (
    planAmount: number,
    label: string,
    openDetailModal = false
  ) => {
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
        మెంబర్‌షిప్ ప్లాన్స్ - Theenmaar ({selectedPlanLabel})
      </Button>

      <MembershipEvidenceForm key={amount} amount={amount} />

      <Dialog open={details} onOpenChange={setDetails}>
        <DialogContent
          className="max-h-[85svh] overflow-y-auto space-y-4"
          aria-describedby={undefined}
        >
          <DialogTitle>మెంబర్‌షిప్ ప్లాన్స్ - Theenmaar</DialogTitle>

          {/* నియమాలు */}
          <div className="rounded-md border p-3 space-y-1.5 text-sm">
            <p className="font-semibold">నియమాలు:</p>
            <p>
              మీరు ఫ్రీగా పోస్ట్ చేయాలి అనుకుంటే 4 గ్రూపులకు షేర్ చేసి మీ వాట్సాప్ స్టేటస్‌లో మా ఈ ఇమేజ్ పెట్టుకుంటేనే మీకు ఫ్రీగా పోస్ట్ అవుతుంది. ఫ్రీ అనగానే ప్రతి ఒక్కరూ గంట కొడతారు, అవసరం లేకున్నా గంట కొట్టి అందరినీ ఇబ్బంది పెడతారనే ఉద్దేశంతో మేము ఈ నియమాన్ని పెట్టడం జరిగింది.
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>చూడడం అందరికీ ఫ్రీ, చాట్ చేయడం అందరికీ ఫ్రీ.</li>
              <li>
                ఎవరైనా చాట్ చేసుకోవచ్చు: Vehicle Owner, Plumber, Service
                Provider, Employed, Unemployed, ఎవరైనా.
              </li>
              <li>
                ఫ్రీ అనగానే ప్రతి ఒక్కరూ గంట కొడతారు, అవసరం లేకున్నా గంట కొట్టి
                అందరినీ ఇబ్బంది పెడతారనే ఉద్దేశంతో మేము ఈ నియమాన్ని పెట్టడం
                జరిగింది. ఫ్రీగా పోస్ట్ చేయాలన్నా, ఫ్రీగా గంట (Bell) కొట్టాలన్నా
                4 వాట్సాప్ గ్రూపులకు షేర్ చేసి, వాట్సాప్ స్టేటస్‌లో Gayatri
                One ఇమేజ్ పెట్టుకుని, ఆ స్క్రీన్‌షాట్లు మనకు పంపిన తర్వాతనే
                డిస్ప్లే అవుతుంది.
              </li>
              <li>ఎవరు Bell కొట్టారో అందరికీ కనబడుతుంది.</li>
              <li>పేరు, ఫోటో, నెంబర్, లొకేషన్ డిస్ప్లే ప్లాన్ ని బట్టి ఉంటుంది.</li>
            </ul>
          </div>

          {/* 1. FREE ప్లాన్ */}
          <div className="rounded-md border p-3 space-y-2">
            <Button
              variant={amount === 0 ? 'default' : 'outline'}
              className="w-full justify-start"
              onClick={() => handleSelectPlan(0, 'FREE ప్లాన్')}
            >
              1. FREE ప్లాన్
            </Button>
            <ul className="list-disc pl-5 text-sm space-y-1">
              <li>చూడడం ఫ్రీ, చాట్ ఫ్రీ — ఎవరైనా చాట్ చేయొచ్చు.</li>
              <li>
                మీరు ఫ్రీగా పోస్ట్ చేయాలి అనుకుంటే 4 గ్రూపులకు షేర్ చేసి మీ
                వాట్సాప్ స్టేటస్‌లో మా ఈ ఇమేజ్ పెట్టుకుంటేనే మీకు ఫ్రీగా పోస్ట్
                అవుతుంది; ఆ స్క్రీన్‌షాట్లు మనకు పంపిన తర్వాతనే డిస్ప్లే
                అవుతుంది.
              </li>
              <li>పోస్ట్ 3 నుండి 5 అవర్స్ తర్వాత అవుతుంది.</li>
              <li>
                4 WhatsApp గ్రూపులు + స్టేటస్‌లో Gayatri One ఇమేజ్ షేర్ చేసి
                స్క్రీన్‌షాట్ అడ్మిన్‌కు పంపితే 1 నుండి 2 గంటల ఆలస్యంతో పోస్ట్
                అవుతుంది; తర్వాత వాళ్ల లింకుకే &ldquo;మీ పోస్ట్ / మీ సమాచారం
                గాయత్రి వన్‌లో పోస్ట్ అయింది&rdquo; అని నోటిఫికేషన్ వెళ్తుంది.
              </li>
              <li>
                ఫ్రీ అనగానే ప్రతి ఒక్కరూ గంట కొడతారు, అవసరం లేకున్నా గంట కొట్టి
                అందరినీ ఇబ్బంది పెడతారనే ఉద్దేశంతో మేము ఈ నియమాన్ని పెట్టడం
                జరిగింది. ఫ్రీగా గంట (Bell) కొట్టాలన్నా 4 వాట్సాప్ గ్రూపులు +
                స్టేటస్‌లో ఇమేజ్ షేర్ చేసి స్క్రీన్‌షాట్లు పంపిన తర్వాతనే
                డిస్ప్లే అవుతుంది; Bell 3 నుండి 5 అవర్స్ తర్వాత వస్తుంది.
              </li>
              <li>పేరు, ఫోటో, మొబైల్ నెంబర్ డిస్ప్లే కాదు.</li>
              <li>లొకేషన్, Live Location రాదు.</li>
              <li>Voice Call, Video Call రాదు.</li>
              <li>జస్ట్ Chat మాత్రమే, నెలకు 10 మెసేజ్‌లు.</li>
            </ul>
          </div>

          {/* 2. ₹349 ప్లాన్ 3 నెలలు */}
          <div className="rounded-md border p-3 space-y-2">
            <Button
              variant={amount === PLAN_349_AMOUNT ? 'default' : 'outline'}
              className="w-full justify-start"
              onClick={() =>
                handleSelectPlan(PLAN_349_AMOUNT, '₹349 ప్లాన్ (3 నెలలు)', true)
              }
            >
              2. ₹349 ప్లాన్ - 3 నెలలు
            </Button>
            <ul className="list-disc pl-5 text-sm space-y-1">
              <li>చూడడం ఫ్రీ, చాట్ ఫ్రీ — ఎవరైనా చాట్ చేయొచ్చు.</li>
              <li>పోస్ట్ చేస్తే అప్పటికప్పుడు పోస్ట్ అవుతుంది (డిలే లేదు).</li>
              <li>అప్పటికప్పుడు చాట్ డిస్ప్లే అవుతుంది; ఇద్దరూ అప్పటికప్పుడు చాట్ చేసుకోవచ్చు.</li>
              <li>Bell కొట్టొచ్చు, అప్పటికప్పుడు తెలుస్తుంది.</li>
              <li>పేరు, ఫోటో, మొబైల్ నెంబర్ డిస్ప్లే అవుతుంది.</li>
              <li>Voice Call, Video Call చేయొచ్చు.</li>
              <li>స్క్రీన్ పైన వచ్చే నోటిఫికేషన్ మాత్రమే.</li>
              <li>Live Location రాదు.</li>
            </ul>
          </div>

          {/* 3. ₹649 ప్లాన్ - 3 నెలలు */}
          <div className="rounded-md border p-3 space-y-2">
            <Button
              variant={amount === PLAN_649_AMOUNT ? 'default' : 'outline'}
              className="w-full justify-start"
              onClick={() =>
                handleSelectPlan(PLAN_649_AMOUNT, '₹649 ప్లాన్ (3 నెలలు)', true)
              }
            >
              3. ₹649 ప్లాన్ - 3 నెలలు
            </Button>
            <ul className="list-disc pl-5 text-sm space-y-1">
              <li>చూడడం ఫ్రీ, చాట్ ఫ్రీ — ఎవరైనా చాట్ చేయొచ్చు.</li>
              <li>పోస్ట్ చేస్తే అప్పటికప్పుడు పోస్ట్ అవుతుంది (డిలే లేదు).</li>
              <li>అప్పటికప్పుడు చాట్ డిస్ప్లే అవుతుంది.</li>
              <li>Bell కొట్టొచ్చు.</li>
              <li>పేరు, ఫోటో, మొబైల్ నెంబర్ డిస్ప్లే అవుతుంది.</li>
              <li>Chat, Live Chatting.</li>
              <li>Voice Call, Video Call.</li>
              <li>స్క్రీన్ నోటిఫికేషన్ వస్తుంది.</li>
              <li>Swiggy Bell టైప్ నోటిఫికేషన్ ₹649 లో మాత్రమే.</li>
              <li>Live Location వస్తుంది.</li>
              <li>
                బండి ఎక్కడ ఉందో, ఎక్కడి నుండి ఎక్కడికి, డ్రైవర్ ఎక్కడ ఉన్నాడో,
                ఎక్కడ వరకు వచ్చాడో, ఆపాడా లేదా A to Z తెలుస్తుంది.
              </li>
            </ul>
          </div>

          <Button className="w-full" onClick={() => setDetails(false)}>
            ఈ ప్లాన్‌ను ఎంచుకోండి ({selectedPlanLabel})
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
                ₹649 (3 నెలలు) ప్లాన్‌లో పోస్ట్ చేస్తే అప్పటికప్పుడు పోస్ట్ అవుతుంది, డిలే లేదు, అప్పటికప్పుడు చాట్ డిస్ప్లే అవుతుంది, Bell కొట్టొచ్చు. పేరు, ఫోటో, మొబైల్ నెంబర్ డిస్ప్లే అవుతాయి.
              </p>
              <p className="text-sm">
                Chat, Live Chatting, Voice Call, Video Call, స్క్రీన్ నోటిఫికేషన్ మరియు Swiggy Bell టైప్ నోటిఫికేషన్ (₹649 లో మాత్రమే) ఉంటాయి.
              </p>
              <p className="text-sm">
                Live Location వస్తుంది — బండి ఎక్కడ ఉందో, ఎక్కడి నుండి ఎక్కడికి, డ్రైవర్ ఎక్కడ ఉన్నాడో, ఎక్కడ వరకు వచ్చాడో, ఆపాడా లేదా A to Z తెలుస్తుంది.
              </p>
            </>
          ) : (
            <>
              <p className="text-sm">
                ₹349 (3 నెలలు) ప్లాన్‌లో పోస్ట్ చేస్తే అప్పటికప్పుడు పోస్ట్ అవుతుంది, డిలే లేదు, అప్పటికప్పుడు చాట్ డిస్ప్లే అవుతుంది, ఇద్దరూ అప్పటికప్పుడు చాట్ చేసుకోవచ్చు, Bell కొట్టొచ్చు మరియు అప్పటికప్పుడు తెలుస్తుంది.
              </p>
              <p className="text-sm">
                పేరు, ఫోటో, మొబైల్ నెంబర్ డిస్ప్లే అవుతాయి; Voice Call, Video Call చేయొచ్చు; స్క్రీన్ పైన వచ్చే నోటిఫికేషన్ మాత్రమే ఉంటుంది; Live Location రాదు.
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

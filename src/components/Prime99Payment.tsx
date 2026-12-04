import { useEffect, useState } from 'react';
import { PaymentScanner } from '@/components/PaymentScanner';
import { MembershipEvidenceForm } from '@/components/MembershipEvidenceForm';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { CHAT_PACKAGE_AMOUNT, FULL_PACKAGE_AMOUNT } from '@/lib/vehicle-packages';

const PLAN_349_AMOUNT = 349;

const FREE_RULES_TEXT =
  'మీరు ఫ్రీగా మా గాయత్రీ వన్ లో పోస్ట్ (గంట కొట్టాలి అనుకుంటే మా గాయత్రీ వన్ లో మీ పూర్తి వివరాలు(profile)నింపాలి. మీ పూర్తి వివరాలు ఫిల్ చేయకుంటే మీకు ఏది కావాలన్నా గంట మోగదు.. చాట్ కూడా చేయరాదు';

const GAYATRI_ONE_RULES = [
  'చూడడం అందరికీ ఫ్రీ, చాట్ చేయడం అందరికీ ఫ్రీ.',
  'ఎవరైనా చాట్ చేసుకోవచ్చు, కానీ ఎవరితోనూ చాట్ చేయాలన్నా కూడా మా గాయత్రివన్ లో మీ పూర్తి వివరాలు నింపాలి',
  'గాయత్రి వన్ నుండి ఏ ఆర్డర్ వచ్చినా — ఎవరు లారీ కావాలన్నా, ఎవరు ఐచర్ కావాలన్నా, లేకపోతే ప్లంబర్ వర్క్ ఎవరు కావాలన్నా కూడా పేమెంట్ చేసిన వారికి మొదటి ప్రాధాన్యత ఉంటుంది, తర్వాతనే మిగతా వారికి వస్తుంది.',
];

const FREE_PLAN_ITEMS = [
  'చూడడం ఫ్రీ, చాట్ ఫ్రీ — ఎవరు ఎవరితోనైనా చాట్ చేయొచ్చు.',
  'ఫ్రీగా గంట (Bell) కొట్టాలన్నా మీ పూర్తి వివరాలు నింపిన తర్వాతే గంట పనిచేస్తుంది',
  'పేరు, ఫోటో, మొబైల్ నెంబర్ డిస్ప్లే కాదు.',
  'లొకేషన్, Live Location రాదు.',
  'Voice Call, Video Call రాదు.',
  'జస్ట్ Chat మాత్రమే, నెలకు 10 పోస్ట్లు.',
];

const PRO_349_PLAN_ITEMS = [
  'చూడడం ఫ్రీ, చాట్ ఫ్రీ — ఎవరైనా చాట్ చేయొచ్చు.',
  'పోస్ట్ చేస్తే అప్పటికప్పుడు పోస్ట్ అవుతుంది (డిలే లేదు).',
  'అప్పటికప్పుడు చాట్ డిస్ప్లే అవుతుంది; ఇద్దరూ అప్పటికప్పుడు చాట్ చేసుకోవచ్చు.',
  'Bell కొట్టొచ్చు, అప్పటికప్పుడు తెలుస్తుంది.',
  'పేరు, ఫోటో, మొబైల్ నెంబర్ డిస్ప్లే అవుతుంది.',
  'Voice Call, Video Call చేయొచ్చు.',
  'స్క్రీన్ నోటిఫికేషన్ తో పాటు Swiggy Bell టైప్ నోటిఫికేషన్ కూడా వస్తుంది',
  'Live Location వస్తుంది.',
  'బండి ఎక్కడ ఉందో, ఎక్కడి నుండి ఎక్కడికి, డ్రైవర్ ఎక్కడ ఉన్నాడో, ఎక్కడ వరకు వచ్చాడో, బండి ఎక్కడ ఆపాడు A to Z తెలుస్తుంది.',
];

// భవిష్యత్తులో ఎన్ని కేటగిరీలు యాడ్ చేసినా ఆటోమేటిక్‌గా ఆ కేటగిరీకి తగ్గ మెసేజ్‌లు తయారు చేస్తుంది
const CATEGORY_WORK_HINTS: Record<string, string> = {
  vehicle: 'intakumunde okariki RETURN TRIP dorikindi, load / trip works vasthunnayi',
  lorry: 'intakumunde okariki RETURN TRIP dorikindi, heavy load works vasthunnayi',
  eicher: 'intakumunde okariki RETURN TRIP dorikindi, transport orders vasthunnayi',
  plumber: 'kotha kotha illu chala mandi kadutunnaru, intakumunde vere vallaku plumber pani dorikindi',
  electrician: 'intakumunde vere vallaku electrical pani dorikindi, kotha illu wiring works vasthunnayi',
  mestri: 'intakumunde okariki pedda illu dorikindi, ma dwara ataniki chala happy ga undi',
};

function buildCategoryConversionMessages(categoryName?: string) {
  const cleanCategory = (categoryName || 'general').trim();
  const normalizedKey = cleanCategory.toLowerCase();
  const matchedKey = Object.keys(CATEGORY_WORK_HINTS).find((k) =>
    normalizedKey.includes(k)
  );

  const workHint = matchedKey
    ? CATEGORY_WORK_HINTS[matchedKey]
    : `intakumunde vere vallaku ${cleanCategory} pani dorikindi, kotha orders vasthunnayi`;

  const roleTag = cleanCategory.toUpperCase();

  return {
    day1: `🙏 Annayya (${roleTag}), ${workHint}! Mee PROFILE PHOTO petti SUBSCRIBE chesthe meeku fast ga panulu dorukutayi — mee friends ni kuda join cheyandi!`,
    day2: `Annayya (${roleTag}), ${workHint} — 2 nimishalu okka PHOTO petti SUBSCRIBE cheyandi! SUBSCRIBE cheyakapothe mee post PENDING lone untundi, PLEASE! 🙏`,
    day3: `Gatha 3 rojula nundi mee kosam WAIT chestunnam Annayya (${roleTag}) — meeru SUBSCRIBE chesthe ne mee post LIVE cheyagalam, vere vallani kuda join cheyandi — kshaminchandi ila adugutunnanduku!`,
  };
}

function getConversionNotificationByDay(
  categoryName: string | undefined,
  dayIndex: number
): string {
  const msgs = buildCategoryConversionMessages(categoryName);
  if (dayIndex <= 0) return msgs.day1;
  if (dayIndex === 1) return msgs.day2;
  return msgs.day3;
}

function dispatchCategoryConversionNotification(params: {
  userCategory?: string;
  dayIndex?: number;
  hasSubscribed?: boolean;
}) {
  if (params.hasSubscribed) return null;
  const payload = {
    category: params.userCategory || 'general',
    day: params.dayIndex ?? 0,
    message: getConversionNotificationByDay(
      params.userCategory,
      params.dayIndex ?? 0
    ),
  };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('gayatri:conversion-notification', { detail: payload })
    );
  }
  return payload;
}

export function Prime99Payment({
  compact = false,
  bellPayment = false,
  userCategory,
  conversionDay = 0,
  hasSubscribed = false,
}: {
  bellPayment?: boolean;
  compact?: boolean;
  userCategory?: string;
  conversionDay?: number;
  hasSubscribed?: boolean;
}) {
  const [amount, setAmount] = useState<number>(
    bellPayment ? PLAN_349_AMOUNT : FULL_PACKAGE_AMOUNT || CHAT_PACKAGE_AMOUNT || PLAN_349_AMOUNT
  );
  const [details, setDetails] = useState(false);
  const [fullDetails, setFullDetails] = useState(false);
  const [selectedPlanLabel, setSelectedPlanLabel] = useState<string>('₹349 ప్లాన్ - 3 నెలలు');

  useEffect(() => {
    dispatchCategoryConversionNotification({
      userCategory,
      dayIndex: conversionDay,
      hasSubscribed,
    });
  }, [userCategory, conversionDay, hasSubscribed]);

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
        మెంబర్షిప్ ప్లాన్స్ - గాయత్రీ వన్ ({selectedPlanLabel})
      </Button>

      <MembershipEvidenceForm key={amount} amount={amount} />

      <Dialog open={details} onOpenChange={setDetails}>
        <DialogContent
          className="max-h-[85svh] overflow-y-auto space-y-4"
          aria-describedby={undefined}
        >
          <DialogTitle>మెంబర్షిప్ ప్లాన్స్ - గాయత్రీ వన్</DialogTitle>

          <div className="rounded-md border p-3 space-y-2 text-sm">
            <p className="font-semibold">ఫ్రీ నియమాలు :</p>
            <p>{FREE_RULES_TEXT}</p>
            <p className="font-semibold pt-1">గాయత్రి వన్ నియమాలు :</p>
            <ul className="list-disc pl-5 space-y-1">
              {GAYATRI_ONE_RULES.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-md border p-3 space-y-2">
            <Button
              variant={amount === 0 ? 'default' : 'outline'}
              className="w-full justify-start"
              onClick={() => handleSelectPlan(0, 'FREE ప్లాన్')}
            >
              1. FREE ప్లాన్
            </Button>
            <ul className="list-disc pl-5 text-sm space-y-1">
              {FREE_PLAN_ITEMS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-md border p-3 space-y-2">
            <Button
              variant={amount === PLAN_349_AMOUNT ? 'default' : 'outline'}
              className="w-full justify-start"
              onClick={() =>
                handleSelectPlan(PLAN_349_AMOUNT, '₹349 ప్లాన్ - 3 నెలలు', true)
              }
            >
              2. ₹349 ప్లాన్ - 3 నెలలు
            </Button>
            <ul className="list-disc pl-5 text-sm space-y-1">
              {PRO_349_PLAN_ITEMS.map((item) => (
                <li key={item}>{item}</li>
              ))}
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
          <ul className="list-disc pl-5 text-sm space-y-1">
            {PRO_349_PLAN_ITEMS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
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

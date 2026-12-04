import { useState } from 'react';
import { PaymentScanner } from '@/components/PaymentScanner';
import { MembershipEvidenceForm } from '@/components/MembershipEvidenceForm';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { CHAT_PACKAGE_AMOUNT, FULL_PACKAGE_AMOUNT } from '@/lib/vehicle-packages';

const PLAN_349_AMOUNT = 349;

type UserRoleCategory = 'plumber' | 'electrician' | 'mestri' | 'vehicle';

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

const ROLE_LABELS: Record<UserRoleCategory, string> = {
  plumber: 'ప్లంబర్',
  electrician: 'ఎలక్ట్రిషన్',
  mestri: 'మేస్త్రి',
  vehicle: 'వెహికల్ / డ్రైవర్',
};

const ROLE_CONVERSION_DAYS: Record<
  UserRoleCategory,
  { day: string; text: string }[]
> = {
  plumber: [
    {
      day: 'Day 1 - SOFT గా',
      text: '🙏 Annayya, meeru PLUMBER kada — kotha kotha illu chala mandi kadutunnaru, intakumunde vere vallaku plumber pani dorikindi! Mee PROFILE PHOTO petti SUBSCRIBE chesthe meeku daily plumber panulu dorukutayi!',
    },
    {
      day: 'Day 2 - బతిమాలినట్టు',
      text: 'Annayya, plumber panulu miss avvakudadu ante — 2 nimishalu okka PHOTO petti SUBSCRIBE cheyandi! SUBSCRIBE cheyakapothe mee post PENDING lone untundi, PLEASE! 🙏',
    },
    {
      day: 'Day 3 - EMOTIONAL గా',
      text: 'Gatha 3 rojula nundi mee kosam WAIT chestunnam Annayya — kotha illa panula kosam chala mandi adugutunnaru, meeru SUBSCRIBE chesthe ne mee post LIVE cheyagalam — kshaminchandi ila adugutunnanduku!',
    },
  ],
  electrician: [
    {
      day: 'Day 1 - SOFT గా',
      text: '🙏 Annayya, meeru ELECTRICIAN kada — intakumunde vere vallaku electrical pani dorikindi, kotha illu & wiring works vasthunnayi! Okkasari PHOTO petti SUBSCRIBE chesthe meeku fast ga panulu dorukutayi!',
    },
    {
      day: 'Day 2 - బతిమాలినట్టు',
      text: 'Annayya, electrician panulu vere vallaki vellipokunda — 2 nimishalu okka PHOTO petti SUBSCRIBE cheyandi! SUBSCRIBE cheyakapothe mee post PENDING lone untundi, PLEASE! 🙏',
    },
    {
      day: 'Day 3 - EMOTIONAL గా',
      text: 'Gatha 3 rojula nundi mee kosam WAIT chestunnam Annayya — meeru SUBSCRIBE chesthe ne mee post LIVE chesi panulu ippinchagalam — kshaminchandi ila adugutunnanduku!',
    },
  ],
  mestri: [
    {
      day: 'Day 1 - SOFT గా',
      text: '🙏 Annayya, meeru MESTRI kada — intakumunde okariki pedda illu dorikindi, ma dwara ataniki chala happy ga undi! Mee PHOTO petti SUBSCRIBE chesthe meeku kuda manchi panulu dorukutayi!',
    },
    {
      day: 'Day 2 - బతిమాలినట్టు',
      text: 'Annayya, pedda illu / building panulu miss avvakudadu ante — 2 nimishalu okka PHOTO petti SUBSCRIBE cheyandi! SUBSCRIBE cheyakapothe mee post PENDING lone untundi, PLEASE! 🙏',
    },
    {
      day: 'Day 3 - EMOTIONAL గా',
      text: 'Gatha 3 rojula nundi mee kosam WAIT chestunnam Annayya — meeru SUBSCRIBE chesthe ne mee post LIVE cheyagalam — kshaminchandi ila adugutunnanduku!',
    },
  ],
  vehicle: [
    {
      day: 'Day 1 - SOFT గా',
      text: '🙏 Annayya, meeru VEHICLE lo unnara — intakumunde okariki RETURN TRIP dorikindi! Mee PHOTO petti SUBSCRIBE chesthe meeku kuda load / trip fast ga dorukutundi!',
    },
    {
      day: 'Day 2 - బతిమాలినట్టు',
      text: 'Annayya, return trip & load avakashalu miss avvakudadu ante — 2 nimishalu okka PHOTO petti SUBSCRIBE cheyandi! SUBSCRIBE cheyakapothe mee post PENDING lone untundi, PLEASE! 🙏',
    },
    {
      day: 'Day 3 - EMOTIONAL గా',
      text: 'Gatha 3 rojula nundi mee kosam WAIT chestunnam Annayya — meeru SUBSCRIBE chesthe ne mee post LIVE cheyagalam — kshaminchandi ila adugutunnanduku!',
    },
  ],
};

function getRoleConversionMessage(role: UserRoleCategory, dayIndex: number) {
  const list = ROLE_CONVERSION_DAYS[role] || ROLE_CONVERSION_DAYS.plumber;
  if (dayIndex <= 0) return list[0];
  if (dayIndex === 1) return list[1];
  return list[2];
}

export function Prime99Payment({
  compact = false,
  bellPayment = false,
}: {
  bellPayment?: boolean;
  compact?: boolean;
}) {
  const [amount, setAmount] = useState<number>(
    bellPayment ? PLAN_349_AMOUNT : FULL_PACKAGE_AMOUNT || CHAT_PACKAGE_AMOUNT || PLAN_349_AMOUNT
  );
  const [details, setDetails] = useState(false);
  const [fullDetails, setFullDetails] = useState(false);
  const [selectedPlanLabel, setSelectedPlanLabel] = useState<string>('₹349 ప్లాన్ - 3 నెలలు');
  const [selectedRole, setSelectedRole] = useState<UserRoleCategory>('plumber');
  const [conversionDay, setConversionDay] = useState<number>(0);

  const activeMessage = getRoleConversionMessage(selectedRole, conversionDay);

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
      <div className="rounded-md border p-3 space-y-2 bg-muted/20">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(ROLE_LABELS) as UserRoleCategory[]).map((roleKey) => (
            <Button
              key={roleKey}
              type="button"
              size="sm"
              variant={selectedRole === roleKey ? 'default' : 'outline'}
              className="h-7 px-2.5 text-xs"
              onClick={() => setSelectedRole(roleKey)}
            >
              {ROLE_LABELS[roleKey]}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-xs font-semibold">
            యూజర్ కన్వర్షన్ ({ROLE_LABELS[selectedRole]} • {activeMessage.day})
          </p>
          <div className="flex gap-1">
            <Button
              type="button"
              size="sm"
              variant={conversionDay === 0 ? 'default' : 'outline'}
              className="h-7 px-2 text-xs"
              onClick={() => setConversionDay(0)}
            >
              Day 1
            </Button>
            <Button
              type="button"
              size="sm"
              variant={conversionDay === 1 ? 'default' : 'outline'}
              className="h-7 px-2 text-xs"
              onClick={() => setConversionDay(1)}
            >
              Day 2
            </Button>
            <Button
              type="button"
              size="sm"
              variant={conversionDay >= 2 ? 'default' : 'outline'}
              className="h-7 px-2 text-xs"
              onClick={() => setConversionDay(2)}
            >
              Day 3
            </Button>
          </div>
        </div>
        <p className="text-xs font-medium break-words">{activeMessage.text}</p>
      </div>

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

          <div className="rounded-md border p-3 space-y-2 text-sm bg-muted/20">
            <p className="font-semibold">
              యూజర్ కన్వర్షన్ ({ROLE_LABELS[selectedRole]} - Day 1 to Day 3):
            </p>
            <div className="space-y-2">
              {ROLE_CONVERSION_DAYS[selectedRole].map((item) => (
                <div key={item.day} className="rounded border bg-background p-2 space-y-1">
                  <p className="text-xs font-semibold">{item.day}</p>
                  <p className="text-xs break-words">{item.text}</p>
                </div>
              ))}
            </div>
          </div>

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

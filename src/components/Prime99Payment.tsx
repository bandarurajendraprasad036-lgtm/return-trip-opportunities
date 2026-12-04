import { useRef, useState } from 'react';
import { MessageCircle, Plus, Share2 } from 'lucide-react';
import { PaymentScanner } from '@/components/PaymentScanner';
import { MembershipEvidenceForm } from '@/components/MembershipEvidenceForm';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { CHAT_PACKAGE_AMOUNT, FULL_PACKAGE_AMOUNT } from '@/lib/vehicle-packages';

const PLAN_349_AMOUNT = 349;
const GAYATRI_POSTER_URL = '/gayatri-one-poster.png';
const GAYATRI_WEBSITE_LINK = 'https://www.gayatrione.com';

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

const FOLLOW_UP_MESSAGES = [
  {
    day: 'Day 1 - SOFT గా',
    text: '🙏 Annayya, mee PROFILE PHOTO inka UPLOAD cheyaledu - okkasari PHOTO petti SUBSCRIBE chesthe - mee post andariki FAST ga kanipistundi!',
  },
  {
    day: 'Day 2 - బతిమాలినట్టు',
    text: 'Meeru SUBSCRIBE cheyakapothe - mee post PENDING lone untundi Annayya - 2 nimishalu - okka PHOTO petti SUBSCRIBE cheyandi - PLEASE! 🙏',
  },
  {
    day: 'Day 3 - EMOTIONAL గా',
    text: 'Gatha 3 rojula nundi mee kosam WAIT chestunnam - meeru SUBSCRIBE chesthe ne - mee post LIVE cheyagalam - kshaminchandi - ila adugutunnanduku!',
  },
];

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
  const [adminChatOpen, setAdminChatOpen] = useState(false);
  const [adminMessage, setAdminMessage] = useState('');
  const [screenshots, setScreenshots] = useState<string[]>([]);
  const [shareFallbackNotice, setShareFallbackNotice] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const handleDownloadPoster = () => {
    if (typeof document === 'undefined') return;
    const link = document.createElement('a');
    link.href = GAYATRI_POSTER_URL;
    link.download = 'gayatri-one-poster.png';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopyWebsiteLink = async () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(GAYATRI_WEBSITE_LINK);
        return;
      } catch {
        // క్లిప్‌బోర్డ్ యాక్సెస్ అందుబాటులో లేకపోతే ఫాల్‌బ్యాక్ వాడతాము
      }
    }
    if (typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.value = GAYATRI_WEBSITE_LINK;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
  };

  const handleSharePoster = async (whatsappOnly = false) => {
    setShareFallbackNotice(false);

    try {
      const response = await fetch(GAYATRI_POSTER_URL);
      if (response.ok && typeof navigator !== 'undefined' && navigator.share) {
        const blob = await response.blob();
        const file = new File([blob], 'gayatri-one-poster.png', {
          type: blob.type || 'image/png',
        });

        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
          });
          return;
        }
      }
    } catch {
      // ఇమేజ్ ఫైల్ షేర్ సాధ్యం కాకపోతే కింద ఫాల్‌బ్యాక్ సూచన చూపిస్తాము
    }

    if (whatsappOnly && typeof window !== 'undefined') {
      const waUrl = `https://wa.me/?text=${encodeURIComponent(GAYATRI_WEBSITE_LINK)}`;
      window.open(waUrl, '_blank', 'noopener,noreferrer');
      setShareFallbackNotice(true);
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          url: GAYATRI_WEBSITE_LINK,
        });
        setShareFallbackNotice(true);
        return;
      } catch {
        // యూజర్ షేర్ క్యాన్సిల్ చేస్తే ఫాల్‌బ్యాక్ సూచన చూపిస్తాము
      }
    }

    setShareFallbackNotice(true);
  };

  const handleScreenshotChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const urls = files.map((file) => URL.createObjectURL(file));
    setScreenshots((prev) => [...prev, ...urls]);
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

          <div className="rounded-md border p-3 space-y-3">
            <div className="flex items-center gap-3">
              <img
                src={GAYATRI_POSTER_URL}
                alt="గాయత్రీ వన్ పోస్టర్"
                className="h-24 w-20 shrink-0 rounded-md border object-cover"
              />
              <div className="flex-1 space-y-2">
                <p className="text-sm font-semibold">గాయత్రీ వన్ పోస్టర్</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => handleSharePoster(false)}
                  >
                    <Share2 className="h-4 w-4" />
                    షేర్
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => handleSharePoster(true)}
                  >
                    WhatsApp షేర్
                  </Button>
                </div>
              </div>
            </div>

            {shareFallbackNotice && (
              <div className="rounded-md border border-dashed p-2.5 text-xs space-y-2 bg-muted/40">
                <p>
                  {GAYATRI_WEBSITE_LINK} — ఫోటో డౌన్‌లోడ్ చేసుకోండి.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDownloadPoster}
                  >
                    ఫోటో డౌన్‌లోడ్
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopyWebsiteLink}
                  >
                    {GAYATRI_WEBSITE_LINK} లింక్ కాపీ
                  </Button>
                </div>
              </div>
            )}

            <div className="border-t pt-3 space-y-1.5">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex-1 justify-start gap-2"
                  onClick={() => setAdminChatOpen((prev) => !prev)}
                >
                  <MessageCircle className="h-4 w-4" />
                  చాట్ విత్ అడ్మిన్
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  aria-label="స్క్రీన్ షాట్లు జోడించండి"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Plus className="h-4 w-4" />
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleScreenshotChange}
                />
              </div>
              <p className="text-xs font-light text-muted-foreground">
                మీరు షేర్ చేసిన స్క్రీన్ షాట్లు ఇక్కడ పేస్ట్ చేయండి
              </p>

              {screenshots.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {screenshots.map((src, index) => (
                    <img
                      key={index}
                      src={src}
                      alt={`స్క్రీన్ షాట్ ${index + 1}`}
                      className="h-14 w-14 rounded border object-cover"
                    />
                  ))}
                </div>
              )}

              {adminChatOpen && (
                <div className="space-y-2 pt-2">
                  <textarea
                    rows={2}
                    value={adminMessage}
                    onChange={(e) => setAdminMessage(e.target.value)}
                    placeholder="అడ్మిన్‌కు మీ సందేశం రాయండి..."
                    className="w-full rounded-md border bg-background p-2 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setAdminMessage('');
                      setAdminChatOpen(false);
                    }}
                  >
                    అడ్మిన్‌కు పంపండి
                  </Button>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-md border p-3 space-y-2 text-sm bg-muted/20">
            <p className="font-semibold">కస్టమర్ ఫాలో-అప్ రిమైండర్లు (Day 1 - Day 3):</p>
            <div className="space-y-2">
              {FOLLOW_UP_MESSAGES.map((item) => (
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

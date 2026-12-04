import { useState } from 'react';
import { Copy, Download, Share2 } from 'lucide-react';
import { PaymentScanner } from '@/components/PaymentScanner';
import { MembershipEvidenceForm } from '@/components/MembershipEvidenceForm';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { CHAT_PACKAGE_AMOUNT, FULL_PACKAGE_AMOUNT } from '@/lib/vehicle-packages';

const PLAN_349_AMOUNT = 349;
const PLAN_649_AMOUNT = 649;
const GAYATRI_POSTER_URL = '/gayatri-one-poster.png';
const GAYATRI_WEBSITE_LINK = 'https://www.gayatrione.com';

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
  const [selectedPlanLabel, setSelectedPlanLabel] = useState<string>('₹349 ప్లాన్ - 3 నెలలు');
  const [copiedLink, setCopiedLink] = useState(false);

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

  const handleCopyLink = async () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(GAYATRI_WEBSITE_LINK);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2500);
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
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleSharePoster = async () => {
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
      // ఇమేజ్ షేర్ సాధ్యం కాకపోతే కింద ఉన్న డౌన్‌లోడ్ & లింక్ ఆప్షన్లను వాడవచ్చు
    }

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          url: GAYATRI_WEBSITE_LINK,
        });
      } catch {
        // యూజర్ షేర్ క్యాన్సిల్ చేస్తే ఇక్కడ ఆగిపోతుంది
      }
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

          {/* గాయత్రీ వన్ పోస్టర్ & షేర్ సూచన */}
          <div className="rounded-md border p-3 space-y-3">
            <div className="flex items-center gap-3">
              <img
                src={GAYATRI_POSTER_URL}
                alt="గాయత్రీ వన్ పోస్టర్"
                className="h-24 w-20 shrink-0 rounded-md border object-cover"
              />
              <div className="flex-1 space-y-2">
                <p className="text-sm font-semibold">గాయత్రీ వన్ పోస్టర్</p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="gap-1.5"
                  onClick={handleSharePoster}
                >
                  <Share2 className="h-4 w-4" />
                  పోస్టర్ షేర్ చేయండి
                </Button>
              </div>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              ఒకవేళ పోస్టర్ షేర్ కాకపోతే పోస్టర్‌ను డౌన్‌లోడ్ చేసుకొని{' '}
              <span className="font-medium text-foreground">
                {GAYATRI_WEBSITE_LINK}
              </span>{' '}
              లింక్ పెట్టి 4 గ్రూపులతో పాటు మీ స్టేటస్‌లో షేర్ చేయండి.
            </p>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={handleDownloadPoster}
              >
                <Download className="h-4 w-4" />
                పోస్టర్ డౌన్‌లోడ్
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={handleCopyLink}
              >
                <Copy className="h-4 w-4" />
                {copiedLink ? 'లింక్ కాపీ అయింది' : 'లింక్ కాపీ చేయండి'}
              </Button>
            </div>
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
              <li>చూడడం ఫ్రీ, చాట్ ఫ్రీ.</li>
              <li>పేరు, ఫోటో, మొబైల్ నెంబర్ డిస్ప్లే కాదు.</li>
              <li>లొకేషన్, Live Location రాదు.</li>
              <li>Voice Call, Video Call రాదు.</li>
            </ul>
          </div>

          {/* 2. ₹349 ప్లాన్ - 3 నెలలు */}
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
              <li>పోస్ట్ చేస్తే అప్పటికప్పుడు పోస్ట్ అవుతుంది (డిలే లేదు).</li>
              <li>పేరు, ఫోటో, మొబైల్ నెంబర్ డిస్ప్లే అవుతుంది.</li>
              <li>Voice Call, Video Call చేయొచ్చు.</li>
              <li>Live Location రాదు.</li>
            </ul>
          </div>

          {/* 3. ₹649 ప్లాన్ - 3 నెలలు */}
          <div className="rounded-md border p-3 space-y-2">
            <Button
              variant={amount === PLAN_649_AMOUNT ? 'default' : 'outline'}
              className="w-full justify-start"
              onClick={() =>
                handleSelectPlan(PLAN_649_AMOUNT, '₹649 ప్లాన్ - 3 నెలలు', true)
              }
            >
              3. ₹649 ప్లాన్ - 3 నెలలు
            </Button>
            <ul className="list-disc pl-5 text-sm space-y-1">
              <li>పోస్ట్ చేస్తే అప్పటికప్పుడు పోస్ట్ అవుతుంది (డిలే లేదు).</li>
              <li>పేరు, ఫోటో, మొబైల్ నెంబర్ డిస్ప్లే అవుతుంది.</li>
              <li>Voice Call, Video Call చేయొచ్చు.</li>
              <li>Live Location మరియు పూర్తి ట్రిప్ వివరాలు వస్తాయి.</li>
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
            <p className="text-sm">
              ₹649 (3 నెలలు) ప్లాన్‌లో తక్షణ పోస్ట్, పేరు/ఫోటో/నెంబర్ డిస్ప్లే, చాట్, Voice/Video Call మరియు Live Location సదుపాయాలు ఉంటాయి.
            </p>
          ) : (
            <p className="text-sm">
              ₹349 (3 నెలలు) ప్లాన్‌లో తక్షణ పోస్ట్, పేరు/ఫోటో/నెంబర్ డిస్ప్లే, చాట్ మరియు Voice/Video Call సదుపాయాలు ఉంటాయి; Live Location రాదు.
            </p>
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

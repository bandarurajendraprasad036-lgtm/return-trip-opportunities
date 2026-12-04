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

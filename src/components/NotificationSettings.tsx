import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Briefcase,
  Copy,
  MapPin,
  MessageSquareHeart,
  Truck,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useBellSound } from '@/lib/use-bell-sound';
import { playTapBell } from '@/lib/bell';

const SWIGGY_BELL_SOUND_URL = 'http://swiggy-bell.mp3';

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

export function NotificationSettings() {
  const { muted, volume, selectVolume, change } = useBellSound();

  // మొదటిసారి స్విగ్గీ బెల్ డీఫాల్ట్‌గా ఆన్‌లో ఉంటుంది; తర్వాత ఆన్/ఆఫ్ మార్చుకోవచ్చు
  const [swiggyBellOn, setSwiggyBellOn] = useState(true);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const swiggyAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = new Audio(SWIGGY_BELL_SOUND_URL);
    audio.preload = 'none';
    swiggyAudioRef.current = audio;

    return () => {
      audio.pause();
      swiggyAudioRef.current = null;
    };
  }, []);

  const handleToggleSwiggyBell = () => {
    const nextState = !swiggyBellOn;
    setSwiggyBellOn(nextState);

    if (nextState && swiggyAudioRef.current) {
      swiggyAudioRef.current.currentTime = 0;
      void swiggyAudioRef.current.play().catch(() => {
        // బ్రౌజర్ ఆడియో ప్లే నిబంధన వల్ల ఎర్రర్ వస్తే సైలెంట్‌గా వదిలేస్తాము
      });
    }
  };

  const handleCopyMessage = async (text: string, index: number) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedIndex(index);
        setTimeout(() => setCopiedIndex(null), 2000);
        return;
      } catch {
        // క్లిప్‌బోర్డ్ యాక్సెస్ అందుబాటులో లేకపోతే ఫాల్‌బ్యాక్ వాడతాము
      }
    }

    if (typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.value = text;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
    }
  };

  return (
    <section className="space-y-4 border-y py-4">
      <div className="flex items-center justify-between gap-3">
        <span id="dashboard-notification-sound" className="text-lg font-bold">
          నోటిఫికేషన్ గంట శబ్దం
        </span>
        <Button
          role="switch"
          aria-checked={!muted}
          aria-labelledby="dashboard-notification-sound"
          variant={muted ? 'outline' : 'default'}
          className="min-h-12 min-w-24 shrink-0"
          onClick={() => change(muted)}
        >
          {muted ? <VolumeX /> : <Volume2 />}
          {muted ? 'ఆఫ్' : 'ఆన్'}
        </Button>
      </div>

      <p className="text-base">
        ఒకే గాయత్రి వన్ గంట — ఫోన్ కాల్ లాగా 30 సెకన్లు మోగుతుంది.
      </p>

      <div
        role="radiogroup"
        aria-label="గంట శబ్దం ఎంత"
        className="grid grid-cols-2 gap-2"
        data-subscription-exempt
      >
        {(
          [
            ['high', 'గట్టిగా'],
            ['low', 'తక్కువగా'],
          ] as const
        ).map(([id, label]) => (
          <Button
            key={id}
            role="radio"
            aria-checked={volume === id}
            variant={volume === id ? 'default' : 'outline'}
            className="min-h-14 text-lg"
            onClick={() => {
              selectVolume(id);
              setTimeout(playTapBell, 0);
            }}
          >
            <Volume2 className="shrink-0" />
            {label}
          </Button>
        ))}
      </div>

      <p className="text-sm text-muted-foreground">
        ఆఫ్ చేసినా నోటిఫికేషన్ ఆగదు; గంట శబ్దం మాత్రమే ఆగుతుంది.
      </p>

      {/* స్విగ్గీ బెల్ ఆన్ / ఆఫ్ కంట్రోల్ */}
      <div className="rounded-md border p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Bell className="h-4 w-4 text-primary" />
            <span>స్విగ్గీ బెల్ (Swiggy Bell) — ఆన్ / ఆఫ్</span>
          </div>
          <Button
            type="button"
            variant={swiggyBellOn ? 'default' : 'outline'}
            size="sm"
            className="gap-1.5"
            onClick={handleToggleSwiggyBell}
          >
            {swiggyBellOn ? (
              <>
                <Volume2 className="h-4 w-4" />
                ఆన్ (సౌండ్ + నోటిఫికేషన్)
              </>
            ) : (
              <>
                <VolumeX className="h-4 w-4" />
                ఆఫ్ (సౌండ్ ఆఫ్ — నోటిఫికేషన్ వస్తుంది)
              </>
            )}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          మొదటిసారి డీఫాల్ట్‌గా ఆన్‌లో ఉంటుంది; తర్వాత ఆన్/ఆఫ్ మార్చుకోవచ్చు. నోటిఫికేషన్ పూర్తిగా ఆఫ్ చేసే ఆప్షన్ లేదు.
        </p>
      </div>

      {/* 1. లోకల్ గూడ్స్ — టన్నుల & నోటిఫికేషన్ పాయింట్లు */}
      <div className="rounded-md border p-3 space-y-1.5 text-sm">
        <div className="flex items-center gap-1.5 font-semibold">
          <Truck className="h-4 w-4" />
          <h3>1. లోకల్ గూడ్స్ — టన్నుల &amp; నోటిఫికేషన్ పాయింట్లు</h3>
        </div>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            వెహికల్ పేరు/సంఖ్య కాకుండా టన్నుల (Ton) సామర్థ్యం ఆధారంగా తీసుకోవాలి — లోడ్ సామర్థ్యం / ఓవర్‌లోడ్ ప్రకారం &ldquo;2 టన్నుల వెహికల్ అవసరం&rdquo;, &ldquo;3 టన్నుల వెహికల్ అవసరం&rdquo; అని నోటిఫికేషన్ వెళ్లాలి.
          </li>
          <li>
            వ్యాపారి/కస్టమర్ వెహికల్ బుక్ చేసుకున్న తర్వాత కూడా ఆ వివరాలు అలాగే ఉండాలి.
          </li>
          <li>
            లోకల్‌లో ఎక్కడి నుండి ఎక్కడి వరకు టైప్ చేసి పక్కన బెల్ 🔔 కొట్టగానే, ఆ ఏరియాలో ఉన్న 5 వెహికల్స్‌కు ఆటోమేటిక్‌గా నోటిఫికేషన్ వెళ్లాలి.
          </li>
          <li>
            20% రేడియస్ రూల్ ప్రకారం మంచిర్యాల నుండి గోదావరిఖని 30KM అయితే, 6KM చుట్టూ ఉన్న వెహికల్స్‌కు నోటిఫికేషన్ వెళ్తుంది.
          </li>
          <li>
            లోకల్ గూడ్స్ అయినా పాన్ ఇండియా రూల్ వర్తిస్తుంది — ఇండియాలో ఎక్కడైనా లోకల్ 20% పరిధిలో పనిచేస్తుంది.
          </li>
          <li>
            లోకల్ ఏరియాలో వెహికల్ ఓనర్లు, వ్యాపారస్తులు ఇద్దరికీ నోటిఫికేషన్ వెళ్తుంది.
          </li>
          <li>
            లోకల్ గూడ్స్‌కు కూడా స్విగ్గీ బెల్ తప్పనిసరి — బెల్ సౌండ్‌తో పాటు స్క్రీన్ పైన నోటిఫికేషన్ వస్తుంది.
          </li>
          <li>
            హిస్టరీ క్లియర్ చేసినా లోకల్ నోటిఫికేషన్ మళ్ళీ ఆటోమేటిక్‌గా వస్తుంది.
          </li>
        </ul>
      </div>

      {/* 2. రిటర్న్ — టన్నుల & నోటిఫికేషన్ పాయింట్లు */}
      <div className="rounded-md border p-3 space-y-1.5 text-sm">
        <div className="flex items-center gap-1.5 font-semibold">
          <Truck className="h-4 w-4" />
          <h3>2. రిటర్న్ — టన్నుల &amp; నోటిఫికేషన్ పాయింట్లు</h3>
        </div>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            రిటర్న్‌లో హైదరాబాద్ చార్మినార్ నుండి వ్యాపారస్తుడి లొకేషన్ వరకు KG/Ton/A to Z సెలెక్ట్ చేసి బెల్ 🔔 కొట్టగానే, ఆ రోడ్డుకు సంబంధించిన వెహికల్స్ అన్నిటికీ నోటిఫికేషన్ వెళ్తుంది.
          </li>
          <li>
            ఉదాహరణకు వైజాగ్ నుండి మంచిర్యాల వచ్చే వెహికల్ ఉన్నప్పుడు, ఆ రూట్ మధ్యలో ఉన్న ఊరు (అనకాపల్లి వంటి ఊరు) నుండి అదే వైజాగ్–మంచిర్యాల రూట్‌లో ఎవరు అప్లై చేసినా ఈ వెహికల్స్ ఉన్నాయని డిస్‌ప్లే కావాలి.
          </li>
          <li>
            మంచిర్యాల నుండి హైదరాబాద్ వెళ్లి, రిటర్న్‌లో హైదరాబాద్ నుండి మంచిర్యాల వస్తున్న వెహికల్ సిద్దిపేట దాటిన తర్వాత 10 నుండి 15KM దూరంలో ఉన్నప్పుడు, సిద్దిపేట నుండి మందమర్రి లేదా బెల్లంపల్లి కావాలని ఎవరైనా అడిగితే ఆ వెహికల్ ఓనర్‌కు ఆటోమేటిక్‌గా సింక్ నోటిఫికేషన్ వెళ్లాలి; ఇద్దరూ (వెహికల్ ఓనర్, సిద్దిపేట వ్యక్తి) పరస్పరం ఫోన్/కాల్ చేసుకుని మాట్లాడుకునే విధంగా ఉండాలి.
          </li>
          <li>
            20% రేడియస్ ప్రకారం హైదరాబాద్ నుండి మంచిర్యాల 250KM అయితే, రూట్ చుట్టూ 50KM పరిధిలో ఉన్న రిటర్న్ వెహికల్స్ అందరికీ నోటిఫికేషన్ వెళ్తుంది.
          </li>
          <li>
            1400KM రూట్ అయితే 280KM పరిధిలో 20% లెక్కన రిటర్న్ నోటిఫికేషన్ వెళ్తుంది.
          </li>
          <li>
            రూట్ ముందే డిసైడ్ చేసి, రెగ్యులర్‌గా వచ్చే రిటర్న్ వెహికల్స్‌కు ఆటోమేటిక్ నోటిఫికేషన్ వస్తుంది.
          </li>
          <li>
            రిటర్న్ వెహికల్ ఓనర్లకు స్విగ్గీ బెల్ తప్పనిసరి — ఆన్ లో ఉంటే సౌండ్ + నోటిఫికేషన్ వస్తుంది; ఆఫ్ లో ఉంటే సౌండ్ ఆఫ్ అయి నోటిఫికేషన్ మాత్రమే వస్తుంది.
          </li>
          <li>
            రిటర్న్‌కు నోటిఫికేషన్ పూర్తిగా ఆఫ్ చేసే ఆప్షన్ లేదు.
          </li>
        </ul>
      </div>

      {/* 3. అడ్వాన్స్ రిటర్న్ — టన్నుల & నోటిఫికేషన్ పాయింట్లు */}
      <div className="rounded-md border p-3 space-y-1.5 text-sm">
        <div className="flex items-center gap-1.5 font-semibold">
          <Truck className="h-4 w-4" />
          <h3>3. అడ్వాన్స్ రిటర్న్ — టన్నుల &amp; నోటిఫికేషన్ పాయింట్లు</h3>
        </div>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            అడ్వాన్స్‌లో టన్నుల (Ton) సామర్థ్యం + ఎక్కడి నుండి + ఎక్కడి వరకు + Date పెట్టి బెల్ 🔔 కొట్టగానే, ఆ Date కు ఆ రూట్‌లో ఉన్న వెహికల్స్ అన్నిటికీ నోటిఫికేషన్ వెళ్తుంది; బుక్ చేసిన తర్వాత కూడా వివరాలు అలాగే ఉండాలి.
          </li>
          <li>
            అడ్వాన్స్‌కు కూడా Date వైస్ ఆ ఏరియా చుట్టూ 20% రేడియస్ పరిధిలో నోటిఫికేషన్ వర్తిస్తుంది.
          </li>
          <li>
            అడ్వాన్స్ రిటర్న్ కూడా పాన్ ఇండియా — ఇండియాలో ఎక్కడి నుండి ఎక్కడికి అయినా పనిచేస్తుంది.
          </li>
          <li>
            సర్వీస్ ప్రొవైడర్లు, జాబ్, బిజినెస్ కోసం అడ్వాన్స్ బుకింగ్ చేసే అందరికీ స్విగ్గీ బెల్ తప్పనిసరి.
          </li>
          <li>
            మొదటిసారి అందరికీ బెల్ డీఫాల్ట్‌గా ఆన్‌లో ఉంటుంది; తర్వాత కామన్ నోటిఫికేషన్‌కు మార్చుకోవచ్చు.
          </li>
          <li>
            అడ్వాన్స్‌లో కూడా హిస్టరీ క్లియర్ అయినా నోటిఫికేషన్ ఆటోమేటిక్‌గా మళ్ళీ వస్తుంది.
          </li>
        </ul>
      </div>

      {/* 4. జాబ్స్ — నోటిఫికేషన్ పాయింట్లు */}
      <div className="rounded-md border p-3 space-y-1.5 text-sm">
        <div className="flex items-center gap-1.5 font-semibold">
          <Briefcase className="h-4 w-4" />
          <h3>4. జాబ్స్ — నోటిఫికేషన్ పాయింట్లు</h3>
        </div>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            ఏ జాబ్ అయినా లోకల్ కావాలంటే, జాబ్ కావాలి అనేవారికి మరియు జాబ్ ఇస్తాను అనేవారికి ఇద్దరి మధ్య ఆటోమేటిక్‌గా నోటిఫికేషన్ వెళ్లాలి.
          </li>
          <li>
            కామన్ నోటిఫికేషన్‌తో పాటు స్విగ్గీ బెల్ నోటిఫికేషన్ వెళ్లాలి.
          </li>
          <li>
            డ్రైవర్ అయినా లేదా ఏ విధమైన జాబ్ కావాలన్నా — ఎవరు అప్లై చేస్తారో, ఎవరు ఇస్తారో ఇద్దరికీ ఆటోమేటిక్‌గా నోటిఫికేషన్ వెళ్లాలి.
          </li>
          <li>
            ఈరోజు జాబ్ కావాలని పెట్టి, రేపు మరో వ్యక్తి జాబ్ ఇస్తాను అంటే ఇద్దరి మధ్య సింక్ అయి ఆటోమేటిక్‌గా నోటిఫికేషన్ వెళ్లాలి.
          </li>
          <li>
            &ldquo;ఎక్కడైనా జాబ్ చేస్తాను&rdquo; అంటే ఎక్కడైనా జాబ్ నోటిఫికేషన్ వస్తుంది; &ldquo;మంచిర్యాలలో చేస్తాను&rdquo; అంటే మంచిర్యాల ప్రాంతానికి సంబంధించిన నోటిఫికేషన్ మాత్రమే వెళ్లాలి.
          </li>
        </ul>
      </div>

      {/* 5. సర్వీస్ ప్రొవైడర్స్ — నోటిఫికేషన్ పాయింట్లు */}
      <div className="rounded-md border p-3 space-y-1.5 text-sm">
        <div className="flex items-center gap-1.5 font-semibold">
          <Wrench className="h-4 w-4" />
          <h3>5. సర్వీస్ ప్రొవైడర్స్ — నోటిఫికేషన్ పాయింట్లు</h3>
        </div>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            ప్లంబర్ అయినా, ఎలక్ట్రిషన్ అయినా ఆ ఊరు/ప్రాంతానికి ఆటోమేటిక్‌గా సింక్ కాగానే స్విగ్గీ బెల్‌తో పాటు నోటిఫికేషన్ వెళ్లాలి.
          </li>
        </ul>
      </div>

      {/* 6. కామన్ నోటిఫికేషన్ & స్విగ్గీ బెల్ రూల్స్ */}
      <div className="rounded-md border p-3 space-y-1.5 text-sm">
        <div className="flex items-center gap-1.5 font-semibold">
          <MapPin className="h-4 w-4" />
          <h3>6. కామన్ నోటిఫికేషన్ &amp; స్విగ్గీ బెల్ రూల్స్</h3>
        </div>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            మొదటి ఒక నెల రోజులు ఈ ఫీచర్లు/నియమాలు ఇలా ఫ్రీగా ఉండాలి.
          </li>
          <li>
            20% రేడియస్ అనేది కమిషన్ కాదు — 100KM కి 20KM చుట్టూ నోటిఫికేషన్ వెళ్లాలి (ఉదా: 250KM కి 50KM, 1400KM కి 280KM).
          </li>
          <li>
            ఇది మంచిర్యాల నుండి హైదరాబాద్ మాత్రమే కాదు — ఇండియాలో ఎక్కడి నుండి ఎక్కడికి వెళ్లినా ఇదే రూల్ (పాన్ ఇండియా).
          </li>
          <li>
            రూట్ చుట్టూ 20% పరిధిలో ఉన్న యూజర్లందరికీ, అలాగే వెహికల్ ఓనర్లు + వ్యాపారస్తులు ఇద్దరికీ నోటిఫికేషన్ వెళ్లాలి.
          </li>
          <li>
            సర్వీస్ ప్రొవైడర్లు, జాబ్ వాళ్ళు, బిజినెస్ వాళ్ళు — ఎవరికైనా స్విగ్గీ బెల్ తప్పనిసరి; మొదటిసారి డీఫాల్ట్‌గా ఆన్‌లో వెళ్లాలి, ఆ తర్వాత కామన్ నోటిఫికేషన్‌గా మార్చుకోవచ్చు.
          </li>
          <li>
            స్విగ్గీ బెల్‌లో ఆన్ / ఆఫ్ అనే రెండే ఆప్షన్లు ఉంటాయి — ఆఫ్ అంటే సౌండ్ ఆఫ్ అయి పైన స్క్రీన్ నోటిఫికేషన్ వస్తుంది; ఆన్ అంటే సౌండ్‌తో పాటు నోటిఫికేషన్ వస్తుంది.
          </li>
          <li>
            &ldquo;నోటిఫికేషన్ పూర్తిగా ఆఫ్&rdquo; అనే ఆప్షన్ లేదు — నోటిఫికేషన్ తప్పనిసరిగా రావాలి.
          </li>
          <li>
            హిస్టరీ క్లియర్ చేసినా హిస్టరీ మాత్రమే క్లియర్ అవుతుంది — నోటిఫికేషన్లు ఆటోమేటిక్‌గా మళ్ళీ వస్తాయి.
          </li>
          <li>
            స్విగ్గీ బెల్ సౌండ్ స్క్రీన్ పైనే రావాలి — అందరికీ ఒకే రూల్.
          </li>
        </ul>
      </div>

      {/* 7. కస్టమర్ ఫాలో-అప్ & మెంబర్‌షిప్ మోటివేషన్ */}
      <div className="rounded-md border p-3 space-y-2.5 text-sm">
        <div className="flex items-center gap-1.5 font-semibold">
          <MessageSquareHeart className="h-4 w-4" />
          <h3>7. కస్టమర్ ఫాలో-అప్ &amp; మెంబర్‌షిప్ మోటివేషన్</h3>
        </div>

        <p className="text-xs text-muted-foreground">
          కస్టమర్లకు ప్రతిరోజూ కాకుండా రెండు–మూడు రోజులకు ఒకసారి ఇది మన సొంత యాప్, మనకు సంబంధించింది అని మోటివేట్ చేస్తూ మెంబర్‌షిప్ &amp; సబ్‌స్క్రిప్షన్ అమౌంట్ కట్టించాలి.
        </p>

        <div className="space-y-2">
          {FOLLOW_UP_MESSAGES.map((item, idx) => (
            <div key={item.day} className="rounded-md border bg-muted/30 p-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">{item.day}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1 px-2 text-xs"
                  onClick={() => void handleCopyMessage(item.text, idx)}
                >
                  <Copy className="h-3 w-3" />
                  {copiedIndex === idx ? 'కాపీ అయింది' : 'కాపీ'}
                </Button>
              </div>
              <p className="text-xs break-words">{item.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
        }

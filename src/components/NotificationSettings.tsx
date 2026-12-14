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
import { Bell24hSetting } from '@/components/Bell24hSetting';

const SWIGGY_BELL_SOUND_URL = 'http://swiggy-bell.mp3';


export function NotificationSettings() {
  const { muted, volume, selectVolume, change } = useBellSound();

  // మొదటిసారి స్విగ్గీ బెల్ డీఫాల్ట్‌గా ఆన్‌లో ఉంటుంది; తర్వాత ఆన్/ఆఫ్ మార్చుకోవచ్చు
  const [swiggyBellOn, setSwiggyBellOn] = useState(true);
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


  return (
    <section className="space-y-4 border-y py-4">
      <Bell24hSetting />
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

    </section>
  );
        }

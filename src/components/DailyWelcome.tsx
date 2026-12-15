import { useEffect, useRef, useState } from "react";
import { MapPin, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import voice from "@/assets/gayatri-one-welcome.mp3.asset.json";
import { indianDay } from "@/lib/daily-devotional";
import { welcomeDue } from "@/lib/vehicle-experience";
import { safeLocal } from '@/lib/safe-storage';

/** Home row four: "మన ఊరు" welcome voice (auto-plays once a day) beside the location change shortcut. */
export function DailyWelcome() {
  const player = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const audio = () => {
    if (!player.current) {
      const next = new Audio(voice.url);
      next.addEventListener("playing", () => {
        setPlaying(true);
        try { safeLocal.setItem("gayatri-welcome-day", indianDay(new Date())); } catch { /* Optional persistence. */ }
      });
      next.addEventListener("pause", () => setPlaying(false));
      next.addEventListener("ended", () => setPlaying(false));
      player.current = next;
    }
    return player.current;
  };
  useEffect(() => {
    let last: string | null = null;
    try { last = safeLocal.getItem("gayatri-welcome-day"); } catch { /* Storage can be disabled. */ }
    // Browsers may block sound before a tap; the button below then plays it.
    // Only the day's first open tries to play; the day is recorded even when the browser blocks the sound.
    if (welcomeDue(last, new Date())) {
      try { safeLocal.setItem("gayatri-welcome-day", indianDay(new Date())); } catch { /* Optional persistence. */ }
      void audio().play().catch(() => {});
    }
    return () => player.current?.pause();
  }, []);
  const toggle = () => {
    const a = audio();
    if (playing) a.pause();
    else { a.currentTime = 0; void a.play().catch(() => {}); }
  };
  const changeLocation = () => {
    const input = document.getElementById("work-area");
    input?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => input?.focus(), 350);
  };
  return <div className="grid grid-cols-2 gap-3 pt-3" aria-label="మన ఊరు మరియు లొకేషన్">
    <Button type="button" variant="outline" aria-pressed={playing} onClick={toggle}
      className="h-auto min-h-20 flex-col gap-1 whitespace-normal border-2 border-gold py-3 text-base">
      {playing ? <VolumeX className="size-6" aria-hidden="true" /> : <Volume2 className="size-6" aria-hidden="true" />}
      <span className="font-extrabold">మన ఊరు</span>
      <span className="text-sm">{playing ? "ఆపండి · Stop" : "స్వాగతం వినండి"}</span>
    </Button>
    <Button type="button" variant="outline" onClick={changeLocation}
      className="h-auto min-h-20 flex-col gap-1 whitespace-normal border-2 border-gold py-3 text-base">
      <MapPin className="size-6" aria-hidden="true" />
      <span className="font-extrabold">లొకేషన్</span>
      <span className="text-sm">చేంజ్ చేసుకోండి</span>
    </Button>
  </div>;
}

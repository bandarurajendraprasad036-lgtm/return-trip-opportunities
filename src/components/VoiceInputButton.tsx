import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, MicOff } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useLanguage, type Language } from '@/lib/language';
import { canRecord, recordSpeech, type RecordPhase } from '@/lib/voice-recorder';

/** Telugu first, then English (place names are often said in English); Hindi users start with Hindi. */
export function speechLanguages(language: Language): string[] {
  const first = language === 'en' ? 'en-IN' : `${language}-IN`;
  return [...new Set([first, 'te-IN', 'en-IN'])];
}

export const cleanSpokenPlace = (text: string) => text.replace(/[.।,!?]+/gu, ' ').replace(/\s+/g, ' ').trim();

/**
 * Mic beside a text box: speak a place name ("కరీంనగర్", "Karimnagar") and it is typed in. Records on the phone
 * and turns it into text on the server, so it works the same on every Android and iPhone browser.
 */
export function VoiceInputButton({ label, onText }: { label: string; onText: (text: string) => void }) {
  const language = useLanguage();
  const [phase, setPhase] = useState<RecordPhase>('idle');
  const end = useRef<((send: boolean) => void) | null>(null);

  useEffect(() => () => { end.current?.(false); }, []);

  const toggle = async () => {
    // Second tap while recording: stop now and use what was said.
    if (end.current) { end.current(true); return; }
    if (phase === 'thinking') return;
    if (!canRecord()) {
      toast.error('ఈ బ్రౌజర్‌లో మైక్ పని చేయదు. కీబోర్డ్‌లోని మైక్ నొక్కి చెప్పండి, లేదా టైప్ చేయండి');
      return;
    }
    toast.info('ఊరి పేరు చెప్పండి… · Say the place name', { duration: 2500 });
    try {
      const said = cleanSpokenPlace(await recordSpeech(speechLanguages(language)[0]!.slice(0, 2), {
        onReady: stop => { end.current = stop; },
        onPhase: next => { if (next !== 'listening') end.current = null; setPhase(next); },
      }));
      if (said) onText(said);
      else toast.error('వినిపించలేదు. మైక్ నొక్కి ఊరి పేరు స్పష్టంగా చెప్పండి');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'మైక్ పని చేయలేదు');
    } finally {
      end.current = null;
      setPhase('idle');
    }
  };

  const listening = phase === 'listening';
  return <Button type="button" variant={listening ? 'default' : 'outline'} size="icon" className={`size-11 shrink-0 ${listening ? 'animate-pulse' : ''}`}
    aria-label={listening ? `${label} · వింటున్నాం, ఆపడానికి నొక్కండి` : phase === 'thinking' ? `${label} · వింటున్నాం…` : `${label} · మాట్లాడి టైప్ చేయండి (Voice input)`}
    aria-pressed={listening} onClick={() => void toggle()}>
    {phase === 'thinking' ? <Loader2 aria-hidden="true" className="size-5 animate-spin" />
      : listening ? <MicOff aria-hidden="true" className="size-5" /> : <Mic aria-hidden="true" className="size-5" />}
  </Button>;
}

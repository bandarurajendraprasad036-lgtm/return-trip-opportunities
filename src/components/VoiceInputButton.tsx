import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Square } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useLanguage, type Language } from '@/lib/language';
import { recordSpeech, type RecordPhase } from '@/lib/voice-recorder';

/** Telugu first, then English (place names are often said in English); Hindi users start with Hindi. */
export function speechLanguages(language: Language): string[] {
  const first = language === 'en' ? 'en-IN' : `${language}-IN`;
  return [...new Set([first, 'te-IN', 'en-IN'])];
}

export const cleanSpokenPlace = (text: string) => text.replace(/[.।,!?]+/gu, ' ').replace(/\s+/g, ' ').trim();

/**
 * Mic beside a text box: speak a place name ("కరీంనగర్", "Karimnagar") and it is typed in.
 * Records on the phone and turns speech into text on the server (/api/transcribe), the same mic as the
 * avatar box, because the browser's own speech engine fails on many Android phones.
 */
export function VoiceInputButton({ label, onText }: { label: string; onText: (text: string) => void }) {
  const language = useLanguage();
  const [phase, setPhase] = useState<RecordPhase>('idle');
  const stop = useRef<((send: boolean) => void) | null>(null);

  useEffect(() => () => stop.current?.(false), []);

  const toggle = async () => {
    if (phase === 'listening') { stop.current?.(true); return; }
    if (phase === 'thinking') return;
    toast.info('ఊరి పేరు చెప్పండి… · Say the place name', { id: 'place-mic', duration: 2500 });
    try {
      const heard = cleanSpokenPlace(await recordSpeech(language, {
        onPhase: setPhase,
        onReady: end => { stop.current = end; },
      }));
      if (heard) onText(heard);
      else toast.info('వినిపించలేదు. మైక్ నొక్కి ఊరి పేరు స్పష్టంగా చెప్పండి', { id: 'place-mic' });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'మైక్ పని చేయలేదు. మళ్ళీ నొక్కండి', { id: 'place-mic' });
    } finally {
      stop.current = null;
      setPhase('idle');
    }
  };

  const listening = phase === 'listening';
  return <Button type="button" variant={listening ? 'default' : 'outline'} size="icon" className={`size-11 shrink-0 ${listening ? 'animate-pulse' : ''}`}
    aria-label={listening ? `${label} · వింటున్నాం, ఆపడానికి నొక్కండి` : phase === 'thinking' ? `${label} · టైప్ చేస్తున్నాం` : `${label} · మాట్లాడి టైప్ చేయండి (Voice input)`}
    aria-pressed={listening} aria-busy={phase === 'thinking'} onClick={() => void toggle()}>
    {listening ? <Square aria-hidden="true" className="size-5" /> : phase === 'thinking' ? <Loader2 aria-hidden="true" className="size-5 animate-spin" /> : <Mic aria-hidden="true" className="size-5" />}
  </Button>;
}

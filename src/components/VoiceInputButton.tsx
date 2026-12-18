import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useLanguage, type Language } from '@/lib/language';

type RecognitionResult = { isFinal?: boolean; 0: { transcript: string } };
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionClass = new () => Recognition;

function recognitionClass(): RecognitionClass | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Telugu first, then English (place names are often said in English); Hindi users start with Hindi. */
export function speechLanguages(language: Language): string[] {
  const first = language === 'en' ? 'en-IN' : `${language}-IN`;
  return [...new Set([first, 'te-IN', 'en-IN'])];
}

export const cleanSpokenPlace = (text: string) => text.replace(/[.।,!?]+/gu, ' ').replace(/\s+/g, ' ').trim();

const LISTEN_MS = 8000;

/**
 * Mic beside a text box: speak a place name ("కరీంనగర్", "Karimnagar") and it is typed in as you speak.
 * Tries Telugu (te-IN), then English (en-IN) when nothing was understood.
 */
export function VoiceInputButton({ label, onText }: { label: string; onText: (text: string) => void }) {
  const language = useLanguage();
  const [listening, setListening] = useState(false);
  const active = useRef<Recognition | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { active.current?.abort(); if (timer.current) clearTimeout(timer.current); }, []);

  const finish = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    active.current = null;
    setListening(false);
  };

  const listen = (Speech: RecognitionClass, langs: string[]) => {
    const [lang, ...others] = langs;
    let rest = others;
    if (!lang) { finish(); return; }
    const recognition = new Speech();
    let heard = '';
    recognition.lang = lang;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = event => {
      heard = cleanSpokenPlace(Array.from(event.results).map(result => result[0]?.transcript ?? '').join(' '));
      if (heard) onText(heard);
    };
    recognition.onerror = event => {
      if (event.error !== 'no-speech' && event.error !== 'language-not-supported') rest = [];
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') toast.error('మైక్ అనుమతి ఇవ్వండి: బ్రౌజర్ పైన ఉన్న తాళం గుర్తు నొక్కి Microphone → Allow చేయండి');
      else if (event.error === 'audio-capture') toast.error('మైక్ దొరకలేదు. ఫోన్ మైక్ వేరే యాప్ వాడుతుందేమో చూడండి');
      else if (event.error === 'network') toast.error('ఇంటర్నెట్ లేదు. ఇంటర్నెట్ ఆన్ చేసి మళ్ళీ నొక్కండి');
      else if ((event.error === 'no-speech' || event.error === 'language-not-supported') && rest.length) return;
      else if (event.error !== 'aborted') toast.error('వినిపించలేదు. మైక్ నొక్కి ఊరి పేరు స్పష్టంగా చెప్పండి');
    };
    recognition.onend = () => {
      if (active.current !== recognition) return;
      if (!heard && rest.length && timer.current) { listen(Speech, rest); return; }
      finish();
    };
    active.current = recognition;
    try { recognition.start(); } catch { finish(); }
  };

  const toggle = () => {
    if (active.current) { const current = active.current; active.current = null; current.stop(); finish(); return; }
    const Speech = recognitionClass();
    if (!Speech) {
      toast.error('ఈ బ్రౌజర్‌లో మైక్ పని చేయదు. Chrome లో gayatrione.com తెరవండి, లేదా కీబోర్డ్‌లోని మైక్ నొక్కి చెప్పండి');
      return;
    }
    setListening(true);
    toast.info('ఊరి పేరు చెప్పండి… · Say the place name', { duration: 2500 });
    timer.current = setTimeout(() => { timer.current = null; active.current?.stop(); }, LISTEN_MS);
    listen(Speech, speechLanguages(language));
  };

  return <Button type="button" variant={listening ? 'default' : 'outline'} size="icon" className={`size-11 shrink-0 ${listening ? 'animate-pulse' : ''}`}
    aria-label={listening ? `${label} · వింటున్నాం, ఆపడానికి నొక్కండి` : `${label} · మాట్లాడి టైప్ చేయండి (Voice input)`}
    aria-pressed={listening} onClick={toggle}>
    {listening ? <MicOff aria-hidden="true" className="size-5" /> : <Mic aria-hidden="true" className="size-5" />}
  </Button>;
}

import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useLanguage, type Language } from '@/lib/language';

type Recognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
};
type RecognitionClass = new () => Recognition;

function recognitionClass(): RecognitionClass | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Speech language from the app language (Telugu by default; Hindi and English as chosen). */
const speechLang = (language: Language) => (language === 'en' ? 'en-IN' : `${language}-IN`);

/**
 * Mic beside a text box: speak a place name ("కరీంనగర్", "करीमनगर", "Karimnagar") and it is typed in.
 * Hidden on browsers without speech recognition.
 */
export function VoiceInputButton({ label, onText }: { label: string; onText: (text: string) => void }) {
  const language = useLanguage();
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const active = useRef<Recognition | null>(null);

  useEffect(() => { setSupported(recognitionClass() !== null); return () => active.current?.abort(); }, []);
  if (!supported) return null;

  const toggle = () => {
    if (active.current) { active.current.abort(); return; }
    const Speech = recognitionClass();
    if (!Speech) return;
    const recognition = new Speech();
    recognition.lang = speechLang(language);
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = event => {
      const text = event.results[0]?.[0]?.transcript?.replace(/[.।]+$/u, '').trim();
      if (text) onText(text);
    };
    recognition.onerror = event => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') toast.error('మైక్ అనుమతి ఇవ్వండి · Allow microphone');
      else if (event.error !== 'aborted' && event.error !== 'no-speech') toast.error('వినిపించలేదు, మళ్ళీ ప్రయత్నించండి');
    };
    recognition.onend = () => { active.current = null; setListening(false); };
    active.current = recognition;
    setListening(true);
    try { recognition.start(); } catch { active.current = null; setListening(false); }
  };

  return <Button type="button" variant={listening ? 'default' : 'outline'} size="icon" className="size-11 shrink-0"
    aria-label={listening ? `${label} · వింటున్నాం, ఆపడానికి నొక్కండి` : `${label} · మాట్లాడి వెతకండి (Voice search)`}
    aria-pressed={listening} onClick={toggle}>
    {listening ? <MicOff aria-hidden="true" className="size-5" /> : <Mic aria-hidden="true" className="size-5" />}
  </Button>;
}

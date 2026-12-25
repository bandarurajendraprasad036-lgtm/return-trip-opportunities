import { useCallback, useEffect, useRef, useState } from 'react';
import { pickVoice, speechChunks, speechRecognitionClass, voiceTone, type AvatarGender, type Recognition } from '@/lib/family-voice';

export type VoiceState = 'idle' | 'speaking' | 'listening' | 'thinking';

const LISTEN_MS = 10_000;

const MIC_ERRORS: Record<string, string> = {
  'not-allowed': 'మైక్ అనుమతి ఇవ్వండి: బ్రౌజర్ పైన తాళం గుర్తు నొక్కి Microphone → Allow చేయండి',
  'service-not-allowed': 'మైక్ అనుమతి ఇవ్వండి: బ్రౌజర్ పైన తాళం గుర్తు నొక్కి Microphone → Allow చేయండి',
  'audio-capture': 'మైక్ దొరకలేదు. ఫోన్ మైక్ వేరే యాప్ వాడుతుందేమో చూడండి',
  network: 'ఇంటర్నెట్ లేదు. ఇంటర్నెట్ ఆన్ చేసి మళ్ళీ నొక్కండి',
};

/** Free browser voice: speechSynthesis to talk (te-IN) and webkitSpeechRecognition to listen (te-IN). */
export function useFamilyVoice(gender: AvatarGender) {
  const [state, setState] = useState<VoiceState>('idle');
  const [heard, setHeard] = useState('');
  const voices = useRef<SpeechSynthesisVoice[]>([]);
  const recognition = useRef<Recognition | null>(null);
  const speakRun = useRef(0);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const canListen = typeof window !== 'undefined' && !!speechRecognitionClass();

  useEffect(() => {
    if (!canSpeak) return;
    const load = () => { voices.current = window.speechSynthesis.getVoices(); };
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => { window.speechSynthesis.removeEventListener('voiceschanged', load); window.speechSynthesis.cancel(); recognition.current?.abort(); };
  }, [canSpeak]);

  const pending = useRef<(() => void) | null>(null);

  const stopSpeaking = useCallback(() => {
    speakRun.current += 1;
    if (canSpeak) window.speechSynthesis.cancel();
    // Some browsers never fire "end" after cancel(): release whoever waits for this speech.
    pending.current?.();
    pending.current = null;
    setState(current => (current === 'speaking' ? 'idle' : current));
  }, [canSpeak]);

  /** Resolves when everything was said, when stopped, or after a length-based limit (no voice / no "end" event). */
  const speak = useCallback((text: string) => new Promise<void>(resolve => {
    if (!canSpeak || !text.trim()) { resolve(); return; }
    pending.current?.();
    const run = ++speakRun.current;
    window.speechSynthesis.cancel();
    const voice = pickVoice(voices.current.length ? voices.current : window.speechSynthesis.getVoices(), gender);
    const tone = voiceTone(gender, voice);
    const chunks = speechChunks(text);
    setState('speaking');
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(limit);
      if (pending.current === finish) pending.current = null;
      if (run === speakRun.current) setState('idle');
      resolve();
    };
    const limit = setTimeout(finish, 4000 + text.length * 140);
    pending.current = finish;
    chunks.forEach((chunk, index) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = voice?.lang ?? 'te-IN';
      if (voice) utterance.voice = voice;
      utterance.rate = tone.rate;
      utterance.pitch = tone.pitch;
      if (index === chunks.length - 1) { utterance.onend = finish; utterance.onerror = finish; }
      window.speechSynthesis.speak(utterance);
    });
  }), [canSpeak, gender]);

  const stopListening = useCallback(() => { recognition.current?.stop(); }, []);

  /** Listens once in Telugu; resolves with what was said ('' if nothing). Rejects with a Telugu message on mic errors. */
  const listen = useCallback(() => new Promise<string>((resolve, reject) => {
    const Speech = speechRecognitionClass();
    if (!Speech) { reject(new Error('ఈ బ్రౌజర్‌లో మైక్ పని చేయదు. Chrome లో gayatrione.com తెరవండి, లేదా టైప్ చేసి అడగండి')); return; }
    stopSpeaking();
    recognition.current?.abort();
    const listener = new Speech();
    let text = '';
    let failed: string | null = null;
    listener.lang = 'te-IN';
    listener.interimResults = true;
    listener.continuous = false;
    listener.maxAlternatives = 1;
    listener.onresult = event => {
      text = Array.from(event.results).map(result => result[0]?.transcript ?? '').join(' ').replace(/\s+/g, ' ').trim();
      setHeard(text);
    };
    listener.onerror = event => { if (event.error !== 'no-speech' && event.error !== 'aborted') failed = MIC_ERRORS[event.error] ?? 'వినిపించలేదు. మైక్ నొక్కి మళ్ళీ చెప్పండి'; };
    const timer = setTimeout(() => listener.stop(), LISTEN_MS);
    listener.onend = () => {
      clearTimeout(timer);
      if (recognition.current === listener) recognition.current = null;
      setState(current => (current === 'listening' ? 'idle' : current));
      if (failed && !text) reject(new Error(failed)); else resolve(text);
    };
    recognition.current = listener;
    setHeard('');
    setState('listening');
    try { listener.start(); } catch { clearTimeout(timer); setState('idle'); reject(new Error('మైక్ మొదలు కాలేదు. మళ్ళీ నొక్కండి')); }
  }), [stopSpeaking]);

  return { state, setState, heard, setHeard, speak, stopSpeaking, listen, stopListening, canSpeak, canListen };
}

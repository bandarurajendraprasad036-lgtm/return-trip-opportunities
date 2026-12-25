import { useCallback, useEffect, useRef, useState } from 'react';
import { naturalSpeech, pickVoice, speechChunks, speechRecognitionClass, voiceTone, type AvatarGender, type Recognition } from '@/lib/family-voice';
import { LANG_VOICE, type FamilyLang } from '@/lib/family-languages';

export type VoiceState = 'idle' | 'speaking' | 'listening' | 'thinking';

const LISTEN_MS = 10_000;
/** Words heard, then this much silence: the turn is over. */
export const SILENCE_MS = 1500;
/** After stopping the mic, answer at most this long later even if the browser never sends "end". */
const END_WAIT_MS = 700;
/** Pause between the avatar's last word and the mic reopening, so the phone frees its audio for the mic. */
export const REOPEN_MIC_MS = 500;

/** No voice for the avatar's language: any Telugu, then Indian English, then English voice, so a reply is always heard. */
export function anyIndianVoice(voices: SpeechSynthesisVoice[]) {
  const lang = (voice: SpeechSynthesisVoice) => voice.lang.toLowerCase().replace('_', '-');
  return voices.find(voice => lang(voice).startsWith('te')) ?? voices.find(voice => lang(voice) === 'en-in')
    ?? voices.find(voice => lang(voice).startsWith('en')) ?? voices[0] ?? null;
}

const MIC_ERRORS: Record<string, string> = {
  'not-allowed': 'మైక్ అనుమతి ఇవ్వండి: బ్రౌజర్ పైన తాళం గుర్తు నొక్కి Microphone → Allow చేయండి',
  'service-not-allowed': 'మైక్ అనుమతి ఇవ్వండి: బ్రౌజర్ పైన తాళం గుర్తు నొక్కి Microphone → Allow చేయండి',
  'audio-capture': 'మైక్ దొరకలేదు. ఫోన్ మైక్ వేరే యాప్ వాడుతుందేమో చూడండి',
  network: 'ఇంటర్నెట్ లేదు. ఇంటర్నెట్ ఆన్ చేసి మళ్ళీ నొక్కండి',
};

const CLIENT_CACHE_LIMIT = 60;
const clientAudio = new Map<string, Promise<{ audio: string | null; configured: boolean }>>();

/** Neural audio for this text, from this session's cache when it was already said or fetched ahead. */
function neuralAudio(text: string, lang: FamilyLang, voice: AvatarGender) {
  const key = `${lang}|${voice}|${text}`;
  const cached = clientAudio.get(key);
  if (cached) return cached;
  const request = import('@/lib/neural-voice.functions')
    .then(({ speakNeural }) => speakNeural({ data: { text: text.slice(0, 1000), lang, voice } }))
    .then(result => { if (!result.audio) clientAudio.delete(key); return result; })
    .catch(error => { clientAudio.delete(key); throw error; });
  clientAudio.set(key, request);
  while (clientAudio.size > CLIENT_CACHE_LIMIT) clientAudio.delete(clientAudio.keys().next().value!);
  return request;
}

/**
 * The avatar's voice in the member's language: Microsoft Neural voice through the server when Azure is set up,
 * otherwise the most natural free browser voice. Listens with the browser's speech recognition in that language.
 */
export function useFamilyVoice(gender: AvatarGender, lang: FamilyLang) {
  const [state, setState] = useState<VoiceState>('idle');
  const [heard, setHeard] = useState('');
  const voices = useRef<SpeechSynthesisVoice[]>([]);
  const recognition = useRef<Recognition | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const neuralOff = useRef(false);
  const speakRun = useRef(0);
  const pending = useRef<(() => void) | null>(null);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const canListen = typeof window !== 'undefined' && !!speechRecognitionClass();

  useEffect(() => {
    if (!canSpeak) return;
    const load = () => { voices.current = window.speechSynthesis.getVoices(); };
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', load);
      window.speechSynthesis.cancel();
      audio.current?.pause();
      recognition.current?.abort();
    };
  }, [canSpeak]);

  const stopSpeaking = useCallback(() => {
    speakRun.current += 1;
    if (canSpeak) window.speechSynthesis.cancel();
    audio.current?.pause();
    audio.current = null;
    // Some browsers never fire "end" after cancel(): release whoever waits for this speech.
    pending.current?.();
    pending.current = null;
    setState(current => (current === 'speaking' ? 'idle' : current));
  }, [canSpeak]);

  const browserSpeak = useCallback((text: string, speakLang: FamilyLang, run: number, finish: () => void) => {
    if (!canSpeak || run !== speakRun.current) { finish(); return; }
    window.speechSynthesis.cancel();
    const list = voices.current.length ? voices.current : window.speechSynthesis.getVoices();
    const voice = pickVoice(list, gender, speakLang) ?? anyIndianVoice(list);
    const tone = voiceTone(gender, voice);
    const chunks = speechChunks(text);
    if (!chunks.length) { finish(); return; }
    chunks.forEach((chunk, index) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = voice?.lang ?? LANG_VOICE[speakLang].locale;
      if (voice) utterance.voice = voice;
      utterance.rate = tone.rate;
      utterance.pitch = tone.pitch;
      if (index === chunks.length - 1) { utterance.onend = finish; utterance.onerror = finish; }
      window.speechSynthesis.speak(utterance);
    });
  }, [canSpeak, gender]);

  /** Resolves when everything was said, when stopped, or after a length-based limit (no "end" event). */
  const speak = useCallback((text: string, speakLang: FamilyLang = lang) => new Promise<void>(resolve => {
    const clean = naturalSpeech(text);
    if (!clean) { resolve(); return; }
    pending.current?.();
    const run = ++speakRun.current;
    if (canSpeak) window.speechSynthesis.cancel();
    audio.current?.pause();
    setState('speaking');
    let done = false;
    // Chrome pauses long browser speech after ~15 s and then never fires "end"; a gentle resume keeps it going.
    const keepAlive = canSpeak ? setInterval(() => { if (window.speechSynthesis.paused) window.speechSynthesis.resume(); }, 4000) : undefined;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(limit);
      clearInterval(keepAlive);
      if (pending.current === finish) pending.current = null;
      if (run === speakRun.current) setState('idle');
      resolve();
    };
    const limit = setTimeout(finish, 8000 + clean.length * 160);
    pending.current = finish;
    // The phone's own voice answers at once; the server voice is only for phones that cannot speak at all.
    if (canSpeak || neuralOff.current) { browserSpeak(clean, speakLang, run, finish); return; }
    void (async () => {
      try {
        const result = await neuralAudio(clean, speakLang, gender);
        if (!result.configured) neuralOff.current = true;
        if (!result.audio || run !== speakRun.current) throw new Error('no neural audio');
        const player = new Audio(result.audio);
        audio.current = player;
        player.onended = finish;
        player.onerror = () => browserSpeak(clean, speakLang, run, finish);
        await player.play();
      } catch {
        if (run === speakRun.current) browserSpeak(clean, speakLang, run, finish);
        else finish();
      }
    })();
  }), [browserSpeak, canSpeak, gender, lang]);

  /** Fetches a likely next line (next greeting, share rule) ahead, so it plays the moment it is needed. */
  const prefetch = useCallback((text: string, speakLang: FamilyLang = lang) => {
    const clean = naturalSpeech(text);
    if (clean && !canSpeak && !neuralOff.current) void neuralAudio(clean, speakLang, gender).then(result => { if (!result.configured) neuralOff.current = true; }).catch(() => {});
  }, [canSpeak, gender, lang]);

  const stopListening = useCallback(() => { recognition.current?.stop(); }, []);

  /** Listens once in the member's language; resolves with what was said ('' if nothing). Rejects on mic errors. */
  const listen = useCallback(() => new Promise<string>((resolve, reject) => {
    const Speech = speechRecognitionClass();
    if (!Speech) { reject(new Error('ఈ బ్రౌజర్‌లో మైక్ పని చేయదు. Chrome లో gayatrione.com తెరవండి, లేదా టైప్ చేసి అడగండి')); return; }
    stopSpeaking();
    recognition.current?.abort();
    const listener = new Speech();
    let text = '';
    let failed: string | null = null;
    let settled = false;
    let silence: ReturnType<typeof setTimeout> | undefined;
    let endWait: ReturnType<typeof setTimeout> | undefined;
    listener.lang = LANG_VOICE[lang].locale;
    listener.interimResults = true;
    listener.continuous = false;
    listener.maxAlternatives = 1;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer); clearTimeout(silence); clearTimeout(endWait);
      if (recognition.current === listener) recognition.current = null;
      setState(current => (current === 'listening' ? 'idle' : current));
      if (failed && !text) reject(new Error(failed)); else resolve(text);
    };
    // Android Chrome often fires "end" late or never after the last words: stop the mic, then answer without waiting.
    const wrapUp = () => {
      if (settled) return;
      try { listener.stop(); } catch { /* already stopped */ }
      clearTimeout(endWait);
      endWait = setTimeout(finish, END_WAIT_MS);
    };
    listener.onresult = event => {
      text = Array.from(event.results).map(result => result[0]?.transcript ?? '').join(' ').replace(/\s+/g, ' ').trim();
      setHeard(text);
      const final = Array.from(event.results).some(result => result.isFinal);
      clearTimeout(silence);
      if (final && text) { wrapUp(); return; }
      // Words heard but no final result yet: 1.5 seconds of silence ends the turn.
      if (text) silence = setTimeout(wrapUp, SILENCE_MS);
    };
    listener.onerror = event => { if (event.error !== 'no-speech' && event.error !== 'aborted') failed = MIC_ERRORS[event.error] ?? 'వినిపించలేదు. మైక్ నొక్కి మళ్ళీ చెప్పండి'; };
    const timer = setTimeout(wrapUp, LISTEN_MS);
    listener.onend = finish;
    recognition.current = listener;
    setHeard('');
    setState('listening');
    try { listener.start(); } catch { settled = true; clearTimeout(timer); setState('idle'); reject(new Error('మైక్ మొదలు కాలేదు. మళ్ళీ నొక్కండి')); }
  }), [lang, stopSpeaking]);

  return { state, setState, heard, setHeard, speak, prefetch, stopSpeaking, listen, stopListening, canSpeak, canListen };
}

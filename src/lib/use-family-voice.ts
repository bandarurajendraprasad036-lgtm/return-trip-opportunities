import { useCallback, useEffect, useRef, useState } from 'react';
import { naturalSpeech, pickVoice, speechChunks, voiceTone, type AvatarGender } from '@/lib/family-voice';
import { LANG_VOICE, type FamilyLang } from '@/lib/family-languages';
import { canRecord, recordSpeech } from '@/lib/voice-recorder';

export { MIC_DENIED, NO_SPEECH_MS, SILENCE_MS } from '@/lib/voice-recorder';

export type VoiceState = 'idle' | 'speaking' | 'listening' | 'thinking';

/** Pause between the avatar's last word and the mic reopening, so the phone frees its audio for the mic. */
export const REOPEN_MIC_MS = 500;

/** One audio element, unlocked by the first tap, so iPhone also plays answers that arrive later from the server. */
let sharedPlayer: HTMLAudioElement | null = null;
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
function player() {
  if (!sharedPlayer && typeof Audio !== 'undefined') sharedPlayer = new Audio();
  return sharedPlayer;
}
function unlockAudio() {
  const element = player();
  if (!element || element.dataset['unlocked']) return;
  element.dataset['unlocked'] = '1';
  element.src = SILENT_WAV;
  void element.play().catch(() => { delete element.dataset['unlocked']; });
}

/** No voice for the avatar's language: any Telugu, then Indian English, then English voice, so a reply is always heard. */
export function anyIndianVoice(voices: SpeechSynthesisVoice[]) {
  const lang = (voice: SpeechSynthesisVoice) => voice.lang.toLowerCase().replace('_', '-');
  return voices.find(voice => lang(voice).startsWith('te')) ?? voices.find(voice => lang(voice) === 'en-in')
    ?? voices.find(voice => lang(voice).startsWith('en')) ?? voices[0] ?? null;
}

const CLIENT_CACHE_LIMIT = 60;
const clientAudio = new Map<string, Promise<{ audio: string | null; configured: boolean }>>();

/** Server voice (/api/tts) for this text, from this session's cache when it was already said or fetched ahead. */
function neuralAudio(text: string, lang: FamilyLang, voice: AvatarGender) {
  const key = `${lang}|${voice}|${text}`;
  const cached = clientAudio.get(key);
  if (cached) return cached;
  const request = fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text.slice(0, 1000), lang, voice }) })
    .then(async response => { if (!response.ok) throw new Error(`tts ${response.status}`); return await response.json() as { audio: string | null; configured: boolean }; })
    .then(result => { if (!result.audio) clientAudio.delete(key); return result; })
    .catch(error => { clientAudio.delete(key); throw error; });
  clientAudio.set(key, request);
  while (clientAudio.size > CLIENT_CACHE_LIMIT) clientAudio.delete(clientAudio.keys().next().value!);
  return request;
}

/**
 * The avatar's voice in the member's language: the phone's own voice when it has one for that language, otherwise
 * the server voice (/api/tts). Listens by recording with MediaRecorder and turning it into text on the server
 * (/api/transcribe), which works the same on every Android and iPhone browser.
 */
export function useFamilyVoice(gender: AvatarGender, lang: FamilyLang) {
  const [state, setState] = useState<VoiceState>('idle');
  const [heard, setHeard] = useState('');
  const voices = useRef<SpeechSynthesisVoice[]>([]);
  /** Ends the current recording: true = send what was said, false = throw it away. */
  const endRecording = useRef<((send: boolean) => void) | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const neuralOff = useRef(false);
  const speakRun = useRef(0);
  const pending = useRef<(() => void) | null>(null);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const canListen = canRecord();

  useEffect(() => {
    // iPhone only plays sound started by a tap: the first tap anywhere unlocks the avatar's audio.
    window.addEventListener('pointerdown', unlockAudio, { once: true, capture: true });
    const load = () => { voices.current = canSpeak ? window.speechSynthesis.getVoices() : []; };
    load();
    if (canSpeak) window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => {
      window.removeEventListener('pointerdown', unlockAudio, { capture: true });
      if (canSpeak) { window.speechSynthesis.removeEventListener('voiceschanged', load); window.speechSynthesis.cancel(); }
      audio.current?.pause();
      endRecording.current?.(false);
    };
  }, [canSpeak]);

  /** The phone has its own voice for this language (Android usually has Telugu; iPhone does not). */
  const phoneHasVoice = useCallback((speakLang: FamilyLang) => {
    if (!canSpeak) return false;
    const list = voices.current.length ? voices.current : window.speechSynthesis.getVoices();
    return !!pickVoice(list, gender, speakLang);
  }, [canSpeak, gender]);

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
    // The phone's own voice answers at once when it has this language; otherwise the server voice (/api/tts).
    if ((canSpeak && phoneHasVoice(speakLang)) || neuralOff.current) { browserSpeak(clean, speakLang, run, finish); return; }
    void (async () => {
      try {
        const result = await neuralAudio(clean, speakLang, gender);
        if (!result.configured) neuralOff.current = true;
        if (!result.audio || run !== speakRun.current) throw new Error('no server audio');
        const element = player() ?? new Audio();
        audio.current = element;
        element.onended = finish;
        element.onerror = () => browserSpeak(clean, speakLang, run, finish);
        element.src = result.audio;
        await element.play();
      } catch {
        if (run === speakRun.current) browserSpeak(clean, speakLang, run, finish);
        else finish();
      }
    })();
  }), [browserSpeak, canSpeak, gender, lang, phoneHasVoice]);

  /** Fetches a likely next line (next greeting, share rule) ahead, so it plays the moment it is needed. */
  const prefetch = useCallback((text: string, speakLang: FamilyLang = lang) => {
    const clean = naturalSpeech(text);
    if (clean && !phoneHasVoice(speakLang) && !neuralOff.current) void neuralAudio(clean, speakLang, gender).then(result => { if (!result.configured) neuralOff.current = true; }).catch(() => {});
  }, [gender, lang, phoneHasVoice]);

  /** Mic tapped again while recording: stop now and send what was said. */
  const stopListening = useCallback(() => { endRecording.current?.(true); }, []);
  /** "ఆపండి": stop and throw the recording away. */
  const cancelListening = useCallback(() => { endRecording.current?.(false); }, []);

  /**
   * Records one turn and returns what was said as text ('' if nothing). Stops after 3 s with no speech, 1.5 s of
   * silence after speaking, a second tap, or 15 s. Rejects with a clear message when the mic cannot open.
   */
  const listen = useCallback(async (): Promise<string> => {
    if (!canRecord()) throw new Error('ఈ బ్రౌజర్‌లో మైక్ పని చేయదు. కింద టైప్ చేసి అడగండి, నేను మాట్లాడి జవాబిస్తాను.');
    stopSpeaking();
    endRecording.current?.(false);
    setHeard('');
    try {
      const text = await recordSpeech(lang, {
        onReady: end => { endRecording.current = end; },
        onPhase: phase => {
          if (phase === 'idle') { endRecording.current = null; setState(current => (current === 'listening' || current === 'thinking' ? 'idle' : current)); }
          else setState(phase);
        },
      });
      setHeard(text);
      return text;
    } finally {
      endRecording.current = null;
    }
  }, [lang, stopSpeaking]);

  return { state, setState, heard, setHeard, speak, prefetch, stopSpeaking, listen, stopListening, cancelListening, canSpeak, canListen };
}

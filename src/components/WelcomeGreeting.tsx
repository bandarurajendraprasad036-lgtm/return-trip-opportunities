import { useEffect } from 'react';
import { bellMuted } from '@/lib/bell';
import { safeLocal } from '@/lib/safe-storage';
import { indianDay } from '@/lib/daily-devotional';

const DAY_KEY = 'gayatri-welcome-spoken-day';

function voiceFor(lang: string) {
  const voices = window.speechSynthesis.getVoices();
  return voices.find(voice => voice.lang.toLowerCase() === lang.toLowerCase()) ?? voices.find(voice => voice.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
}

function line(text: string, lang: string) {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  const voice = voiceFor(lang);
  if (voice) utterance.voice = voice;
  utterance.rate = 0.95;
  return utterance;
}

/** Speaks the greeting; resolves false when the browser refuses to play speech before the visitor has tapped. */
function speakWelcome(): Promise<boolean> {
  return new Promise(resolve => {
    const synth = window.speechSynthesis;
    synth.cancel();
    const english = line('Welcome to Gayatri One', 'en-IN');
    const telugu = line('వెల్‌కమ్ టు గాయత్రి వన్', 'te-IN');
    let started = false;
    english.onstart = () => { started = true; resolve(true); };
    english.onerror = event => { if (!started) resolve(event.error !== 'not-allowed' && event.error !== 'audio-busy'); };
    synth.speak(english);
    synth.speak(telugu);
    // Some mobile browsers neither start nor report an error until a tap; treat silence as blocked.
    window.setTimeout(() => { if (!started) { synth.cancel(); resolve(false); } }, 1500);
  });
}

/**
 * Once per day (Indian date), voice only: "Welcome to Gayatri One / వెల్‌కమ్ టు గాయత్రి వన్" on the day's first
 * app open, or on that day's first tap where autoplay is blocked. Reopening the app the same day stays silent.
 */
export function WelcomeGreeting() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const today = indianDay(new Date());
    let last: string | null = null;
    try { last = safeLocal.getItem(DAY_KEY); } catch { /* Storage can be disabled. */ }
    if (last === today || bellMuted()) return;
    try { safeLocal.setItem(DAY_KEY, today); } catch { /* Optional persistence. */ }
    let cancelled = false;
    const events = ['pointerdown', 'keydown'] as const;
    const onFirstTap = () => {
      events.forEach(name => window.removeEventListener(name, onFirstTap));
      if (!cancelled) void speakWelcome();
    };
    void (async () => {
      const spoke = await speakWelcome();
      if (cancelled) return;
      if (!spoke) events.forEach(name => window.addEventListener(name, onFirstTap, { once: true }));
    })();
    return () => { cancelled = true; events.forEach(name => window.removeEventListener(name, onFirstTap)); };
  }, []);
  return null;
}

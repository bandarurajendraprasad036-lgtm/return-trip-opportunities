import { useEffect } from 'react';
import { toast } from 'sonner';
import { Volume2 } from 'lucide-react';
import { bellMuted } from '@/lib/bell';
import { safeSession } from '@/lib/safe-storage';

const SESSION_KEY = 'gayatri-welcome-spoken';
const TOAST_TEXT = 'వెల్‌కమ్ టు గాయత్రి వన్ · Welcome to Gayatri One';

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

/** Once per visit: "Welcome to Gayatri One / వెల్‌కమ్ టు గాయత్రి వన్", or on the first tap where autoplay is blocked. */
export function WelcomeGreeting() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (safeSession.getItem(SESSION_KEY) === 'yes' || bellMuted()) return;
    safeSession.setItem(SESSION_KEY, 'yes');
    let cancelled = false;
    const events = ['pointerdown', 'keydown'] as const;
    const onFirstTap = () => {
      events.forEach(name => window.removeEventListener(name, onFirstTap));
      if (!cancelled) void speakWelcome();
    };
    void (async () => {
      const spoke = await speakWelcome();
      if (cancelled) return;
      toast(TOAST_TEXT, { id: 'welcome-voice', icon: <Volume2 className="size-4" aria-hidden="true" />, duration: 3500, description: spoke ? undefined : 'వినడానికి స్క్రీన్‌పై ఎక్కడైనా టచ్ చేయండి · Tap anywhere to hear it' });
      if (!spoke) events.forEach(name => window.addEventListener(name, onFirstTap, { once: true }));
    })();
    return () => { cancelled = true; events.forEach(name => window.removeEventListener(name, onFirstTap)); };
  }, []);
  return null;
}

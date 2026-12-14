import { useEffect, useState } from 'react';
import { BELL_PREFERENCE_EVENT, bell24h, bellMuted, bellSoundLive } from '@/lib/bell';
import { BELL_SOUND_HOURS } from '@/lib/bell-rules';

/**
 * LIVE ON while the bell may ring. Otherwise it says why, never a bare "OFF": no internet, sound switched off,
 * or night (screen notice only; the 24-hour bell keeps it on at night).
 */
export function BellLiveBadge({ className = '' }: { className?: string }) {
  const [live, setLive] = useState(true);
  const [muted, setMuted] = useState(false);
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => { setLive(bellSoundLive()); setMuted(bellMuted()); setOnline(navigator.onLine !== false); };
    update();
    const timer = window.setInterval(update, 60_000);
    window.addEventListener(BELL_PREFERENCE_EVENT, update);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(BELL_PREFERENCE_EVENT, update);
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  const on = live && online;
  const label = on ? 'LIVE ON' : !online ? 'నెట్ ఆఫ్' : muted ? 'సౌండ్ ఆఫ్' : 'రాత్రి సైలెంట్';
  const detail = on ? (bell24h() ? 'బెల్ శబ్దం ఆన్ · 24 గంటలు' : `బెల్ శబ్దం ఆన్ · ${BELL_SOUND_HOURS}`)
    : !online ? 'ఇంటర్నెట్ లేదు · నెట్ వచ్చాక బెల్ మళ్ళీ వస్తుంది'
    : muted ? 'బెల్ శబ్దం ఆఫ్ చేశారు · స్క్రీన్ నోటిఫికేషన్ మాత్రమే'
    : `రాత్రి స్క్రీన్ నోటిఫికేషన్ మాత్రమే · శబ్దం ${BELL_SOUND_HOURS}`;
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-extrabold ${on ? 'border-live text-live' : 'border-gold/60 text-on-royal'} ${className}`} title={detail}>
    <span aria-hidden="true" className={`size-2.5 rounded-full ${on ? 'live-dot bg-live' : 'bg-gold/50'}`} />
    <span translate="no">{label}</span>
    <span className="sr-only">{detail}</span>
  </span>;
}

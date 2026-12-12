import { useEffect, useState } from 'react';
import { BELL_PREFERENCE_EVENT, bellMuted, bellSoundLive } from '@/lib/bell';
import { BELL_SOUND_HOURS } from '@/lib/bell-rules';

/** LIVE ON while the bell may ring (on, and 9:00 AM – 8:30 PM); LIVE OFF means screen notice only. */
export function BellLiveBadge({ className = '' }: { className?: string }) {
  const [live, setLive] = useState(true);
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    const update = () => { setLive(bellSoundLive()); setMuted(bellMuted()); };
    update();
    const timer = window.setInterval(update, 60_000);
    window.addEventListener(BELL_PREFERENCE_EVENT, update);
    return () => { window.clearInterval(timer); window.removeEventListener(BELL_PREFERENCE_EVENT, update); };
  }, []);
  const detail = live ? `బెల్ శబ్దం ఆన్ · ${BELL_SOUND_HOURS}` : muted ? 'బెల్ OFF · శబ్దం లేదు, స్క్రీన్ నోటిఫికేషన్ మాత్రమే' : `${BELL_SOUND_HOURS} బయట · స్క్రీన్ నోటిఫికేషన్ మాత్రమే`;
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-extrabold ${live ? 'border-live text-live' : 'border-gold/60 text-on-royal'} ${className}`} title={detail}>
    <span aria-hidden="true" className={`size-2.5 rounded-full ${live ? 'live-dot bg-live' : 'bg-gold/50'}`} />
    <span>{live ? 'LIVE ON' : 'LIVE OFF'}</span>
    <span className="sr-only">{detail}</span>
  </span>;
}

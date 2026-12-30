import { useSyncExternalStore } from 'react';
import { HOROSCOPE_PROFILE_KEY, HOROSCOPE_SAVED_EVENT, hasJathakamReport } from '@/lib/horoscope-profile';

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => { if (event.key === null || event.key === HOROSCOPE_PROFILE_KEY) onChange(); };
  window.addEventListener(HOROSCOPE_SAVED_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(HOROSCOPE_SAVED_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

/**
 * True once this phone has a paid jathakam report. Until then (signed out, or never paid) the home
 * "AI తో జాతకం చెప్పించుకోండి" buttons keep blinking; the server render blinks too, so first paint matches.
 */
export function useJathakamDone() {
  return useSyncExternalStore(subscribe, hasJathakamReport, () => false);
}

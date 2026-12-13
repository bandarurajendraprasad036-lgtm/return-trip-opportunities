import { useEffect, useSyncExternalStore } from 'react';

/**
 * While a login modal is signing someone in and asking for their mobile number itself, the app-wide
 * mobile-number gate stays closed so two dialogs never open on top of each other.
 */
let active = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());

export function useHoldLoginFlow(hold: boolean) {
  useEffect(() => {
    if (!hold) return;
    active += 1; notify();
    return () => { active -= 1; notify(); };
  }, [hold]);
}

export function useLoginFlowActive() {
  return useSyncExternalStore(
    listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    () => active > 0,
    () => false,
  );
}

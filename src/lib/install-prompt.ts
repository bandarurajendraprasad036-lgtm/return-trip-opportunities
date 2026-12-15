import { useSyncExternalStore } from 'react';
import { safeLocal } from '@/lib/safe-storage';

export type InstallEvent = Event & { prompt: () => Promise<void>; userChoice?: Promise<{ outcome: 'accepted' | 'dismissed' }> };
type InstallWindow = Window & { __gayatriInstallPrompt?: InstallEvent | null };

/**
 * Chrome fires `beforeinstallprompt` once, often before React mounts. The inline script in the page head
 * (INSTALL_CAPTURE_SCRIPT) keeps that early event; this store hands it to every Download / Install button.
 */
export const INSTALL_CAPTURE_SCRIPT =
  "window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__gayatriInstallPrompt=e;window.dispatchEvent(new Event('gayatri-install-ready'))});" +
  "window.addEventListener('appinstalled',function(){window.__gayatriInstallPrompt=null});";

const listeners = new Set<() => void>();
let started = false;

function current(): InstallEvent | null {
  return typeof window === 'undefined' ? null : (window as InstallWindow).__gayatriInstallPrompt ?? null;
}

function notify() { listeners.forEach(listener => listener()); }

function start() {
  if (started || typeof window === 'undefined') return;
  started = true;
  // Also catch the event when the head script did not run (tests, older cached pages).
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); (window as InstallWindow).__gayatriInstallPrompt = event as InstallEvent; notify(); });
  window.addEventListener('gayatri-install-ready', notify);
  window.addEventListener('appinstalled', () => {
    (window as InstallWindow).__gayatriInstallPrompt = null;
    safeLocal.setItem('gayatri-installed-confirmed', '1');
    notify();
  });
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function isStandalone() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches === true || ('standalone' in navigator && (navigator as Navigator & { standalone?: boolean }).standalone === true);
}

/** The waiting native "Install Gayatri One" prompt, or null when the browser has not offered one. */
export function useInstallPrompt() {
  return useSyncExternalStore(subscribe, current, () => null);
}

/**
 * Opens the browser's own install pop-up. Each prompt works once, so it is cleared afterwards.
 * Resolves 'accepted' | 'dismissed', or 'unavailable' when the browser has no prompt to show.
 */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = current();
  if (!event) return 'unavailable';
  (window as InstallWindow).__gayatriInstallPrompt = null;
  notify();
  try {
    await event.prompt();
    const choice = await event.userChoice?.catch(() => undefined);
    return choice?.outcome ?? 'accepted';
  } catch { return 'unavailable'; }
}

import { bellMuted } from './bell';
import { requestBrowserPermission } from './browser-notifications';
import { safeLocal } from '@/lib/safe-storage';

export type PushStatus = 'registered' | 'not-configured' | 'unsupported' | 'open-in-new-tab' | 'denied' | 'failed' | 'idle';
export function pushDeviceId() {
  let id = safeLocal.getItem('gayatri-push-device');
  if (!id) { id = crypto.randomUUID(); safeLocal.setItem('gayatri-push-device', id); }
  return id;
}
/**
 * The owner's own Firebase web app (gayatrione-49e05); these values are public by design.
 * `authDomain` is what Google sign-in popups open on; gayatrione.com and www.gayatrione.com are both
 * in the project's Authorized domains list, so the popup works on either address.
 */
export function firebaseWebConfig() {
  const appId = import.meta.env['VITE_FIREBASE_APP_ID'] ?? '';
  const projectId = import.meta.env['VITE_FIREBASE_PROJECT_ID'] ?? '';
  return {
    apiKey: import.meta.env['VITE_FIREBASE_API_KEY'] ?? '',
    authDomain: import.meta.env['VITE_FIREBASE_AUTH_DOMAIN'] || (projectId ? `${projectId}.firebaseapp.com` : ''),
    projectId,
    appId,
    messagingSenderId: import.meta.env['VITE_FIREBASE_MESSAGING_SENDER_ID'] || (appId.split(':')[1] ?? ''),
  };
}
export async function enablePush(): Promise<{ status: PushStatus; token?: string }> {
    const vapidKey = import.meta.env['VITE_FIREBASE_VAPID_KEY'];
  const config = firebaseWebConfig();
  if (!config.apiKey || !config.projectId || !config.appId || !vapidKey || !config.messagingSenderId) return { status: 'not-configured' };
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return { status: 'unsupported' };
  if (window.top !== window.self) return { status: 'open-in-new-tab' };
  try {
    const permission = await requestBrowserPermission();
    if (permission !== 'granted') return { status: 'denied' };
    const { getMessaging, getToken, isSupported } = await import('firebase/messaging');
    if (!(await isSupported())) return { status: 'unsupported' };
    const { initializeApp, getApps } = await import('firebase/app');
    // Separate scope prevents replacing the existing offline app-shell worker.
    const registration = await navigator.serviceWorker.register(`/firebase-messaging-sw.js?${new URLSearchParams(config)}`, { scope: '/firebase-cloud-messaging-push-scope/' });
    const messaging = getMessaging(getApps().find(a => a.name === 'gayatri-push') ?? initializeApp(config, 'gayatri-push'));
    const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
    return token ? { status: 'registered', token } : { status: 'failed' };
  } catch { return { status: 'failed' }; }
}
export const deviceSound = () => !bellMuted();

// Listening must never request permission or register another device.
export async function listenForegroundPush(receive: (id: string) => void): Promise<() => void> {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return () => {};
    const config = firebaseWebConfig();
  if (!config.apiKey || !config.projectId || !config.appId || !config.messagingSenderId) return () => {};
  const { getMessaging, isSupported, onMessage } = await import('firebase/messaging');
  if (!(await isSupported())) return () => {};
  const { getApps, initializeApp } = await import('firebase/app');
  const messaging = getMessaging(getApps().find(a => a.name === 'gayatri-push') ?? initializeApp(config, 'gayatri-push'));
  return onMessage(messaging, payload => {
    const id = payload.data?.['id'];
    if (id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) receive(id);
  });
}

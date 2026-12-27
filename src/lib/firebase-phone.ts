import { firebaseWebConfig } from '@/lib/firebase-push';

export type OtpPurpose = 'login' | 'register' | 'vote';

/**
 * Firebase is used only for the Google sign-in popup; the app session stays in Supabase.
 * Mobile codes (login and verification) go through the official Authkey WhatsApp API, never Firebase SMS.
 */
export async function firebaseAuth() {
  const { initializeApp, getApps } = await import('firebase/app');
  const { getAuth } = await import('firebase/auth');
  const app = getApps().find(a => a.name === 'gayatri-phone') ?? initializeApp(firebaseWebConfig(), 'gayatri-phone');
  const auth = getAuth(app);
  auth.languageCode = 'te';
  return auth;
}

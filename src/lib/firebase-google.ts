import { firebaseAuth } from '@/lib/firebase-phone';

/** Loads Firebase ahead of the tap, so the popup opens while the browser still counts it as the user's click. */
export async function warmGooglePopup() {
  await Promise.all([firebaseAuth(), import('firebase/auth')]);
}

/** Opens Google's account chooser in a popup and returns the Firebase ID token proving the chosen Gmail. */
export async function googlePopupIdToken(): Promise<string> {
  const [auth, { GoogleAuthProvider, signInWithPopup, signOut }] = await Promise.all([firebaseAuth(), import('firebase/auth')]);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  const token = await result.user.getIdToken();
  void signOut(auth).catch(() => {});
  return token;
}

/** The person closed the popup: nothing to report. */
export const GOOGLE_POPUP_CANCELLED = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled']);

/** The popup cannot run here (preview domain, blocked popup, in-app browser): use the page-based Google sign-in instead. */
export const GOOGLE_POPUP_UNAVAILABLE = new Set([
  'auth/unauthorized-domain', 'auth/operation-not-supported-in-this-environment', 'auth/popup-blocked',
  'auth/web-storage-unsupported', 'auth/operation-not-allowed', 'auth/internal-error',
]);

export function firebaseErrorCode(error: unknown): string {
  return error && typeof error === 'object' && 'code' in error && typeof error.code === 'string' ? error.code : '';
}

import type { ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';
import { supabase } from '@/integrations/supabase/client';
import { firebaseWebConfig } from '@/lib/firebase-push';

export type OtpPurpose = 'login' | 'register' | 'vote';

/** Firebase is used only to prove the mobile number; the app session stays in Supabase. */
async function firebaseAuth() {
  const { initializeApp, getApps } = await import('firebase/app');
  const { getAuth } = await import('firebase/auth');
  const app = getApps().find(a => a.name === 'gayatri-phone') ?? initializeApp(firebaseWebConfig(), 'gayatri-phone');
  const auth = getAuth(app);
  auth.languageCode = 'te';
  return auth;
}

let verifier: RecaptchaVerifier | null = null;

/** Sends the SMS code after the server's quota and rate-limit gate agrees. */
export async function sendPhoneCode(phone: string, purpose: OtpPurpose, buttonId: string): Promise<ConfirmationResult> {
  const slot = await supabase.rpc('request_otp_slot', { _phone: phone, _purpose: purpose });
  if (slot.error) throw new Error(slot.error.message);
  const auth = await firebaseAuth();
  const { RecaptchaVerifier: Verifier, signInWithPhoneNumber } = await import('firebase/auth');
  verifier?.clear();
  verifier = new Verifier(auth, buttonId, { size: 'invisible' });
  try {
    return await signInWithPhoneNumber(auth, `+91${phone}`, verifier);
  } catch (error) {
    const code = typeof error === 'object' && error && 'code' in error ? String((error as { code: unknown }).code) : 'unknown';
    if (code === 'auth/quota-exceeded') void supabase.rpc('report_client_alert', { _kind: 'otp_quota', _code: code });
    else if (!['auth/invalid-phone-number', 'auth/too-many-requests', 'auth/captcha-check-failed'].includes(code)) void supabase.rpc('report_client_alert', { _kind: 'otp_failure', _code: code });
    verifier?.clear(); verifier = null;
    throw new Error(code);
  }
}

/** Checks the typed code and returns a short-lived Google-signed token for the server to verify. */
export async function confirmPhoneCode(confirmation: ConfirmationResult, code: string) {
  const result = await confirmation.confirm(code);
  const token = await result.user.getIdToken(true);
  // The Firebase sign-in is only a proof; do not keep a second login around.
  await (await firebaseAuth()).signOut();
  return token;
}

const MESSAGES: Record<string, string> = {
  VALID_MOBILE_REQUIRED: 'సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి',
  MOBILE_ALREADY_REGISTERED: 'ఈ నంబర్ ఇప్పటికే వేరే ఖాతాలో ఉంది. ఒక నంబర్‌కు ఒక్క ఖాతా మాత్రమే.',
  MOBILE_ON_OTHER_ACCOUNT: 'ఈ నంబర్ వేరే Gmail ఖాతాలో ఉంది. ఆ Gmail తో లాగిన్ అయ్యి నంబర్ ధృవీకరించండి.',
  OTP_DAILY_LIMIT: 'ఈ రోజుకు కోడ్ పరిమితి (5) అయిపోయింది. రేపు ప్రయత్నించండి.',
  OTP_QUOTA_EXCEEDED: 'ఈ నెల SMS కోడ్‌లు అయిపోయాయి. నిర్వాహకులకు తెలియజేశాం.',
  'auth/quota-exceeded': 'ఈ నెల SMS కోడ్‌లు అయిపోయాయి. నిర్వాహకులకు తెలియజేశాం.',
  'auth/invalid-verification-code': 'కోడ్ సరిగా లేదు. మళ్లీ చూసి టైప్ చేయండి.',
  'auth/code-expired': 'కోడ్ గడువు ముగిసింది. కొత్త కోడ్ తీసుకోండి.',
  'auth/too-many-requests': 'చాలా సార్లు ప్రయత్నించారు. కొద్దిసేపు ఆగి ప్రయత్నించండి.',
  'auth/invalid-phone-number': 'సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి',
  PHONE_CHANGE_ALREADY_USED: 'మీ నంబర్‌ను ఇప్పటికే ఒకసారి మార్చారు.',
  STALE_TOKEN: 'కోడ్ గడువు ముగిసింది. మళ్లీ ప్రయత్నించండి.',
};

export function phoneErrorMessage(error: unknown) {
  const text = error instanceof Error ? error.message : String(error ?? '');
  const key = Object.keys(MESSAGES).find(k => text.includes(k));
  return key ? MESSAGES[key]! : 'ఇప్పుడు కుదరలేదు. మళ్లీ ప్రయత్నించండి.';
}

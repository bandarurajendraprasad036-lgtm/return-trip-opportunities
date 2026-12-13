import type { ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';
import { supabase } from '@/integrations/supabase/client';
import { firebaseWebConfig } from '@/lib/firebase-push';
import { reportOtpFailure } from '@/lib/phone-auth.functions';

export type OtpPurpose = 'login' | 'register' | 'vote';

/** Firebase only proves the mobile number or Gmail address; the app session stays in Supabase. */
export async function firebaseAuth() {
  const { initializeApp, getApps } = await import('firebase/app');
  const { getAuth } = await import('firebase/auth');
  const app = getApps().find(a => a.name === 'gayatri-phone') ?? initializeApp(firebaseWebConfig(), 'gayatri-phone');
  const auth = getAuth(app);
  auth.languageCode = 'te';
  return auth;
}

let verifier: RecaptchaVerifier | null = null;
const resetVerifier = () => { try { verifier?.clear(); } catch { /* already gone */ } verifier = null; };

/** Only a mistyped number is the visitor's own error; every other refusal is something the admin must fix. */
const USER_CAUSED = new Set(['auth/invalid-phone-number']);

/**
 * Sends the SMS code after the server's quota and rate-limit gate agrees.
 * The invisible reCAPTCHA lives in its own hidden holder (not on the submit button), so it works the same on
 * gayatrione.com and www.gayatrione.com and never fights the form's own submit.
 */
export async function sendPhoneCode(phone: string, purpose: OtpPurpose, recaptchaContainerId: string): Promise<ConfirmationResult> {
  const slot = await supabase.rpc('request_otp_slot', { _phone: phone, _purpose: purpose });
  if (slot.error) throw new Error(slot.error.message);
  let code = 'unknown';
  try {
    const auth = await firebaseAuth();
    const { RecaptchaVerifier: Verifier, signInWithPhoneNumber } = await import('firebase/auth');
    resetVerifier();
    verifier = new Verifier(auth, recaptchaContainerId, { size: 'invisible' });
    return await signInWithPhoneNumber(auth, `+91${phone}`, verifier);
  } catch (error) {
    code = typeof error === 'object' && error && 'code' in error ? String((error as { code: unknown }).code) : error instanceof Error ? error.message.slice(0, 60) : 'unknown';
    resetVerifier();
    if (!USER_CAUSED.has(code)) {
      void reportOtpFailure({ data: { code: code.replace(/[^A-Za-z0-9/_-]/g, '').slice(0, 60) || 'unknown', host: window.location.hostname } }).catch(() => {});
    }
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

const ADMIN_TOLD = 'నిర్వాహకులకు వెంటనే తెలియజేశాం.';
const MESSAGES: Record<string, string> = {
  VALID_MOBILE_REQUIRED: 'సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి',
  MOBILE_ALREADY_REGISTERED: 'ఈ నంబర్ ఇప్పటికే వేరే ఖాతాలో ఉంది. ఒక నంబర్‌కు ఒక్క ఖాతా మాత్రమే.',
  MOBILE_ON_OTHER_ACCOUNT: 'ఈ నంబర్ వేరే Gmail ఖాతాలో ఉంది. ఆ Gmail తో లాగిన్ అయ్యి నంబర్ ధృవీకరించండి.',
  OTP_DAILY_LIMIT: 'ఈ రోజుకు కోడ్ పరిమితి (5) అయిపోయింది. రేపు ప్రయత్నించండి.',
  OTP_QUOTA_EXCEEDED: `ఈ నెల SMS కోడ్‌లు అయిపోయాయి. ${ADMIN_TOLD}`,
  'auth/quota-exceeded': `ఈ నెల SMS కోడ్‌లు అయిపోయాయి. ${ADMIN_TOLD}`,
  'auth/billing-not-enabled': `SMS సేవ ఇంకా ప్రారంభం కాలేదు (Firebase బిల్లింగ్ ఆన్ కాలేదు). ${ADMIN_TOLD}`,
  'auth/unauthorized-domain': `ఈ వెబ్‌సైట్ చిరునామాకు SMS అనుమతి లేదు. ${ADMIN_TOLD}`,
  'auth/captcha-check-failed': 'భద్రతా తనిఖీ (reCAPTCHA) పూర్తి కాలేదు. పేజీ రిఫ్రెష్ చేసి మళ్లీ ప్రయత్నించండి.',
  'auth/invalid-app-credential': 'భద్రతా తనిఖీ (reCAPTCHA) పూర్తి కాలేదు. పేజీ రిఫ్రెష్ చేసి మళ్లీ ప్రయత్నించండి.',
  'auth/operation-not-allowed': `మొబైల్ SMS లాగిన్ ఇంకా ఆన్ కాలేదు. ${ADMIN_TOLD}`,
  'auth/network-request-failed': 'ఇంటర్నెట్ కనెక్షన్ లేదు. నెట్ చెక్ చేసి మళ్లీ ప్రయత్నించండి.',
  'auth/invalid-verification-code': 'కోడ్ సరిగా లేదు. మళ్లీ చూసి టైప్ చేయండి.',
  'auth/code-expired': 'కోడ్ గడువు ముగిసింది. కొత్త కోడ్ తీసుకోండి.',
  'auth/too-many-requests': 'చాలా సార్లు ప్రయత్నించారు. కొద్దిసేపు ఆగి ప్రయత్నించండి.',
  'auth/invalid-phone-number': 'సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి',
  PHONE_CHANGE_ALREADY_USED: 'మీ నంబర్‌ను ఇప్పటికే ఒకసారి మార్చారు.',
  STALE_TOKEN: 'కోడ్ గడువు ముగిసింది. మళ్లీ ప్రయత్నించండి.',
};

const errorText = (error: unknown) => error instanceof Error ? error.message : String(error ?? '');

export function phoneErrorMessage(error: unknown) {
  const text = errorText(error);
  const key = Object.keys(MESSAGES).find(k => text.includes(k));
  return key ? MESSAGES[key]! : `ఇప్పుడు కుదరలేదు. ${ADMIN_TOLD}`;
}

/** The exact technical reason (e.g. `auth/billing-not-enabled`) to show under the message; empty for plain input mistakes. */
export function phoneErrorCode(error: unknown) {
  const text = errorText(error);
  if (text === 'VALID_MOBILE_REQUIRED') return '';
  const match = text.match(/auth\/[a-z0-9-]+|[A-Z][A-Z0-9_]{3,}/);
  return match?.[0] ?? text.slice(0, 60);
}

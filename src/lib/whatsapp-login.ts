type OtpResponse = { success?: boolean; tokenHash?: string; error?: string; retryAfter?: number; attemptsLeft?: number };

type OtpPayload =
  | { type: 'login_otp_send' | 'verify_otp_send'; phone: string }
  | { type: 'login_otp_verify' | 'verify_otp_verify'; phone: string; code: string };

async function postLoginOtp(payload: OtpPayload, accessToken?: string) {
  const response = await fetch('/api/send-whatsapp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
    body: JSON.stringify(payload),
  });
  const body = (await response.json().catch(() => null)) as OtpResponse | null;
  if (!response.ok || !body?.success) throw new WhatsAppOtpError(body?.error ?? `HTTP_${response.status}`, body);
  return body;
}

export class WhatsAppOtpError extends Error {
  constructor(public code: string, public detail: OtpResponse | null) { super(code); }
}

/** Asks the server to generate a 6-digit code and send it to this WhatsApp number. */
export function sendWhatsAppLoginCode(phone: string) {
  return postLoginOtp({ type: 'login_otp_send', phone });
}

/** Checks the code; resolves with a one-time session token for supabase.auth.verifyOtp. */
export async function verifyWhatsAppLoginCode(phone: string, code: string) {
  const { tokenHash } = await postLoginOtp({ type: 'login_otp_verify', phone, code });
  if (!tokenHash) throw new WhatsAppOtpError('LOGIN_FAILED', null);
  return tokenHash;
}

async function memberToken() {
  const { supabase } = await import('@/integrations/supabase/client');
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw new WhatsAppOtpError('UNAUTHORIZED', null);
  return token;
}

/** Signed-in member: send a 6-digit WhatsApp code to confirm their own mobile. */
export async function sendWhatsAppVerifyCode(phone: string) {
  return postLoginOtp({ type: 'verify_otp_send', phone }, await memberToken());
}

/** Signed-in member: check the code; the number is saved as their verified mobile. */
export async function verifyWhatsAppVerifyCode(phone: string, code: string) {
  return postLoginOtp({ type: 'verify_otp_verify', phone, code }, await memberToken());
}

export function whatsAppOtpMessage(failure: unknown): string {
  const error = failure instanceof WhatsAppOtpError ? failure : null;
  switch (error?.code) {
    case 'MOBILE_ALREADY_REGISTERED': return 'ఈ నంబర్ ఇప్పటికే వేరే ఖాతాలో ఉంది. ఒక నంబర్‌కు ఒక్క ఖాతా మాత్రమే.';
    case 'PHONE_CHANGE_ALREADY_USED': return 'మీ నంబర్‌ను ఇప్పటికే ఒకసారి మార్చారు.';
    case 'UNAUTHORIZED': return 'మళ్లీ లాగిన్ అయ్యి ప్రయత్నించండి';
    case 'INVALID_CODE': return '6 అంకెల కోడ్ ఇవ్వండి';
    case 'VALID_MOBILE_REQUIRED': return 'సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి';
    case 'OTP_RESEND_TOO_SOON': return `${error.detail?.retryAfter ?? 60} సెకన్ల తర్వాత మళ్ళీ కోడ్ అడగండి`;
    case 'OTP_TOO_MANY_REQUESTS': return 'చాలా సార్లు కోడ్ అడిగారు. ఒక గంట తర్వాత ప్రయత్నించండి';
    case 'OTP_INCORRECT': return `కోడ్ తప్పు. ఇంకా ${error.detail?.attemptsLeft ?? 0} సార్లు ప్రయత్నించవచ్చు`;
    case 'OTP_TOO_MANY_ATTEMPTS': return 'చాలా తప్పు ప్రయత్నాలు. కొత్త కోడ్ అడగండి';
    case 'OTP_EXPIRED': return 'కోడ్ గడువు ముగిసింది. కొత్త కోడ్ అడగండి';
    case 'MOBILE_ON_MANY_ACCOUNTS': return 'ఈ నంబర్ ఒకటి కంటే ఎక్కువ ఖాతాల్లో ఉంది. సహాయం కోసం నిర్వాహకుడిని సంప్రదించండి';
    case 'ACCOUNT_BLOCKED': return 'ఈ ఖాతాను నిర్వాహకుడు నిలిపివేశారు';
    case 'WHATSAPP_LOGIN_DISABLED': return 'WhatsApp లాగిన్ ప్రస్తుతం ఆఫ్‌లో ఉంది';
    case 'WHATSAPP_SENDER_DOWN': return 'WhatsApp కోడ్ సర్వీస్ ప్రస్తుతం పనిచేయడం లేదు. దయచేసి కింద ఉన్న "Continue with Google" బటన్‌తో లాగిన్ అవ్వండి';
    case 'WHATSAPP_NOT_CONFIGURED':
    case 'WHATSAPP_SEND_FAILED': return 'WhatsApp కోడ్ పంపలేకపోయాం. కొద్దిసేపటి తర్వాత ప్రయత్నించండి';
    default: return 'లాగిన్ కాలేదు. మళ్ళీ ప్రయత్నించండి';
  }
}

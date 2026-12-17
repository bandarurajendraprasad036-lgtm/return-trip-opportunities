type OtpResponse = { success?: boolean; tokenHash?: string; error?: string; retryAfter?: number; attemptsLeft?: number };

async function postLoginOtp(payload: { type: 'login_otp_send'; phone: string } | { type: 'login_otp_verify'; phone: string; code: string }) {
  const response = await fetch('/api/send-whatsapp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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

export function whatsAppOtpMessage(failure: unknown): string {
  const error = failure instanceof WhatsAppOtpError ? failure : null;
  switch (error?.code) {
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

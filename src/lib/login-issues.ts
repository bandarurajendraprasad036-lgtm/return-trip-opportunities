import { reportLoginIssue, type LoginIssueStage } from '@/lib/login-issues.functions';

/** The number typed for the WhatsApp code, kept for the tab so the SMS fallback (even after Google's page) is prefilled. */
export const FALLBACK_PHONE_KEY = 'gayatri-login-fallback-phone';

/** Fire-and-forget: tells the admin's red bell about a login / profile problem. Never throws. */
export function reportLoginProblem(stage: LoginIssueStage, code: string, who: { phone?: string | null | undefined; email?: string | null | undefined } = {}) {
  if (typeof window === 'undefined') return;
  const phone = who.phone && /^[6-9]\d{9}$/.test(who.phone) ? who.phone : undefined;
  const email = who.email && who.email.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(who.email) && !who.email.endsWith('@phone.returnconnect.app') ? who.email : undefined;
  void reportLoginIssue({ data: {
    stage,
    code: code.replace(/[^A-Za-z0-9/_:.-]/g, '_').slice(0, 80) || 'unknown',
    host: window.location.hostname.slice(0, 80) || 'unknown',
    ...(phone ? { phone } : {}),
    ...(email ? { email } : {}),
  } }).catch(() => {});
}

/** Same rule as the server: no code is sent to 9999999999, 9898989898, 9876543210 and similar. */
export function isFakeMobile(mobile: string) {
  if (new Set(mobile).size <= 2) return true;
  return '01234567890123456789'.includes(mobile) || '98765432109876543210'.includes(mobile);
}

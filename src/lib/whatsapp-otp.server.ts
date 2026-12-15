import { createHash, randomInt, timingSafeEqual } from 'node:crypto';

export const WASENDER_SEND_URL = 'https://www.wasenderapi.com' + '/api/send-message';
const CODE_LIFETIME_MS = 10 * 60_000;
const RESEND_GAP_MS = 60_000;
const SENDS_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;

export type OtpSendResult = 'SENT' | 'WAIT' | 'LIMIT' | 'DISABLED' | 'NOT_CONFIGURED' | 'SEND_FAILED';
export type OtpCheckResult = 'OK' | 'WRONG' | 'EXPIRED' | 'TOO_MANY';

async function db() {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  return supabaseAdmin;
}

function hashCode(phone: string, code: string) {
  const pepper = process.env['SUPABASE_JWT_SECRET'] ?? '';
  return createHash('sha256').update(`${phone}:${code}:${pepper}`).digest('hex');
}

/** The only text this sender ever sends: the person's own login code, never caller-supplied content. */
export function loginCodeText(code: string) {
  return `గాయత్రి వన్ లాగిన్ కోడ్: ${code}\nGayatri One login code: ${code}\n10 నిమిషాలు పనిచేస్తుంది. ఈ కోడ్ ఎవరికీ చెప్పకండి.`;
}

/** Sends a fresh 6-digit login code to the mobile that asked for it, with resend and hourly limits per number. */
export async function sendWhatsappLoginCode(phone: string): Promise<OtpSendResult> {
  const { currentLoginConfig } = await import('./login-config.server');
  if (!(await currentLoginConfig()).enable_whatsapp_login) return 'DISABLED';
  const apiKey = process.env['WASENDER_API_KEY'];
  if (!apiKey) return 'NOT_CONFIGURED';

  const store = await db();
  const now = Date.now();
  const previous = await store.from('whatsapp_login_otps').select('sent_at, window_start, window_count').eq('phone', phone).maybeSingle();
  if (previous.error) return 'SEND_FAILED';
  let windowStart = new Date(now).toISOString();
  let windowCount = 1;
  if (previous.data) {
    if (now - new Date(previous.data.sent_at).getTime() < RESEND_GAP_MS) return 'WAIT';
    if (now - new Date(previous.data.window_start).getTime() < 3_600_000) {
      if (previous.data.window_count >= SENDS_PER_HOUR) return 'LIMIT';
      windowStart = previous.data.window_start;
      windowCount = previous.data.window_count + 1;
    }
  }

  const code = String(randomInt(100000, 1000000));
  const saved = await store.from('whatsapp_login_otps').upsert({
    phone, code_hash: hashCode(phone, code), expires_at: new Date(now + CODE_LIFETIME_MS).toISOString(),
    attempts: 0, sent_at: new Date(now).toISOString(), window_start: windowStart, window_count: windowCount,
  });
  if (saved.error) return 'SEND_FAILED';

  try {
    const response = await fetch(WASENDER_SEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: `+91${phone}`, text: loginCodeText(code) }),
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) return 'SENT';
    const { raiseAdminAlert } = await import('@/lib/admin-alerts.server');
    await raiseAdminAlert(store, 'auth', `wasender:${response.status}`, `WhatsApp లాగిన్ కోడ్ వెళ్లడం లేదు (${response.status})`,
      `WasenderAPI refused the login code (HTTP ${response.status})`, (await response.text()).slice(0, 300));
  } catch { /* network failure: reported to the caller below */ }
  // The person never received this code, so it must not block a retry.
  await store.from('whatsapp_login_otps').update({ sent_at: new Date(now - RESEND_GAP_MS).toISOString() }).eq('phone', phone);
  return 'SEND_FAILED';
}

/** Checks a typed code; a correct code is consumed atomically so it works only once. */
export async function checkWhatsappLoginCode(phone: string, code: string): Promise<OtpCheckResult> {
  const store = await db();
  const row = await store.from('whatsapp_login_otps').select('code_hash, expires_at, attempts').eq('phone', phone).maybeSingle();
  if (row.error || !row.data || new Date(row.data.expires_at).getTime() <= Date.now()) return 'EXPIRED';
  if (row.data.attempts >= MAX_ATTEMPTS) return 'TOO_MANY';
  const expected = Buffer.from(row.data.code_hash, 'hex');
  const actual = Buffer.from(hashCode(phone, code), 'hex');
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    await store.from('whatsapp_login_otps').update({ attempts: row.data.attempts + 1 }).eq('phone', phone);
    return row.data.attempts + 1 >= MAX_ATTEMPTS ? 'TOO_MANY' : 'WRONG';
  }
  const consumed = await store.from('whatsapp_login_otps').delete().eq('phone', phone).eq('code_hash', row.data.code_hash).select('phone');
  return consumed.data?.length ? 'OK' : 'EXPIRED';
}

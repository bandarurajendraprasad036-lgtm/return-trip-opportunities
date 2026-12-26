import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
// The `.js` extension is required: Vercel runs these functions as plain ES modules.
import { ADMIN_ALERT_PHONE, bulkKeys, hiReplyText, mainThenBulkKeys, readTemplates, sendAllRotating, sendWithFailover, type Templates } from './_whatsapp-config.js';

const WASENDER_ENDPOINT = 'https://www.wasenderapi.com' + '/api/send-message';
// Each request sends a small chunk so it finishes well inside the function timeout; clients loop for more.
const CHUNK_SIZE = 5;
const SEND_GAP_MS = 3000;
const WELCOME_WINDOW_MS = 30 * 60 * 1000;
const PAYMENT_HELP_WINDOW_MS = 30 * 60_000;
const CONTACTS_WINDOW_MS = 30 * 60 * 1000;
const MAX_ADMIN_MESSAGE = 1000;
const MOBILE = /^[6-9]\d{9}$/;
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_GAP_MS = 60 * 1000;
const OTP_SEND_WINDOW_MS = 60 * 60 * 1000;
const OTP_MAX_SENDS_PER_WINDOW = 5;
const OTP_MAX_ATTEMPTS = 5;
const LOGIN_CONFIG_KEY = 'login_config';
// Must stay identical to PHONE_EMAIL in src/lib/phone-auth.functions.ts: existing credentials depend on it.
const PHONE_EMAIL = (phone: string) => `${phone}@phone.returnconnect.app`;

/** A-to-Z welcome & tutorial for new members and for numbers the admin adds (sent once per number). */
export const WELCOME_MESSAGE = [
  'నమస్కారం! గాయత్రి వన్ (Gayatri One) కుటుంబానికి స్వాగతం.',
  'మీ ఊరిలో వాహనాలు, డ్రైవర్, ప్లంబర్, ఎలక్ట్రిషన్, మేసన్ నంబర్లు ఒకే చోట — ఉచితంగా.',
  '',
  '1. యాప్ డౌన్‌లోడ్ & ఇన్‌స్టాల్:',
  'https://gayatrione.com లింక్ ఓపెన్ చేసి, పైన ఉన్న "డౌన్‌లోడ్ (Download)" బటన్ నొక్కండి. (లేదా బ్రౌజర్ మెనూలో "Add to Home Screen / Install App" నొక్కండి.) యాప్ నేరుగా మీ మొబైల్‌లో ఇన్‌స్టాల్ అవుతుంది.',
  '',
  '2. రిజిస్ట్రేషన్ & ప్రొఫైల్:',
  'మీ మొబైల్ నంబర్ & OTP తో లాగిన్ అవ్వండి. తర్వాత మీ పేరు, ఊరు, వృత్తి వివరాలు పూర్తిగా నింపండి.',
  '',
  '3. గంట (Bell) & నోటిఫికేషన్లు:',
  'పైన ఉన్న గంట ఐకాన్ నొక్కి "Allow" చేయండి. అప్పుడు మన ఊరి అవసరాలు వెంటనే తెలుస్తాయి. మీకు డ్రైవర్ / ప్లంబర్ / ఎలక్ట్రిషన్ కావాలంటే ఆ విభాగంలో గంట కొట్టండి — నంబర్లు వెంటనే వస్తాయి.',
  '',
  'https://gayatrione.com',
].join('\n');
const CONTACT_MESSAGE =
  'నమస్కారం! మీకు తెలిసిన వారు మీ నంబర్‌ను గాయత్రి వన్‌లో సర్వీస్ ప్రొవైడర్‌గా సిఫార్సు చేశారు. పని అవకాశాల కోసం ఉచితంగా చేరండి.\nHello! Someone you know recommended you as a service provider on Gayatri One. Join free to get work opportunities.\nhttps://www.gayatrione.com';

/** The owner's invite text, word for word, for numbers a member refers to unlock contacts. */
export const VIRAL_INVITE_MESSAGE =
  'నమస్తే! మన మంచిర్యాల లోకల్ సేవల యాప్ గాయత్రి వన్ (www.gayatrione.com) లో మీ మిత్రులు మిమ్మల్ని ఆహ్వానించారు. రిటర్న్ గూడ్స్ వెహికల్స్, జాబ్స్, ప్లంబర్ & ఎలక్ట్రీషియన్ సేవల కోసం ఇప్పుడే గంట కొట్టి జాయిన్ అవ్వండి!';

export const OTP_HI_HINT = 'వివరాల కోసం Hi అని రిప్లై ఇవ్వండి.';

/** The code first; below it the full Welcome Menu when the admin switched it on, otherwise just "reply Hi". */
export const otpMessage = (code: string, templates: Templates = {}) =>
  `గాయత్రి వన్ లాగిన్ కోడ్: ${code}\nYour Gayatri One login code is ${code}. It expires in 5 minutes. Do not share it with anyone.\n\n${templates.otpWithMenu ? hiReplyText(templates) : OTP_HI_HINT}`;

type SendResult = { phone: string; ok: boolean; error?: string };

export function supabaseAdmin() {
  const url = process.env['NEXT_PUBLIC_SUPABASE_URL'] || process.env['SUPABASE_URL'] || process.env['VITE_SUPABASE_URL'];
  const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function toIndianMobile(value: unknown): string | null {
  const digits = String(value ?? '').replace(/\D/g, '');
  const local = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return MOBILE.test(local) ? local : null;
}

/**
 * `strict` (login codes): HTTP 200 alone is not proof — WaSender must answer `success: true` or return a message id,
 * otherwise the code was never queued and the member must not be told "code sent".
 */
export async function sendOne(apiKey: string, mobile: string, text: string, options: { timeoutMs?: number; strict?: boolean } = {}): Promise<SendResult> {
  const phone = `+91${mobile}`;
  try {
    const response = await fetch(WASENDER_ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: phone, text }),
      signal: AbortSignal.timeout(options.timeoutMs ?? 15000),
    });
    if (response.ok && options.strict) {
      const body = await response.json().catch(() => null) as { success?: unknown; data?: { msgId?: unknown } } | null;
      if (body?.success === true || (body?.success !== false && body?.data?.msgId != null)) return { phone, ok: true };
      console.error('[send-whatsapp] provider answered 200 without accepting the message', JSON.stringify(body).slice(0, 200));
      return { phone, ok: false, error: 'NOT_ACCEPTED' };
    }
    if (response.ok) return { phone, ok: true };
    const detail = (await response.text().catch(() => '')).slice(0, 200);
    console.error('[send-whatsapp] provider rejected message', response.status, detail);
    return { phone, ok: false, error: `HTTP_${response.status}` };
  } catch (error) {
    console.error('[send-whatsapp] provider request failed', error instanceof Error ? error.message : error);
    const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    return { phone, ok: false, error: timedOut ? 'TIMEOUT' : 'NETWORK_ERROR' };
  }
}

/** Numbers that replied NO; admin messages (now or scheduled) skip them. */
export async function optedOut(db: SupabaseClient, mobiles: string[]) {
  if (!mobiles.length) return new Set<string>();
  const { data, error } = await db.from('whatsapp_opt_outs').select('phone').in('phone', mobiles);
  if (error) throw new Error('OPT_OUT_CHECK_FAILED');
  return new Set((data ?? []).map(row => String(row.phone)));
}

async function alreadyWelcomed(db: SupabaseClient, mobiles: string[]) {
  if (!mobiles.length) return new Set<string>();
  const { data, error } = await db.from('whatsapp_welcome_sent').select('phone').in('phone', mobiles);
  if (error) throw new Error('WELCOME_CHECK_FAILED');
  return new Set((data ?? []).map(row => String(row.phone)));
}

async function recordWelcomed(db: SupabaseClient, results: SendResult[], source: 'signup' | 'admin') {
  const rows = results.filter(r => r.ok).map(r => ({ phone: r.phone.replace(/\D/g, '').slice(-10), source }));
  if (!rows.length) return;
  const { error } = await db.from('whatsapp_welcome_sent').upsert(rows, { onConflict: 'phone', ignoreDuplicates: true });
  if (error) console.error('[send-whatsapp] could not record welcome', error.message);
}

export async function sendAll(apiKey: string, mobiles: string[], text: string) {
  const results: SendResult[] = [];
  for (let i = 0; i < mobiles.length; i++) {
    results.push(await sendOne(apiKey, mobiles[i]!, text));
    if (i < mobiles.length - 1) await new Promise(resolve => setTimeout(resolve, SEND_GAP_MS));
  }
  return results;
}

type OtpRecord = { hash: string; expiresAt: number; attempts: number; sentAt: number; windowStart: number; sends: number };

const otpKey = (mobile: string) => `whatsapp_login_otp:${mobile}`;

function otpHash(mobile: string, code: string) {
  // Keyed with the server-only service key so stored values cannot be brute-forced offline.
  return createHmac('sha256', process.env['SUPABASE_SERVICE_ROLE_KEY'] ?? '').update(`${mobile}:${code}`).digest('hex');
}

function parseOtpRecord(value: unknown): OtpRecord | null {
  try {
    const raw = JSON.parse(String(value ?? 'null')) as Partial<OtpRecord> | null;
    if (!raw || typeof raw.hash !== 'string') return null;
    return { hash: raw.hash, expiresAt: Number(raw.expiresAt) || 0, attempts: Number(raw.attempts) || 0, sentAt: Number(raw.sentAt) || 0, windowStart: Number(raw.windowStart) || 0, sends: Number(raw.sends) || 0 };
  } catch { return null; }
}

async function whatsappLoginEnabled(db: SupabaseClient) {
  const { data } = await db.from('app_settings').select('value').eq('key', LOGIN_CONFIG_KEY).maybeSingle();
  try { return (JSON.parse(String(data?.value ?? 'null')) as Record<string, unknown> | null)?.['enable_whatsapp_otp_login'] !== false; }
  catch { return false; }
}

/** Updates the stored OTP only if nobody changed it since it was read, so parallel guesses cannot share one attempt. */
async function replaceOtp(db: SupabaseClient, mobile: string, previous: string | null, next: OtpRecord | null) {
  const key = otpKey(mobile);
  if (previous === null) {
    if (!next) return true;
    const { error } = await db.from('app_settings').insert({ key, value: JSON.stringify(next), updated_at: new Date().toISOString() });
    return !error;
  }
  const query = next
    ? db.from('app_settings').update({ value: JSON.stringify(next), updated_at: new Date().toISOString() })
    : db.from('app_settings').delete();
  const { data, error } = await query.eq('key', key).eq('value', previous).select('key');
  return !error && (data?.length ?? 0) === 1;
}

/**
 * The account that already has this WhatsApp number (verified owner first, then the one profile that saved it,
 * e.g. a Gmail account), so the code signs into that same account. Only with no such account is a new one created.
 */
export async function accountForMobile(db: SupabaseClient, mobile: string): Promise<string> {
  const verified = await db.from('phone_verifications').select('user_id').eq('phone', mobile).maybeSingle();
  if (verified.error) throw new Error('LOGIN_FAILED');
  if (verified.data?.user_id) return verified.data.user_id;
  const holders = await db.from('profiles').select('id').or(`phone.eq.${mobile},phone.eq.+91${mobile},phone.eq.91${mobile},phone.eq.0${mobile}`).limit(2);
  if (holders.error) throw new Error('LOGIN_FAILED');
  // Two accounts with the same unverified number: never guess which one to open.
  if (holders.data.length > 1) throw new Error('MOBILE_ON_MANY_ACCOUNTS');
  const holder = holders.data[0]?.id;
  if (holder) {
    // The WhatsApp code proves this number, so it becomes the account's verified number.
    await db.from('phone_verifications').upsert({ user_id: holder, phone: mobile, provider: 'whatsapp', verified_at: new Date().toISOString() });
    return holder;
  }
  const created = await db.auth.admin.createUser({ email: PHONE_EMAIL(mobile), email_confirm: true, user_metadata: { phone: mobile } });
  if (created.error || !created.data.user) throw new Error('REGISTRATION_FAILED');
  await db.from('profiles').update({ phone: mobile }).eq('id', created.data.user.id);
  await db.from('phone_verifications').upsert({ user_id: created.data.user.id, phone: mobile, provider: 'whatsapp', verified_at: new Date().toISOString() });
  return created.data.user.id;
}

async function sessionTokenFor(db: SupabaseClient, userId: string) {
  const user = await db.auth.admin.getUserById(userId);
  const email = user.data.user?.email;
  if (!email) throw new Error('LOGIN_FAILED');
  const link = await db.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = link.data.properties?.hashed_token;
  if (link.error || !tokenHash) throw new Error('LOGIN_FAILED');
  return tokenHash;
}

const OTP_SEND_BUDGET_MS = 5000;

/** Obvious fake numbers (9999999999, 9898989898, 9876543210 …) never get a code. */
export function isFakeMobile(mobile: string) {
  if (new Set(mobile).size <= 2) return true;
  return '01234567890123456789'.includes(mobile) || '98765432109876543210'.includes(mobile);
}

/** Tries each SIM in turn with what is left of the time budget; never runs past it. */
async function sendOtpWithin(keys: string[], mobile: string, text: string, budgetMs: number): Promise<SendResult> {
  const deadline = Date.now() + budgetMs;
  let last: SendResult = { phone: `+91${mobile}`, ok: false, error: 'NO_SENDER' };
  for (const key of keys) {
    const left = deadline - Date.now();
    if (left < 300) return last.error === 'NO_SENDER' ? { ...last, error: 'TIMEOUT' } : last;
    last = await sendOne(key, mobile, text, { timeoutMs: left, strict: true });
    if (last.ok || last.error === 'TIMEOUT') return last;
  }
  return last;
}

/** One log row per failure plus the admin's red bell (grouped by reason). Never throws. */
async function reportLoginIssue(db: SupabaseClient, reason: string, mobile: string | null, detail: string) {
  const at = new Date().toISOString();
  try { await db.from('login_issue_log').insert({ stage: 'whatsapp_otp', code: reason.slice(0, 80), phone: mobile }); } catch { /* logging must not block login */ }
  try {
    await db.rpc('raise_admin_alert', {
      _kind: 'whatsapp', _key: `whatsapp:login-otp:${reason}`,
      _te: `⚠️ అలర్ట్: ${mobile ?? 'యూజర్'} కు OTP వెళ్ళలేదు / వాట్సాప్ API (7032436036) లాగౌట్ అయింది, వెంటనే చెక్ చేయండి.`,
      _en: `Alert: OTP to ${mobile ?? 'a member'} not delivered (${reason}) / WhatsApp API (7032436036) may be logged out. Check now.`,
      _details: `phone=${mobile ?? '-'} reason=${detail} at=${at}`.slice(0, 1000),
    });
  } catch (error) { console.error('[send-whatsapp] admin alert failed', error instanceof Error ? error.message : error); }
}

async function sendLoginOtp(db: SupabaseClient, body: Record<string, unknown>, res: any) {
  const mobile = toIndianMobile(body['phone']);
  if (!mobile) return res.status(400).json({ error: 'VALID_MOBILE_REQUIRED' });
  if (isFakeMobile(mobile)) return res.status(400).json({ error: 'FAKE_MOBILE' });
  const { data: row } = await db.from('app_settings').select('value').eq('key', otpKey(mobile)).maybeSingle();
  const previous = row?.value ?? null;
  const record = parseOtpRecord(previous);
  const now = Date.now();
  if (record && now - record.sentAt < OTP_RESEND_GAP_MS) {
    return res.status(429).json({ error: 'OTP_RESEND_TOO_SOON', retryAfter: Math.ceil((OTP_RESEND_GAP_MS - (now - record.sentAt)) / 1000) });
  }
  const sameWindow = record && now - record.windowStart < OTP_SEND_WINDOW_MS;
  const sends = sameWindow ? record.sends + 1 : 1;
  if (sends > OTP_MAX_SENDS_PER_WINDOW) return res.status(429).json({ error: 'OTP_TOO_MANY_REQUESTS' });

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const next: OtpRecord = { hash: otpHash(mobile, code), expiresAt: now + OTP_TTL_MS, attempts: 0, sentAt: now, windowStart: sameWindow ? record.windowStart : now, sends };
  if (!(await replaceOtp(db, mobile, previous, next))) return res.status(409).json({ error: 'OTP_BUSY' });
  // Main SIM first, then SIM 2-10 — all within one 5 s budget, after which the member is moved to Google sign-in.
  const result = await sendOtpWithin(await mainThenBulkKeys(db), mobile, otpMessage(code, await readTemplates(db)), OTP_SEND_BUDGET_MS);
  if (!result.ok) {
    // 401/402/403/423 from WaSender: every SIM is expired (trial/plan), logged out or blocked, not the number.
    const senderDown = /^(NO_SENDER|HTTP_(401|402|403|423))$/.test(result.error ?? '');
    const reason = result.error === 'TIMEOUT' ? 'WHATSAPP_TIMEOUT' : senderDown ? 'WHATSAPP_SENDER_DOWN' : 'WHATSAPP_SEND_FAILED';
    console.error('[send-whatsapp] login code not sent', result.error);
    // The code never left: undo it so a later retry is not blocked by the resend gap.
    await replaceOtp(db, mobile, JSON.stringify(next), previous === null ? null : record).catch(() => false);
    await reportLoginIssue(db, reason, mobile, result.error ?? 'unknown');
    return res.status(502).json({ error: reason });
  }
  return res.status(200).json({ success: true, expiresIn: OTP_TTL_MS / 1000 });
}

type OtpCheck = { mobile: string } | { status: number; payload: Record<string, unknown> };

/** Checks a typed 6-digit code once; a correct code is used up so it cannot be replayed. */
async function checkOtpCode(db: SupabaseClient, body: Record<string, unknown>): Promise<OtpCheck> {
  const mobile = toIndianMobile(body['phone']);
  const code = typeof body['code'] === 'string' ? body['code'] : '';
  if (!mobile || !/^\d{6}$/.test(code)) return { status: 400, payload: { error: 'INVALID_CODE' } };
  const { data: row } = await db.from('app_settings').select('value').eq('key', otpKey(mobile)).maybeSingle();
  const previous = row?.value ?? null;
  const record = parseOtpRecord(previous);
  if (!record || !record.hash || Date.now() > record.expiresAt) return { status: 400, payload: { error: 'OTP_EXPIRED' } };
  if (record.attempts >= OTP_MAX_ATTEMPTS) return { status: 429, payload: { error: 'OTP_TOO_MANY_ATTEMPTS' } };

  const expected = Buffer.from(record.hash, 'hex');
  const actual = Buffer.from(otpHash(mobile, code), 'hex');
  const matches = expected.length === actual.length && timingSafeEqual(expected, actual);
  // Every guess is recorded first; a correct code also replaces its hash so it works only once.
  const next: OtpRecord = { ...record, hash: matches ? 'used' : record.hash, attempts: record.attempts + 1 };
  if (!(await replaceOtp(db, mobile, previous, next))) return { status: 409, payload: { error: 'OTP_BUSY' } };
  if (!matches) return { status: 400, payload: { error: 'OTP_INCORRECT', attemptsLeft: Math.max(0, OTP_MAX_ATTEMPTS - next.attempts) } };
  return { mobile };
}

/**
 * Signed-in member proved this number on WhatsApp: it becomes their verified mobile. Same rules as the old SMS
 * verification (src/lib/phone-auth.functions.ts attachVerifiedPhone): one number per account, one change allowed.
 */
async function attachVerifiedPhone(db: SupabaseClient, userId: string, phone: string) {
  const other = await db.from('profiles').select('id').neq('id', userId).like('phone', `%${phone}`).limit(5);
  if (other.error) throw new Error('DATABASE_ERROR');
  if ((other.data ?? []).length > 0) throw new Error('MOBILE_ALREADY_REGISTERED');
  const claimed = await db.from('phone_verifications').select('user_id').eq('phone', phone).neq('user_id', userId).maybeSingle();
  if (claimed.error) throw new Error('DATABASE_ERROR');
  if (claimed.data) throw new Error('MOBILE_ALREADY_REGISTERED');
  const existing = await db.from('phone_verifications').select('phone').eq('user_id', userId).maybeSingle();
  if (existing.data && existing.data.phone !== phone) {
    const used = await db.from('profile_phone_changes').select('user_id').eq('user_id', userId).maybeSingle();
    if (used.data) throw new Error('PHONE_CHANGE_ALREADY_USED');
    await db.from('profile_phone_changes').insert({ user_id: userId });
  }
  const saved = await db.from('profiles').update({ phone }).eq('id', userId);
  if (saved.error) throw new Error(saved.error.message.includes('MOBILE_ALREADY_REGISTERED') ? 'MOBILE_ALREADY_REGISTERED' : 'DATABASE_ERROR');
  const verified = await db.from('phone_verifications').upsert({ user_id: userId, phone, provider: 'whatsapp', verified_at: new Date().toISOString() });
  if (verified.error) throw new Error(verified.error.code === '23505' ? 'MOBILE_ALREADY_REGISTERED' : 'DATABASE_ERROR');
}

async function verifyLoginOtp(db: SupabaseClient, body: Record<string, unknown>, res: any) {
  const checked = await checkOtpCode(db, body);
  if ('status' in checked) return res.status(checked.status).json(checked.payload);
  const mobile = checked.mobile;

  const userId = await accountForMobile(db, mobile);
  const blocked = await db.from('account_blocks').select('user_id').eq('user_id', userId).maybeSingle();
  if (blocked.error) throw new Error('LOGIN_FAILED');
  if (blocked.data) return res.status(403).json({ error: 'ACCOUNT_BLOCKED' });
  const tokenHash = await sessionTokenFor(db, userId);
  return res.status(200).json({ success: true, tokenHash, phone: mobile });
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const apiKey = process.env['WASENDER_API_KEY'];
    const db = supabaseAdmin();
    if (!apiKey || !db) {
      console.error('[send-whatsapp] missing WASENDER_API_KEY or Supabase server credentials');
      if (db && req.body?.type === 'login_otp_send') await reportLoginIssue(db, 'WHATSAPP_NOT_CONFIGURED', toIndianMobile(req.body?.phone), 'WASENDER_API_KEY missing');
      return res.status(503).json({ error: 'WHATSAPP_NOT_CONFIGURED' });
    }

    const requestBody = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {};
    // Signed-out login by WhatsApp code: allowed only while the admin keeps the WhatsApp OTP switch on.
    if (requestBody['type'] === 'login_otp_send' || requestBody['type'] === 'login_otp_verify') {
      if (!(await whatsappLoginEnabled(db))) return res.status(403).json({ error: 'WHATSAPP_LOGIN_DISABLED' });
      try {
        return requestBody['type'] === 'login_otp_send'
          ? await sendLoginOtp(db, requestBody, res)
          : await verifyLoginOtp(db, requestBody, res);
      } catch (error) {
        const code = error instanceof Error ? error.message : '';
        if (code === 'MOBILE_ON_MANY_ACCOUNTS') return res.status(409).json({ error: code });
        throw error;
      }
    }

    const auth = String(req.headers?.authorization ?? '');
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!token) return res.status(401).json({ error: 'UNAUTHORIZED' });
    const { data: userData, error: userError } = await db.auth.getUser(token);
    const user = userData?.user;
    if (userError || !user) return res.status(401).json({ error: 'UNAUTHORIZED' });

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const type = body.type;

    // Signed-in member verifying their own mobile: same WhatsApp code, then saved as their verified number.
    if (type === 'verify_otp_send') return await sendLoginOtp(db, body, res);
    if (type === 'verify_otp_verify') {
      const checked = await checkOtpCode(db, body);
      if ('status' in checked) return res.status(checked.status).json(checked.payload);
      try { await attachVerifiedPhone(db, user.id, checked.mobile); }
      catch (error) {
        const code = error instanceof Error ? error.message : '';
        if (code === 'MOBILE_ALREADY_REGISTERED' || code === 'PHONE_CHANGE_ALREADY_USED') return res.status(409).json({ error: code });
        throw error;
      }
      return res.status(200).json({ success: true, phone: checked.mobile });
    }

    if (type === 'welcome') {
      const { data: profile } = await db.from('profiles').select('phone, created_at').eq('id', user.id).maybeSingle();
      const createdAt = Date.parse(profile?.created_at ?? user.created_at ?? '');
      if (!Number.isFinite(createdAt) || Date.now() - createdAt > WELCOME_WINDOW_MS) {
        return res.status(200).json({ success: true, skipped: 'NOT_NEW_ACCOUNT', results: [] });
      }
      const mobile = toIndianMobile(profile?.phone) ?? toIndianMobile(user.phone);
      if (!mobile) return res.status(200).json({ success: true, skipped: 'NO_MOBILE', results: [] });
      if ((await alreadyWelcomed(db, [mobile])).has(mobile)) return res.status(200).json({ success: true, skipped: 'ALREADY_WELCOMED', results: [] });
      const results = [await sendWithFailover(await mainThenBulkKeys(db), mobile, WELCOME_MESSAGE)];
      await recordWelcomed(db, results, 'signup');
      return res.status(200).json({ success: results.every(r => r.ok), results });
    }

    // Numbers the admin just added: the same A-to-Z guide, once per number, a few per request.
    if (type === 'admin_welcome') {
      const { data: isAdmin, error: roleError } = await db.rpc('has_role', { _user_id: user.id, _role: 'admin' });
      if (roleError || isAdmin !== true) return res.status(403).json({ error: 'ADMIN_ONLY' });
      const rawPhones: unknown[] = Array.isArray(body.phones) ? body.phones : [];
      if (rawPhones.length > CHUNK_SIZE) return res.status(400).json({ error: 'TOO_MANY_PHONES', max: CHUNK_SIZE });
      const mobiles = [...new Set(rawPhones.map(toIndianMobile).filter((m): m is string => Boolean(m)))];
      const skip = new Set([...(await optedOut(db, mobiles)), ...(await alreadyWelcomed(db, mobiles))]);
      const results = await sendAllRotating(await bulkKeys(db), mobiles.filter(m => !skip.has(m)), WELCOME_MESSAGE);
      await recordWelcomed(db, results, 'admin');
      return res.status(200).json({ success: results.every(r => r.ok), results, skipped: skip.size });
    }

    // "Need Payment Help" on the payment screen: alert the admin on WhatsApp, at most once per 30 minutes per user.
    if (type === 'payment_help') {
      const since = new Date(Date.now() - PAYMENT_HELP_WINDOW_MS).toISOString();
      const recent = await db.from('payment_help_requests').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', since);
      if ((recent.count ?? 0) > 0) return res.status(200).json({ success: true, skipped: 'RECENT' });
      const { data: profile } = await db.from('profiles').select('phone, full_name').eq('id', user.id).maybeSingle();
      const mobile = toIndianMobile(profile?.phone) ?? toIndianMobile(user.phone);
      const name = String(profile?.full_name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
      const who = mobile ? `+91${mobile}${name ? ` (${name})` : ''}` : name || user.id.slice(0, 8);
      // A SIM cannot message itself, so the bulk SIMs go first and the main SIM last.
      const result = await sendWithFailover([...(await mainThenBulkKeys(db))].reverse(), ADMIN_ALERT_PHONE, `💰 Payment Help Alert: యూజర్ ${who} పేమెంట్ కోసం సహాయం కోరుతున్నారు`);
      await db.from('payment_help_requests').insert({ user_id: user.id, phone: mobile, source: 'button', alerted: result.ok });
      return res.status(200).json({ success: result.ok });
    }

    // 10 + 3 referral unlock: the member's new numbers get the invite once each, from 7032436036 first.
    if (type === 'viral_invites') {
      const { data: unlocked, error: unlockError } = await db.rpc('viral_unlocked', { _user: user.id });
      if (unlockError || unlocked !== true) return res.status(403).json({ error: 'NOT_UNLOCKED' });
      const { data: pending, error: pendingError } = await db.from('viral_referral_numbers')
        .select('id, mobile').eq('user_id', user.id).eq('existed', false).is('invited_at', null).order('id').limit(CHUNK_SIZE);
      if (pendingError) throw pendingError;
      const rows = (pending ?? []).filter(r => toIndianMobile(r.mobile));
      const refused = await optedOut(db, rows.map(r => r.mobile));
      const keys = await mainThenBulkKeys(db);
      const results: SendResult[] = [];
      for (const row of rows) {
        const result = refused.has(row.mobile) ? { phone: `+91${row.mobile}`, ok: false, error: 'OPTED_OUT' } : await sendWithFailover(keys, row.mobile, VIRAL_INVITE_MESSAGE);
        results.push(result);
        await db.from('viral_referral_numbers').update({ invited_at: new Date().toISOString(), invite_ok: result.ok }).eq('id', row.id);
      }
      return res.status(200).json({ success: results.every(r => r.ok), sent: results.filter(r => r.ok).length, more: rows.length === CHUNK_SIZE });
    }

    if (type === 'provider_contacts') {
      const batchId = typeof body.batchId === 'string' ? body.batchId : '';
      const offset = Number.isInteger(body.offset) && body.offset >= 0 ? body.offset : 0;
      if (!/^[0-9a-f-]{36}$/i.test(batchId)) return res.status(400).json({ error: 'INVALID_BATCH' });

      const { data: batch } = await db
        .from('provider_contact_batches')
        .select('id, user_id, status, created_at')
        .eq('id', batchId)
        .maybeSingle();
      if (!batch || batch.user_id !== user.id) return res.status(404).json({ error: 'BATCH_NOT_FOUND' });
      if (batch.status !== 'pending' || Date.now() - Date.parse(batch.created_at) > CONTACTS_WINDOW_MS) {
        return res.status(200).json({ success: true, skipped: 'BATCH_CLOSED', results: [], nextOffset: null });
      }

      const { data: contacts, error: contactsError } = await db
        .from('provider_contacts')
        .select('mobile')
        .eq('batch_id', batchId)
        .eq('user_id', user.id)
        .order('id')
        .range(offset, offset + CHUNK_SIZE - 1);
      if (contactsError) throw contactsError;

      const mobiles = (contacts ?? [])
        .map(c => toIndianMobile(c.mobile))
        .filter((m): m is string => Boolean(m));
      const refused = await optedOut(db, mobiles);
      // Bulk: only the 9 bulk SIMs, keeping the Main Promotion SIM free.
      const results = await sendAllRotating(await bulkKeys(db), mobiles.filter(m => !refused.has(m)), CONTACT_MESSAGE);
      const nextOffset = (contacts?.length ?? 0) === CHUNK_SIZE ? offset + CHUNK_SIZE : null;
      return res.status(200).json({ success: results.every(r => r.ok), results, nextOffset });
    }

    if (type === 'admin') {
      const { data: isAdmin, error: roleError } = await db.rpc('has_role', { _user_id: user.id, _role: 'admin' });
      if (roleError || isAdmin !== true) return res.status(403).json({ error: 'ADMIN_ONLY' });

      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!message || message.length > MAX_ADMIN_MESSAGE) return res.status(400).json({ error: 'INVALID_MESSAGE' });
      const rawPhones: unknown[] = Array.isArray(body.phones) ? body.phones : [body.phones];
      if (rawPhones.length > CHUNK_SIZE) return res.status(400).json({ error: 'TOO_MANY_PHONES', max: CHUNK_SIZE });
      const mobiles = [...new Set(rawPhones.map(toIndianMobile).filter((m): m is string => Boolean(m)))];
      if (!mobiles.length) return res.status(400).json({ error: 'NO_VALID_PHONES' });

      const refused = await optedOut(db, mobiles);
      const results = await sendAllRotating(await bulkKeys(db), mobiles.filter(m => !refused.has(m)), message);
      const skipped = [...refused].map(m => ({ phone: `+91${m}`, ok: false, error: 'OPTED_OUT' }));
      return res.status(200).json({ success: results.every(r => r.ok), results: [...results, ...skipped] });
    }

    return res.status(400).json({ error: 'INVALID_TYPE' });
  } catch (error) {
    console.error('[send-whatsapp] unexpected failure', error instanceof Error ? error.message : error);
    return res.status(500).json({ error: 'Failed to send message' });
  }
}

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { AdminAlertKind } from '@/lib/admin-alerts.server';

const tokenInput = z.object({ idToken: z.string().min(100).max(4000) }).strict();
const PHONE_EMAIL = (phone: string) => `${phone}@phone.returnconnect.app`;

async function admin() {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  return supabaseAdmin;
}

async function alertAdmin(kind: AdminAlertKind, key: string, te: string, en: string, details: string) {
  const { raiseAdminAlert } = await import('@/lib/admin-alerts.server');
  await raiseAdminAlert(await admin(), kind, key, te, en, details);
}

/** Records the verified number on the account; a different verified number may be swapped in only once. */
async function attachVerifiedPhone(userId: string, phone: string) {
  const db = await admin();
  const other = await db.from('profiles').select('id').neq('id', userId).like('phone', `%${phone}`).limit(5);
  if (other.error) throw new Error('DATABASE_ERROR');
  if ((other.data ?? []).some(row => row.id !== userId)) throw new Error('MOBILE_ALREADY_REGISTERED');
  const existing = await db.from('phone_verifications').select('phone').eq('user_id', userId).maybeSingle();
  if (existing.data && existing.data.phone !== phone) {
    const used = await db.from('profile_phone_changes').select('user_id').eq('user_id', userId).maybeSingle();
    if (used.data) throw new Error('PHONE_CHANGE_ALREADY_USED');
    await db.from('profile_phone_changes').insert({ user_id: userId });
  }
  const saved = await db.from('profiles').update({ phone }).eq('id', userId);
  if (saved.error) throw new Error(saved.error.message.includes('MOBILE_ALREADY_REGISTERED') ? 'MOBILE_ALREADY_REGISTERED' : 'DATABASE_ERROR');
  const verified = await db.from('phone_verifications').upsert({ user_id: userId, phone, provider: 'firebase', verified_at: new Date().toISOString() });
  if (verified.error) throw new Error(verified.error.code === '23505' ? 'MOBILE_ALREADY_REGISTERED' : 'DATABASE_ERROR');
}

async function verifyToken(idToken: string) {
  const { verifiedPhoneFromFirebaseToken } = await import('./firebase-token.server');
  return verifiedPhoneFromFirebaseToken(idToken);
}

const lastOtpAlert = new Map<string, number>();
const otpFailureInput = z.object({
  code: z.string().regex(/^[A-Za-z0-9/_-]{1,60}$/),
  host: z.string().regex(/^[a-z0-9.-]{1,80}$/i),
}).strict();

/**
 * Rings the admin's red bell with the exact Firebase reason an SMS code was refused. Open to signed-out
 * visitors (most failures happen before login); repeats of one code are throttled and the alert is deduplicated.
 */
export const reportOtpFailure = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => otpFailureInput.parse(data))
  .handler(async ({ data }) => {
    const key = data.code.toLowerCase();
    const now = Date.now();
    if (now - (lastOtpAlert.get(key) ?? 0) < 60_000) return { ok: true };
    lastOtpAlert.set(key, now);
    const quota = key === 'auth/quota-exceeded';
    await alertAdmin(quota ? 'otp_quota' : 'otp_failure', key,
      `🚨🔔 SMS OTP విఫలం: ${data.code}`, `Firebase rejected the SMS OTP: ${data.code}`, `code=${data.code} host=${data.host}`);
    return { ok: true };
  });

/** Signed-in member: confirm their own mobile with the SMS code (needed for voting). */
export const verifyMyPhone = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => tokenInput.parse(data))
  .handler(async ({ data, context }) => {
    const phone = await verifyToken(data.idToken);
    try { await attachVerifiedPhone(context.userId, phone); }
    catch (error) {
      if (error instanceof Error && error.message === 'DATABASE_ERROR') await alertAdmin('database', 'phone-verify', 'మొబైల్ ధృవీకరణ సేవ్ కావడం లేదు', 'Saving a verified mobile failed', context.userId);
      throw error;
    }
    return { phone };
  });

/**
 * Login / registration with only a mobile number. The person proves the number with the SMS code;
 * they are signed in to the account whose verified number it is, or a new account is created for it.
 */
export const phoneLogin = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => tokenInput.parse(data))
  .handler(async ({ data }) => {
    const phone = await verifyToken(data.idToken);
    const db = await admin();
    const verified = await db.from('phone_verifications').select('user_id').eq('phone', phone).maybeSingle();
    let userId = verified.data?.user_id ?? null;
    if (!userId) {
      const holder = await db.from('profiles').select('id').like('phone', `%${phone}`).limit(1).maybeSingle();
      // A different account typed this number without proving it; that account must not be handed over.
      if (holder.data) throw new Error('MOBILE_ON_OTHER_ACCOUNT');
      const created = await db.auth.admin.createUser({ email: PHONE_EMAIL(phone), email_confirm: true, user_metadata: { phone } });
      if (created.error || !created.data.user) {
        await alertAdmin('auth', 'phone-register', 'మొబైల్‌తో కొత్త ఖాతా తెరవడం విఫలమైంది', 'Creating an account from a verified mobile failed', created.error?.message ?? 'no user');
        throw new Error('REGISTRATION_FAILED');
      }
      userId = created.data.user.id;
      await attachVerifiedPhone(userId, phone);
    }
    const user = await db.auth.admin.getUserById(userId);
    const email = user.data.user?.email;
    if (!email) throw new Error('LOGIN_FAILED');
    const link = await db.auth.admin.generateLink({ type: 'magiclink', email });
    const tokenHash = link.data.properties?.hashed_token;
    if (link.error || !tokenHash) {
      await alertAdmin('auth', 'phone-login', 'మొబైల్ లాగిన్ విఫలమవుతోంది', 'Mobile login (session link) is failing', link.error?.message ?? 'no token');
      throw new Error('LOGIN_FAILED');
    }
    return { tokenHash };
  });

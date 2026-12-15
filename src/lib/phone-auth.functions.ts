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
async function attachVerifiedPhone(userId: string, phone: string, provider: 'firebase' | 'whatsapp' = 'firebase') {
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
  const verified = await db.from('phone_verifications').upsert({ user_id: userId, phone, provider, verified_at: new Date().toISOString() });
  if (verified.error) throw new Error(verified.error.code === '23505' ? 'MOBILE_ALREADY_REGISTERED' : 'DATABASE_ERROR');
}

/** A one-time session link for the account; the browser exchanges it for a normal Supabase session. */
async function sessionTokenFor(userId: string) {
  const db = await admin();
  const user = await db.auth.admin.getUserById(userId);
  const email = user.data.user?.email;
  if (!email) throw new Error('LOGIN_FAILED');
  const link = await db.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = link.data.properties?.hashed_token;
  if (link.error || !tokenHash) {
    await alertAdmin('auth', 'phone-login', 'మొబైల్ లాగిన్ విఫలమవుతోంది', 'Mobile login (session link) is failing', link.error?.message ?? 'no token');
    throw new Error('LOGIN_FAILED');
  }
  return tokenHash;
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

const googleFailureInput = z.object({
  code: z.string().regex(/^[A-Za-z0-9/_-]{1,60}$/),
  stage: z.enum(['popup', 'server']),
  host: z.string().regex(/^[a-z0-9.-]{1,80}$/i),
}).strict();

/** Rings the admin's red bell with the exact reason "Continue with Google" failed; throttled and deduplicated like OTP failures. */
export const reportGoogleFailure = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => googleFailureInput.parse(data))
  .handler(async ({ data }) => {
    const key = `google:${data.stage}:${data.code.toLowerCase()}`;
    const now = Date.now();
    if (now - (lastOtpAlert.get(key) ?? 0) < 60_000) return { ok: true };
    lastOtpAlert.set(key, now);
    await alertAdmin('auth', key, `🚨 Google లాగిన్ విఫలం: ${data.code}`, `Continue with Google failed (${data.stage}): ${data.code}`, `code=${data.code} stage=${data.stage} host=${data.host}`);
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
    const { currentLoginConfig } = await import('./login-config.server');
    if (!(await currentLoginConfig()).enable_otp_login) throw new Error('OTP_LOGIN_DISABLED');
    return { tokenHash: await loginProvenPhone(await verifyToken(data.idToken), 'firebase') };
  });

/** Signs in to the account whose verified number this is, the number's own invite account, or a new account. */
async function loginProvenPhone(phone: string, provider: 'firebase' | 'whatsapp') {
  const db = await admin();
  const verified = await db.from('phone_verifications').select('user_id').eq('phone', phone).maybeSingle();
  let userId = verified.data?.user_id ?? null;
  if (!userId) {
    const holder = await db.from('profiles').select('id').like('phone', `%${phone}`).limit(1).maybeSingle();
    if (holder.data) {
      // The number's own account (opened from a WhatsApp invite): the code now proves it.
      const owner = await db.auth.admin.getUserById(holder.data.id);
      if (owner.data.user?.email !== PHONE_EMAIL(phone)) throw new Error('MOBILE_ON_OTHER_ACCOUNT');
      await attachVerifiedPhone(holder.data.id, phone, provider);
      return sessionTokenFor(holder.data.id);
    }
    const created = await db.auth.admin.createUser({ email: PHONE_EMAIL(phone), email_confirm: true, user_metadata: { phone } });
    if (created.error || !created.data.user) {
      await alertAdmin('auth', 'phone-register', 'మొబైల్‌తో కొత్త ఖాతా తెరవడం విఫలమైంది', 'Creating an account from a verified mobile failed', created.error?.message ?? 'no user');
      throw new Error('REGISTRATION_FAILED');
    }
    userId = created.data.user.id;
    await attachVerifiedPhone(userId, phone, provider);
  }
  return sessionTokenFor(userId);
}

const whatsappInput = z.object({ phone: z.string().regex(/^[6-9]\d{9}$/), code: z.string().regex(/^\d{6}$/) }).strict();

/** Login / registration with the 6-digit code sent to the person's own WhatsApp by /api/send-whatsapp. */
export const whatsappLogin = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => whatsappInput.parse(data))
  .handler(async ({ data }) => {
    const { currentLoginConfig } = await import('./login-config.server');
    if (!(await currentLoginConfig()).enable_whatsapp_login) throw new Error('WHATSAPP_LOGIN_DISABLED');
    const { checkWhatsappLoginCode } = await import('./whatsapp-otp.server');
    const result = await checkWhatsappLoginCode(data.phone, data.code);
    if (result !== 'OK') throw new Error(`CODE_${result}`);
    return { tokenHash: await loginProvenPhone(data.phone, 'whatsapp') };
  });

/**
 * "Continue with Google" in the login modal: Firebase proves the Gmail address in a popup (no page redirect), then
 * the person is signed in to the account with that address, or a new account is opened for it. The verified
 * address is saved on the profile so the admin sees Gmail and mobile together; `hasMobile` tells the modal
 * whether to ask for the number before continuing.
 */
export const googleLogin = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => tokenInput.parse(data))
  .handler(async ({ data }) => {
    const { currentLoginConfig } = await import('./login-config.server');
    if (!(await currentLoginConfig()).enable_google_login) throw new Error('GOOGLE_LOGIN_DISABLED');
    const { verifiedGoogleFromFirebaseToken } = await import('./firebase-token.server');
    const google = await verifiedGoogleFromFirebaseToken(data.idToken);
    const db = await admin();
    const created = await db.auth.admin.createUser({ email: google.email, email_confirm: true, user_metadata: { full_name: google.name, name: google.name } });
    if (created.error && created.error.code !== 'email_exists' && !/already/i.test(created.error.message)) {
      await alertAdmin('auth', 'google-register', 'Google తో కొత్త ఖాతా తెరవడం విఫలమైంది', 'Creating an account from Google sign-in failed', created.error.message);
      throw new Error('REGISTRATION_FAILED');
    }
    const link = await db.auth.admin.generateLink({ type: 'magiclink', email: google.email });
    const tokenHash = link.data.properties?.hashed_token;
    const userId = link.data.user?.id;
    if (link.error || !tokenHash || !userId) {
      await alertAdmin('auth', 'google-login', 'Google లాగిన్ విఫలమవుతోంది', 'Google login (session link) is failing', link.error?.message ?? 'no token');
      throw new Error('LOGIN_FAILED');
    }
    const profile = await db.from('profiles').select('full_name, phone').eq('id', userId).maybeSingle();
    const needsName = !profile.data?.full_name?.trim() && !!google.name;
    // A name the content filter refuses is simply not copied; the address is still saved.
    const saved = await db.from('profiles').update({ email: google.email, ...(needsName ? { full_name: google.name } : {}) }).eq('id', userId);
    if (saved.error && needsName) await db.from('profiles').update({ email: google.email }).eq('id', userId);
    return { tokenHash, hasMobile: /^[6-9]\d{9}$/.test(profile.data?.phone ?? '') };
  });

const inviteInput = z.object({ code: z.string().regex(/^[a-z0-9]{6,32}$/) }).strict();

/**
 * One tap from the WhatsApp invite: the invited number gets its own new account (with the inviter's chosen
 * profession) and is signed in without an SMS code. The link was sent to that WhatsApp number, so it stands in
 * for proof only for a brand-new account: it never opens an existing member's account, is single-use and
 * expires, and the number stays unverified, so voting still needs the Firebase SMS code.
 */
export const inviteLogin = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => inviteInput.parse(data))
  .handler(async ({ data }) => {
    const db = await admin();
    const invite = await db.from('invites').select('code, phone, claimed_by, expires_at').eq('code', data.code).maybeSingle();
    if (!invite.data) throw new Error('INVITE_NOT_FOUND');
    if (invite.data.claimed_by) throw new Error('INVITE_USED');
    if (new Date(invite.data.expires_at) <= new Date()) throw new Error('INVITE_EXPIRED');
    const phone = invite.data.phone;
    const holder = await db.from('profiles').select('id').like('phone', `%${phone}`).limit(1).maybeSingle();
    if (holder.data) throw new Error('ALREADY_MEMBER');
    const created = await db.auth.admin.createUser({ email: PHONE_EMAIL(phone), email_confirm: true, user_metadata: { phone } });
    if (created.error || !created.data.user) throw new Error('ALREADY_MEMBER');
    const userId = created.data.user.id;
    // Reserve the invite atomically; a second tap racing this one gets nothing.
    const reserved = await db.from('invites').update({ claimed_by: userId, claimed_at: new Date().toISOString() })
      .eq('code', data.code).is('claimed_by', null).select('code');
    if (reserved.error || !reserved.data?.length) {
      await db.auth.admin.deleteUser(userId);
      throw new Error('INVITE_USED');
    }
    return { tokenHash: await sessionTokenFor(userId) };
  });

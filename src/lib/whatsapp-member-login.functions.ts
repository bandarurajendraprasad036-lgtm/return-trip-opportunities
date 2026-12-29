import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

const codeInput = z.string().regex(/^Member_[A-HJ-NP-Z2-9]{6}$/);
const secretInput = z.string().regex(/^[0-9a-f]{64}$/);
/** The page polls this often, so the site-wide ceiling also bounds a flood of fake codes. */
const STARTS_PER_HOUR = 600;

async function db() {
  return (await import('@/integrations/supabase/client.server')).supabaseAdmin;
}

async function sha256(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

async function whatsappLoginAllowed() {
  const { currentLoginConfig } = await import('./login-config.server');
  return (await currentLoginConfig()).enable_whatsapp_member_login;
}

/**
 * The home page's green WhatsApp button: registers this browser's random Member_XXXXXX code with a hash of a secret
 * only the browser knows. Nothing is proven yet; the code waits (10 minutes) for "Hi GayatriOne Member_XXXXXX".
 */
export const startWhatsAppMemberLogin = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({ code: codeInput, secret: secretInput }).strict().parse(input))
  .handler(async ({ data }) => {
    if (!(await whatsappLoginAllowed())) throw new Error('WHATSAPP_LOGIN_DISABLED');
    const admin = await db();
    const recent = await admin.from('whatsapp_login_sessions').select('code', { count: 'exact', head: true })
      .gt('created_at', new Date(Date.now() - 3_600_000).toISOString());
    if (recent.error || (recent.count ?? 0) >= STARTS_PER_HOUR) throw new Error('BUSY');
    const saved = await admin.from('whatsapp_login_sessions').insert({ code: data.code, secret_hash: await sha256(data.secret) });
    // A code already taken (practically never with 31^6 codes) is never reused: the browser makes a new one.
    if (saved.error) throw new Error(saved.error.code === '23505' ? 'CODE_TAKEN' : 'START_FAILED');
    return { ok: true };
  });

export type MemberLoginPoll = { status: 'pending' | 'expired' | 'used' } | { status: 'ok'; tokenHash: string };

/**
 * The page asks every few seconds. Once WhatsApp has delivered that code from a number, the browser holding the
 * secret is signed in to that number's account (opened for it if new), exactly as a proven WhatsApp/SMS code would.
 * Claiming is a conditional update, so two tabs or a replay can never use one code twice.
 */
export const pollWhatsAppMemberLogin = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({ code: codeInput, secret: secretInput }).strict().parse(input))
  .handler(async ({ data }): Promise<MemberLoginPoll> => {
    const admin = await db();
    const row = await admin.from('whatsapp_login_sessions').select('secret_hash,status,phone,wa_name,expires_at').eq('code', data.code).maybeSingle();
    if (row.error) throw new Error('POLL_FAILED');
    // Unknown code or wrong secret look the same as an expired one: nothing to learn by guessing.
    if (!row.data || row.data.secret_hash !== await sha256(data.secret)) return { status: 'expired' };
    if (row.data.status === 'used') return { status: 'used' };
    if (row.data.status === 'pending') return { status: Date.parse(row.data.expires_at) > Date.now() ? 'pending' : 'expired' };
    if (!row.data.phone) return { status: 'expired' };
    if (!(await whatsappLoginAllowed())) throw new Error('WHATSAPP_LOGIN_DISABLED');

    const claimed = await admin.from('whatsapp_login_sessions').update({ status: 'used', used_at: new Date().toISOString() })
      .eq('code', data.code).eq('status', 'confirmed').select('code');
    if (claimed.error) throw new Error('POLL_FAILED');
    if (!claimed.data?.length) return { status: 'used' };

    const { loginProvenPhone } = await import('./phone-login.server');
    const tokenHash = await loginProvenPhone(row.data.phone, 'whatsapp');
    // Their WhatsApp name fills an empty profile name only; a name the content filter refuses is just skipped.
    const name = row.data.wa_name?.trim();
    if (name) {
      const verified = await admin.from('phone_verifications').select('user_id').eq('phone', row.data.phone).maybeSingle();
      const userId = verified.data?.user_id;
      if (userId) {
        const profile = await admin.from('profiles').select('full_name').eq('id', userId).maybeSingle();
        if (!profile.data?.full_name?.trim()) await admin.from('profiles').update({ full_name: name.slice(0, 80) }).eq('id', userId);
      }
    }
    return { status: 'ok', tokenHash };
  });

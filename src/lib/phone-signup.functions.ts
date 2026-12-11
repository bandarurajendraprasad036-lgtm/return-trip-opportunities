import { createServerFn } from '@tanstack/react-start';
import { phoneToEmail } from '@/lib/match';
import { hasValidMobile } from '@/lib/phone';
import { pinCredential } from '@/lib/phone-password';

/**
 * Creates a phone + PIN account that is confirmed immediately. Phone accounts use a synthetic
 * email nobody can receive, so the Supabase confirmation email must never be required.
 * An existing number is never overwritten: its PIN stays as it is.
 */
export const createPhoneAccount = createServerFn({ method: 'POST' })
  .inputValidator((input: { phone: string; pin: string }) => {
    const phone = String(input?.phone ?? '').replace(/\D/g, '').slice(-10);
    const pin = String(input?.pin ?? '');
    if (!hasValidMobile(phone)) throw new Error('INVALID_PHONE');
    if (!/^\d{4}$/.test(pin)) throw new Error('INVALID_PIN');
    return { phone, pin };
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const created = await supabaseAdmin.auth.admin.createUser({
      email: phoneToEmail(data.phone),
      password: pinCredential(data.pin),
      email_confirm: true,
      user_metadata: { phone: data.phone },
    });
    if (created.error) {
      const message = created.error.message.toLowerCase();
      if (message.includes('registered') || message.includes('exists')) return { status: 'exists' as const };
      throw new Error('SIGNUP_UNAVAILABLE');
    }
    return { status: 'created' as const };
  });

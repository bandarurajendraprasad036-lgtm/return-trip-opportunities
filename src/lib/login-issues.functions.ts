import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

export const LOGIN_ISSUE_STAGES = ['whatsapp_otp', 'google', 'firebase_sms', 'profile_save', 'session'] as const;
export type LoginIssueStage = (typeof LOGIN_ISSUE_STAGES)[number];

const STAGE_TE: Record<LoginIssueStage, string> = {
  whatsapp_otp: 'WhatsApp OTP విఫలం',
  google: 'Google లాగిన్ విఫలం',
  firebase_sms: 'SMS OTP లాగిన్ విఫలం',
  profile_save: 'ప్రొఫైల్ (మొబైల్/పేరు) సేవ్ కాలేదు',
  session: 'లాగిన్ సెషన్ నిలవలేదు',
};

const issueInput = z.object({
  stage: z.enum(LOGIN_ISSUE_STAGES),
  code: z.string().regex(/^[A-Za-z0-9/_:.-]{1,80}$/),
  phone: z.string().regex(/^[6-9]\d{9}$/).optional(),
  email: z.string().email().max(200).optional(),
  host: z.string().regex(/^[a-z0-9.-]{1,80}$/i),
}).strict();

const lastReport = new Map<string, number>();

/**
 * Any login / profile problem a member hits (open to signed-out visitors, since most happen before login):
 * one row in login_issue_log with phone/email, reason and time, and the admin's red bell with sound.
 * Repeats of the same person + reason within 30 s are dropped so the bell cannot be flooded.
 */
export const reportLoginIssue = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => issueInput.parse(data))
  .handler(async ({ data }) => {
    const who = data.phone ?? data.email ?? 'anonymous';
    const throttleKey = `${data.stage}:${data.code}:${who}`;
    const now = Date.now();
    if (now - (lastReport.get(throttleKey) ?? 0) < 30_000) return { ok: true };
    lastReport.set(throttleKey, now);
    if (lastReport.size > 5000) lastReport.clear();

    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { raiseAdminAlert } = await import('@/lib/admin-alerts.server');
    const at = new Date(now).toISOString();
    try {
      await supabaseAdmin.from('login_issue_log').insert({ stage: data.stage, code: data.code, phone: data.phone ?? null, email: data.email ?? null, host: data.host });
    } catch (error) { console.error('login issue log failed', error instanceof Error ? error.message : error); }
    await raiseAdminAlert(supabaseAdmin, data.stage === 'whatsapp_otp' ? 'whatsapp' : data.stage === 'profile_save' ? 'database' : 'auth',
      `login:${data.stage}:${data.code.toLowerCase()}`,
      `🚨🔔 ${STAGE_TE[data.stage]}: ${data.code}`,
      `Login problem (${data.stage}): ${data.code}`,
      `phone=${data.phone ?? '-'} email=${data.email ?? '-'} reason=${data.code} host=${data.host} at=${at}`);
    return { ok: true };
  });

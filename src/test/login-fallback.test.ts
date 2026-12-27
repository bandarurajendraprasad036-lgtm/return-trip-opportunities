import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { isFakeMobile as serverIsFake } from '../../api/send-whatsapp';
import { sendTemplate } from '../../api/_authkey';
import { isFakeMobile } from '@/lib/login-issues';
import { isWhatsAppDeliveryFailure, WhatsAppOtpError } from '@/lib/whatsapp-login';
import { encodedChunks } from '@/integrations/supabase/dual-storage';

afterEach(() => { vi.unstubAllGlobals(); });

const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

const OTP_CONFIG = { apiKey: 'key-12345678', otpWid: '111', serviceWid: '60026', vehicleWid: '60025', brandNumber: '917995799088', webhookToken: '' };

describe('WhatsApp code is "sent" only when Authkey accepted it', () => {
  it('rejects HTTP 200 that does not accept the message', async () => {
    vi.stubGlobal('fetch', reply(200, { Message: 'Template not approved' }));
    expect(await sendTemplate(OTP_CONFIG, '9123456780', '111', { '1': '123456' })).toMatchObject({ ok: false, error: 'NOT_ACCEPTED' });
  });
  it('accepts a log id or a submitted answer', async () => {
    vi.stubGlobal('fetch', reply(200, { Message: 'Submitted Successfully', LogID: '42' }));
    expect(await sendTemplate(OTP_CONFIG, '9123456780', '111', { '1': '123456' })).toMatchObject({ ok: true });
    vi.stubGlobal('fetch', reply(200, { Message: 'Submitted Successfully' }));
    expect(await sendTemplate(OTP_CONFIG, '9123456780', '111', { '1': '123456' })).toMatchObject({ ok: true });
  });
  it('reports a timeout separately', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw Object.assign(new Error('timed out'), { name: 'TimeoutError' }); }));
    expect(await sendTemplate(OTP_CONFIG, '9123456780', '111', { '1': '123456' }, 10)).toMatchObject({ ok: false, error: 'TIMEOUT' });
  });
  it('keeps the 5 s budget, uses the OTP template and moves the member to Google on failure', () => {
    const source = readFileSync('api/send-whatsapp.ts', 'utf8');
    expect(source).toContain('const OTP_SEND_BUDGET_MS = 5000');
    expect(source).toContain("raise_admin_alert");
    expect(source).toMatch(/sendOtpCode\(.*OTP_SEND_BUDGET_MS\)/);
    expect(source).toContain("sendTemplate(config, mobile, config.otpWid, { '1': code }, budgetMs)");
    expect(source).not.toMatch(/wasender/i);
  });
});

describe('fake numbers', () => {
  it('blocks obvious fakes on both sides and allows real-looking numbers', () => {
    for (const fake of ['9999999999', '9898989898', '9876543210', '6789012345', '7777777778']) {
      expect(isFakeMobile(fake)).toBe(true);
      expect(serverIsFake(fake)).toBe(true);
    }
    for (const real of ['9666932166', '6304234832', '9182736450']) {
      expect(isFakeMobile(real)).toBe(false);
      expect(serverIsFake(real)).toBe(false);
    }
  });
});

describe('fallback trigger', () => {
  it('moves on only when the code could not be delivered', () => {
    for (const code of ['WHATSAPP_SENDER_DOWN', 'WHATSAPP_SEND_FAILED', 'WHATSAPP_TIMEOUT', 'WHATSAPP_NOT_CONFIGURED', 'NETWORK_ERROR', 'HTTP_502']) {
      expect(isWhatsAppDeliveryFailure(new WhatsAppOtpError(code, null))).toBe(true);
    }
    for (const code of ['OTP_RESEND_TOO_SOON', 'VALID_MOBILE_REQUIRED', 'FAKE_MOBILE', 'OTP_INCORRECT']) {
      expect(isWhatsAppDeliveryFailure(new WhatsAppOtpError(code, null))).toBe(false);
    }
  });
});

describe('session cookie copy', () => {
  it('splits the encoded session without breaking a %XX escape and joins back exactly', () => {
    const session = JSON.stringify({ access_token: 'a'.repeat(1200), user: { name: 'గాయత్రి వన్ "member"', meta: 'x'.repeat(900) } });
    const chunks = encodedChunks(session, 500);
    expect(chunks.every(chunk => chunk.length <= 500 && !/%.?$/.test(chunk))).toBe(true);
    expect(decodeURIComponent(chunks.join(''))).toBe(session);
  });
});

describe('migration 0230', () => {
  const sql = readFileSync('drizzle/migrations/0230_login_fallback_profile_save.sql', 'utf8');
  it('lets Google / email accounts save their mobile without a WhatsApp code, keeping one number per account', () => {
    expect(sql).toContain("u.email_confirmed_at IS NOT NULL AND lower(coalesce(u.email,'')) NOT LIKE '%@phone.returnconnect.app'");
    expect(sql).toContain("RAISE EXCEPTION 'MOBILE_ALREADY_REGISTERED'");
    expect(sql).toContain("RAISE EXCEPTION 'PHONE_CHANGE_ALREADY_USED'");
  });
  it('adds gender, the issue log (admin read only) and real-time alerts', () => {
    expect(sql).toContain("gender IN ('male', 'female', 'other')");
    expect(sql).toContain('REVOKE ALL ON public.login_issue_log FROM anon, authenticated');
    expect(sql).toContain('ADD TABLE public.admin_alerts');
  });
});

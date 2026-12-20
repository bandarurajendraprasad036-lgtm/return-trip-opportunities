import { describe, expect, it } from 'vitest';
import { DEFAULT_HI_REPLY as SERVER_DEFAULT, hiReplyText } from '../../api/_whatsapp-config';
import { OTP_HI_HINT, otpMessage } from '../../api/send-whatsapp';
import { DEFAULT_HI_REPLY as ADMIN_DEFAULT } from '@/lib/whatsapp-settings';

describe('WhatsApp Welcome Menu', () => {
  it('admin manager shows exactly the default menu the server sends', () => {
    expect(ADMIN_DEFAULT).toBe(SERVER_DEFAULT);
  });

  it('OTP switch OFF: only the code and "reply Hi"', () => {
    const text = otpMessage('123456', { hiReply: 'Custom menu', otpWithMenu: false });
    expect(text).toContain('123456');
    expect(text.endsWith(OTP_HI_HINT)).toBe(true);
    expect(text).not.toContain('Custom menu');
  });

  it('OTP switch ON: the code with the full (custom) Welcome Menu below it', () => {
    const templates = { hiReply: 'Custom menu', otpWithMenu: true };
    const text = otpMessage('123456', templates);
    expect(text.startsWith('గాయత్రి వన్ లాగిన్ కోడ్: 123456')).toBe(true);
    expect(text).toContain(hiReplyText(templates));
    expect(text).not.toContain(OTP_HI_HINT);
  });

  it('OTP switch ON with no custom text sends the default menu', () => {
    expect(otpMessage('654321', { otpWithMenu: true })).toContain(SERVER_DEFAULT);
  });
});

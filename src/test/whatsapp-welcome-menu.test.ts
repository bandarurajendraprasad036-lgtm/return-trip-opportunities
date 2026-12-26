import { describe, expect, it } from 'vitest';
import { DEFAULT_HI_REPLY as SERVER_DEFAULT } from '../../api/_whatsapp-config';
import { OTP_HI_HINT, otpMessage } from '../../api/send-whatsapp';
import { DEFAULT_HI_REPLY as ADMIN_DEFAULT } from '@/lib/whatsapp-settings';

describe('WhatsApp Welcome Menu', () => {
  it('admin manager shows exactly the default menu the server sends', () => {
    expect(ADMIN_DEFAULT).toBe(SERVER_DEFAULT);
  });

  it('OTP carries only the code and the one welcome line', () => {
    const text = otpMessage('123456', { hiReply: 'Custom menu', otpWithMenu: true });
    expect(text).toBe('గాయత్రి వన్ లాగిన్ కోడ్: 123456\n\nగాయత్రి వన్ (Gayatri One) కి స్వాగతం! పూర్తి వివరాల కోసం Hi అని రిప్లై ఇవ్వండి');
    expect(text.endsWith(OTP_HI_HINT)).toBe(true);
    expect(text).not.toContain('Custom menu');
    expect(otpMessage('654321', { otpWithMenu: true })).not.toContain(SERVER_DEFAULT);
  });
});

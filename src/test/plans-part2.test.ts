import { describe, expect, it } from 'vitest';
import { contactsFromVcf } from '@/lib/invites';
import { noticeSoundOn } from '@/lib/push-rules';

describe('contacts file (.vcf) import', () => {
  it('reads each contact name with its first valid mobile, skipping landlines', () => {
    const vcf = [
      'BEGIN:VCARD', 'VERSION:3.0', 'FN:Ravi Kumar', 'TEL;TYPE=CELL:+91 98765 43210', 'TEL;TYPE=HOME:040 2345 6789', 'END:VCARD',
      'BEGIN:VCARD', 'VERSION:2.1', 'FN;CHARSET=UTF-8:సురేష్', 'item1.TEL:09123456789', 'END:VCARD',
      'BEGIN:VCARD', 'FN:Office', 'TEL:040 2345 6789', 'END:VCARD',
    ].join('\r\n');
    expect(contactsFromVcf(vcf)).toEqual([
      { phone: '9876543210', name: 'Ravi Kumar' },
      { phone: '9123456789', name: 'సురేష్' },
    ]);
  });
});

describe('vehicle bell sound by plan', () => {
  it('₹749 always rings; ₹349 and others stay silent unless they chose sound', () => {
    expect(noticeSoundOn('force', false)).toBe(true);
    expect(noticeSoundOn('silent', true)).toBe(false);
    expect(noticeSoundOn('choice', true)).toBe(true);
    expect(noticeSoundOn('choice', false)).toBe(false);
  });
});

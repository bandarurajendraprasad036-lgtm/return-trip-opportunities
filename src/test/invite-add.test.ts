import { describe, expect, it } from 'vitest';
import { inviteErrorMessage, mobilesFromText } from '@/lib/invites';

describe('invite: adding a typed number', () => {
  it('shows the real reason, not the generic "try again", for plain error codes', () => {
    expect(inviteErrorMessage('VALID_MOBILE_REQUIRED')).toBe('సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి');
    expect(inviteErrorMessage('PROFESSION_REQUIRED')).toBe('వృత్తి ఎంచుకోండి లేదా రాయండి');
    expect(inviteErrorMessage(new Error('ALREADY_MEMBER'))).toBe('ఈ నంబర్ ఇప్పటికే గాయత్రి వన్‌లో ఉంది');
  });

  it('accepts the usual ways a mobile is typed', () => {
    for (const typed of ['9876543210', '98765 43210', '+91 98765 43210', '09876543210']) expect(mobilesFromText(typed)).toEqual(['9876543210']);
    expect(mobilesFromText('987654321')).toEqual([]);
  });
});

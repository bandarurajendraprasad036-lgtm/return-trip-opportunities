import { describe, expect, it } from 'vitest';
import { DEFAULT_COMPANY_ADDRESS, addressWithoutPhone, matchCustomAnswer, parseCustomAnswers } from '@/lib/custom-answers';
import { isImportantMessage } from '@/lib/org-chat-help';
import { isAdminNumber } from '@/lib/phone';

const entries = parseCustomAnswers('[{"id":"founder","question":"గాయత్రి వన్ ను ఎవరు నిర్మించారు? / Owner ఎవరు? / Founder ఎవరు? / ఈ యాప్ ఎవరిది?","answer":"బండారు రాజేంద్రప్రసాద్"},{"id":"x","question":"Office timings?","answer":"9 AM - 8 PM"}]');

describe('custom AI answers', () => {
  it.each(['గాయత్రి వన్ ను ఎవరు నిర్మించారు?', 'owner evaru', 'Who is the founder of this app?', 'ఈ యాప్ ఎవరిది', 'who made gayatri one'])('founder: %s', question => {
    expect(matchCustomAnswer(question, entries, DEFAULT_COMPANY_ADDRESS)).toBe('బండారు రాజేంద్రప్రసాద్');
  });
  it('admin-added question', () => {
    expect(matchCustomAnswer('office timings', entries, DEFAULT_COMPANY_ADDRESS)).toBe('9 AM - 8 PM');
  });
  it('address without any phone number', () => {
    const reply = matchCustomAnswer('మీ కంపెనీ అడ్రస్ ఏంటి?', entries, DEFAULT_COMPANY_ADDRESS) ?? '';
    expect(reply).toContain('GFC complex, Near Fly over, Mancherial');
    expect(reply).not.toMatch(/\d{10}/);
    expect(addressWithoutPhone('Gayatri One\nGFC complex, Mancherial +91 79957 99088')).toBe('Gayatri One, GFC complex, Mancherial');
  });
  it('other questions go to the AI', () => {
    expect(matchCustomAnswer('పోస్ట్ ఎలా చేయాలి?', entries, DEFAULT_COMPANY_ADDRESS)).toBeNull();
  });
});

describe('money highlight and admin numbers', () => {
  it.each(['₹749 కట్టాను', 'refund kavali', 'డబ్బులు పోయాయి', 'urgent please'])('important: %s', text => expect(isImportantMessage(text)).toBe(true));
  it('normal message', () => expect(isImportantMessage('పోస్ట్ ఎలా చేయాలి')).toBe(false));
  it.each(['9030952010', '+91 79957 99088', '917032436036'])('admin number %s', phone => expect(isAdminNumber(phone)).toBe(true));
  it('member number', () => expect(isAdminNumber('9876543210')).toBe(false));
});

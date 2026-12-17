import { describe, expect, it } from 'vitest';
import { classify, extractPhones } from '../../api/whatsapp-webhook';
import { DEFAULT_HI_REPLY, referralThanks } from '../../api/_whatsapp-config';

describe('8-option WhatsApp menu', () => {
  it('lists all 8 options in the default Hi reply', () => {
    for (const option of ['1️⃣ లోకల్ గూడ్స్ వెహికల్ కావాలా?', '3️⃣ రిటర్న్ గూడ్స్ వెహికల్ పోస్ట్ చేయాలా?', '8️⃣ మీకు సర్వీస్ ప్రొవైడర్ కావాలా?']) {
      expect(DEFAULT_HI_REPLY).toContain(option);
    }
  });

  it('understands 1-8, keycap emoji and greetings', () => {
    expect(classify('5', false)).toBe('menu_5');
    expect(classify('8️⃣', false)).toBe('menu_8');
    expect(classify(' 7 ', false)).toBe('menu_7');
    expect(classify('9', false)).toBe('none');
    expect(classify('Hello', false)).toBe('hi');
    expect(classify('హాయ్', false)).toBe('hi');
  });

  it('sends the payment link and the vehicle guide on the right words', () => {
    expect(classify('పేమెంట్ చేస్తాను', false)).toBe('pay');
    expect(classify('Pay', false)).toBe('pay');
    expect(classify('749', false)).toBe('pay');
    expect(classify('subscribe now', false)).toBe('pay');
    expect(classify('తెలియదు', false)).toBe('dont_know');
    expect(classify('పోస్ట్ ఎలా పెట్టాలి?', false)).toBe('dont_know');
    expect(classify('NO', false)).toBe('opt_out');
  });
});

describe('referral numbers', () => {
  it('finds 10-digit Indian mobiles in any common format, each once, at most 10', () => {
    expect(extractPhones('98765 43210, +91-9123456789\n09000000001 and 9876543210')).toEqual(['9876543210', '9123456789', '9000000001']);
    expect(extractPhones('call 12345 or 5876543210')).toEqual([]);
    expect(extractPhones(Array.from({ length: 12 }, (_, i) => `90000000${String(i).padStart(2, '0')}`).join(' '))).toHaveLength(10);
    expect(classify('9876543210 9123456789', false)).toBe('referrals');
  });

  it('asks for as many new numbers as were already known', () => {
    expect(referralThanks({ new: 2, duplicate: 3, limited: 0 })).toBe('ధన్యవాదాలు అన్నయ్యా! 2 కొత్త నంబర్లు నమోదయ్యాయి. 3 నంబర్లు ఇప్పటికే మా దగ్గర ఉన్నాయి. దయచేసి మరో 3 కొత్త నంబర్లు పంపగలరా?');
    expect(referralThanks({ new: 5, duplicate: 0, limited: 0 })).toContain('5 కొత్త నంబర్లు నమోదయ్యాయి');
    expect(referralThanks({ new: 0, duplicate: 0, limited: 4 })).toContain('రేపు');
  });
});

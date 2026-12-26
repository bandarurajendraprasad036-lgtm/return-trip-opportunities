import { describe, expect, it } from 'vitest';
import { boxProblems, cleanMobile, needMoreMessage } from '@/lib/viral-referral';

describe('10 + 3 referral boxes', () => {
  it('reads typed and picked numbers', () => {
    expect(cleanMobile('+91 98480 12345')).toBe('9848012345');
    expect(cleanMobile('09848012345')).toBe('9848012345');
    expect(cleanMobile('919848012345')).toBe('9848012345');
    expect(cleanMobile('12345')).toBe('');
    expect(cleanMobile('5848012345')).toBe('');
  });

  it('needs every box filled and no number twice', () => {
    const ten = Array.from({ length: 10 }, (_, i) => `98480123${String(i).padStart(2, '0')}`);
    expect(boxProblems(ten).ready).toBe(true);
    expect(boxProblems([...ten.slice(0, 9), '']).empty).toBe(1);
    expect(boxProblems([...ten.slice(0, 9), ten[0]!]).duplicate).toBe(true);
  });

  it('uses the polite wording', () => {
    expect(needMoreMessage(4)).toContain('4 నంబర్లు మా దగ్గర ఇప్పటికే ఉన్నాయి');
    expect(needMoreMessage(4)).toContain('మరొక 3 కొత్త నంబర్లు జోడించండి');
  });
});

import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { dedupeByMobile, duplicateSummary, normalizeMobile } from '@/lib/phone-dedupe';

describe('phone numbers are never kept twice', () => {
  it('normalises +91, 91, a leading 0, spaces and dashes to 10 digits', () => {
    for (const value of ['7032436036', '+91 70324 36036', '917032436036', '07032436036', '70324-36036'])
      expect(normalizeMobile(value)).toBe('7032436036');
    expect(normalizeMobile('12345')).toBeNull();
    expect(normalizeMobile('5032436036')).toBeNull();
  });

  it('drops repeats inside one batch and stores the 10-digit form', () => {
    const rows = [{ mobile: '+91 70324 36036' }, { mobile: '7032436036' }, { mobile: '09876543210' }, { mobile: '9876543210' }];
    const { unique, duplicates } = dedupeByMobile(rows, row => row.mobile, (row, mobile) => ({ ...row, mobile }));
    expect(unique.map(row => row.mobile)).toEqual(['7032436036', '9876543210']);
    expect(duplicates).toBe(2);
  });

  it('summarises new and duplicate numbers', () => {
    expect(duplicateSummary(5, 2)).toBe('5 కొత్త నంబర్లు సేవ్ అయ్యాయి, 2 డబుల్ నంబర్లు తొలగించబడ్డాయి');
    expect(duplicateSummary(3, 0)).toBe('3 కొత్త నంబర్లు సేవ్ అయ్యాయి');
  });
});

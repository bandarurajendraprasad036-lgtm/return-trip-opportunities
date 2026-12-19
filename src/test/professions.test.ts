import { describe, expect, it } from 'vitest';
import { FALLBACK_PROFESSIONS, shownProfession, type Profession } from '@/lib/professions';

const list: Profession[] = [
  { id: 'a', te: 'టైలర్', en: 'Tailor', sort_order: 0, label: 'టైలర్ · Tailor' },
  { id: 'b', te: 'రైతు', en: 'Farmer', sort_order: 10, label: 'రైతు · Farmer' },
];

describe('profession list', () => {
  it('keeps the built-in list as the starting list', () => {
    expect(FALLBACK_PROFESSIONS[3]).toMatchObject({ te: 'ప్లంబర్', en: 'Plumber', label: 'ప్లంబర్ · Plumber' });
  });

  it('uses what the dropdown shows when the chosen profession was edited or deleted', () => {
    expect(shownProfession('ప్లంబర్ · Plumber', list)).toBe('టైలర్ · Tailor');
    expect(shownProfession('రైతు · Farmer', list)).toBe('రైతు · Farmer');
    expect(shownProfession('other', list)).toBe('other');
    expect(shownProfession('ప్లంబర్ · Plumber', [])).toBe('other');
  });
});

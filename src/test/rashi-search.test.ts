import { describe, expect, it } from 'vitest';
import { findRashi, rashiLabel } from '@/lib/rashi-search';

describe('2027 rashi search bar', () => {
  it('finds the rashi in Telugu, English and common spellings', () => {
    expect(findRashi('ధనస్సు రాశి')).toBe(8);
    expect(findRashi('ధనుస్సు')).toBe(8);
    expect(findRashi('ధనస్సురాశి')).toBe(8);
    expect(findRashi('Dhanu rasi')).toBe(8);
    expect(findRashi('sagittarius 2027')).toBe(8);
    expect(findRashi('మేషం')).toBe(0);
    expect(findRashi('మీన రాశి వారికి ఎలా ఉంటుంది')).toBe(11);
    expect(findRashi('KUMBHAM')).toBe(10);
  });

  it('returns nothing when no rashi is named', () => {
    expect(findRashi('')).toBeNull();
    expect(findRashi('ఈ సంవత్సరం ఎలా ఉంటుంది')).toBeNull();
    expect(findRashi('lorry')).toBeNull();
  });

  it('labels the rashi for the message', () => {
    expect(rashiLabel(8)).toBe('ధనస్సు రాశి');
  });
});

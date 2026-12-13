import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COMPACT_WORDS, EXACT_WORDS, hasProfanity, PREFIX_WORDS, squeeze, TELUGU_WORDS } from '@/lib/profanity';

describe('profanity filter', () => {
  it.each([
    'fuck off', 'f.u.c.k', 'f u c k', 'fuuuuck', 'FUCKING driver', 'motherfucker', 'b1tch', 'bitches', 'sh1t',
    'lanja', 'lanj@kodaka', 'l a n j a k o d a k a', 'lanjalu', 'dengeyi', 'pooku', 'modda', 'madarchod', 'bhosdike',
    'నువ్వు లంజ', 'దెంగ', 'పూకు', 'మొ\u200cడ్డ',
  ])('blocks %s', text => {
    expect(hasProfanity(text)).toBe(true);
  });

  it.each([
    'Mancherial dengue hospital', 'Asif Ali, Assam', 'Hyderabad to Warangal lorry', 'Plumber 4+1 driver',
    'push it to Karimnagar', 'class assignment', 'Bolero Pickup', 'Electrician · ఎలక్ట్రీషియన్', 'మంచిర్యాల నుండి వరంగల్',
    'Shitake mushrooms supplier', '', '   ',
  ])('allows %s', text => {
    expect(hasProfanity(text)).toBe(false);
  });

  it('checks several fields together', () => {
    expect(hasProfanity('Ravi', null, undefined, 'Hyderabad')).toBe(false);
    expect(hasProfanity('Ravi', 'pooku')).toBe(true);
  });

  it('stores Latin words in their squeezed form, as the text is squeezed before matching', () => {
    for (const word of [...EXACT_WORDS, ...PREFIX_WORDS, ...COMPACT_WORDS]) expect(squeeze(word)).toBe(word);
  });

  it('uses exactly the same lists as the database filter', () => {
    const sql = readFileSync('drizzle/migrations/0181_profanity_filter.sql', 'utf8');
    const list = (pattern: RegExp) => sql.match(pattern)?.[1]?.split('|');
    expect(list(/raw ~ '\(([^)]*)\)'/)).toEqual([...TELUGU_WORDS]);
    expect(list(/spaced ~ ' \(([^)]*)\) ' THEN/)).toEqual([...EXACT_WORDS]);
    expect(list(/spaced ~ ' \(([^)]*)\)' THEN/)).toEqual([...PREFIX_WORDS]);
    expect(list(/compact ~ '\(([^)]*)\)'/)).toEqual([...COMPACT_WORDS]);
  });
});

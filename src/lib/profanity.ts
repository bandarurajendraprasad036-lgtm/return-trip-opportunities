import { toast } from 'sonner';

/**
 * Strict abusive / vulgar word filter for English, Telugu script and Tenglish (romanized Telugu, plus common Hindi
 * abuse). The database runs the same lists through `public.text_has_profanity` (migration 0181), so a blocked word
 * is never saved even if the app is bypassed. Keep both in sync; `src/test/profanity.test.ts` checks that they match.
 *
 * Latin words are written in their "squeezed" form (repeated letters collapsed: asshole -> ashole), because the
 * text is squeezed before matching so that "fuuuck" or "lanjjaa" are caught.
 */
/** Blocked only as a whole word, because they are short or appear inside innocent words. */
export const EXACT_WORDS = [
  'bastard', 'bastards', 'bitch', 'bitches', 'cock', 'cunt', 'dick', 'denga', 'dengu', 'gandu', 'harami',
  'koja', 'moda', 'nude', 'nudes', 'poku', 'porn', 'puku', 'pusy', 'randi', 'shit', 'slut', 'suli', 'whore',
] as const;
/** Blocked when a word starts with them (catches suffixes such as lanjalu, fucking, dengeyi). */
export const PREFIX_WORDS = [
  'ashol', 'bhenchod', 'behenchod', 'bhosd', 'bulshit', 'chutiy', 'dengar', 'dengey', 'dengut', 'eripok', 'eripuk',
  'fuck', 'lanja', 'lanjo', 'madarchod', 'motherfuck',
] as const;
/** Blocked anywhere once spaces, dots and symbols are removed (catches f.u.c.k or l a n j a k o d a k a). */
export const COMPACT_WORDS = [
  'behenchod', 'bhenchod', 'bhosdik', 'chutiya', 'eripok', 'eripuk', 'fuck', 'lanjakod', 'lanjamund', 'madarchod',
  'motherfuck',
] as const;
/** Telugu-script abuse, matched anywhere in the text. */
export const TELUGU_WORDS = ['లంజ', 'దెంగ', 'పూకు', 'పుకు', 'మొడ్డ', 'సుల్లి', 'కొజ్జ', 'ఎర్రిపూక', 'ఎర్రిపుక'] as const;

export const PROFANITY_MESSAGE = 'అసభ్యకరమైన లేదా బూతు పదాలు అనుమతించబడవు. దయచేసి సరైన వివరాలు ఇవ్వండి.';

const LEET_FROM = '0134578@$!|';
const LEET_TO = 'oieastbasii';
const INVISIBLE = /[\u200b-\u200d\ufeff]/g;

export const squeeze = (value: string) => value.replace(/(.)\1+/gu, '$1');
const leet = (value: string) => value.replace(/[0134578@$!|]/g, char => LEET_TO[LEET_FROM.indexOf(char)] ?? char);

/** True when any of the texts contains a blocked word. */
export function hasProfanity(...texts: (string | null | undefined)[]) {
  const raw = texts.filter(Boolean).join(' ').toLowerCase().replace(INVISIBLE, '');
  if (!raw.trim()) return false;
  if (TELUGU_WORDS.some(word => raw.includes(word))) return true;
  const latin = squeeze(leet(raw));
  const words = latin.split(/[^a-z]+/).filter(Boolean);
  if (words.some(word => (EXACT_WORDS as readonly string[]).includes(word))) return true;
  if (words.some(word => PREFIX_WORDS.some(prefix => word.startsWith(prefix)))) return true;
  const compact = latin.replace(/[^a-z]+/g, '');
  return COMPACT_WORDS.some(word => compact.includes(word));
}

/** Shows the Telugu warning and returns true when the texts must not be submitted. */
export function blockProfanity(...texts: (string | null | undefined)[]) {
  if (!hasProfanity(...texts)) return false;
  toast.error(PROFANITY_MESSAGE);
  return true;
}

/** The database rejects offensive text with BAD_CONTENT; use this to show the same warning. */
export function isProfanityError(error: unknown) {
  const message = error instanceof Error ? error.message : error && typeof error === 'object' && 'message' in error ? String((error as { message: unknown }).message) : '';
  return message.includes('BAD_CONTENT');
}

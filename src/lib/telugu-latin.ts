const CONSONANTS: Record<string, string> = {
  'క': 'k', 'ఖ': 'kh', 'గ': 'g', 'ఘ': 'gh', 'ఙ': 'n', 'చ': 'ch', 'ఛ': 'chh', 'జ': 'j', 'ఝ': 'jh', 'ఞ': 'n',
  'ట': 't', 'ఠ': 'th', 'డ': 'd', 'ఢ': 'dh', 'ణ': 'n', 'త': 't', 'థ': 'th', 'ద': 'd', 'ధ': 'dh', 'న': 'n',
  'ప': 'p', 'ఫ': 'ph', 'బ': 'b', 'భ': 'bh', 'మ': 'm', 'య': 'y', 'ర': 'r', 'ఱ': 'r', 'ల': 'l', 'ళ': 'l',
  'వ': 'v', 'శ': 'sh', 'ష': 'sh', 'స': 's', 'హ': 'h',
};
const VOWELS: Record<string, string> = {
  'అ': 'a', 'ఆ': 'a', 'ఇ': 'i', 'ఈ': 'i', 'ఉ': 'u', 'ఊ': 'u', 'ఋ': 'ru', 'ఎ': 'e', 'ఏ': 'e', 'ఐ': 'ai', 'ఒ': 'o', 'ఓ': 'o', 'ఔ': 'au',
};
const SIGNS: Record<string, string> = {
  'ా': 'a', 'ి': 'i', 'ీ': 'i', 'ు': 'u', 'ూ': 'u', 'ృ': 'ru', 'ె': 'e', 'ే': 'e', 'ై': 'ai', 'ొ': 'o', 'ో': 'o', 'ౌ': 'au',
};
const VIRAMA = '్';

/** Rough Telugu → Latin spelling (సిద్దిపేట → siddipeta) so map searches find towns stored under English names. */
export function teluguToLatin(text: string) {
  const chars = Array.from(text.normalize('NFC'));
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!;
    const next = chars[i + 1];
    // Local spellings: జ్ఞ → gn (Pragnapur), వ after a joined letter → w (Gajwel).
    if (c === 'జ' && next === VIRAMA && chars[i + 2] === 'ఞ') { out += 'gn'; i += 2; const after = chars[i + 1]; if (after && SIGNS[after] !== undefined) { out += SIGNS[after]; i++; } else if (after !== VIRAMA) out += after === undefined || /[\s,]/.test(after) ? '' : 'a'; continue; }
    if (c === 'ం') { const following = CONSONANTS[next ?? ''] ?? ''; out += /^[pbm]/.test(following) || !following ? 'm' : 'n'; continue; }
    if (CONSONANTS[c] !== undefined) {
      out += c === 'వ' && chars[i - 1] === VIRAMA ? 'w' : CONSONANTS[c];
      if (next === VIRAMA) { i++; continue; }
      if (next && SIGNS[next] !== undefined) { out += SIGNS[next]; i++; continue; }
      // Inherent "a" is dropped at a word end, as in local English spellings (పేట → pet).
      out += next === undefined || /[\s,]/.test(next) ? '' : 'a';
    } else if (VOWELS[c] !== undefined) out += VOWELS[c];
    else if (c === 'ం') out += 'm';
    else if (c === 'ః') out += 'h';
    else if (SIGNS[c] === undefined && c !== VIRAMA) out += c;
  }
  return out;
}

export const hasTelugu = (text: string) => /[\u0C00-\u0C7F]/.test(text);

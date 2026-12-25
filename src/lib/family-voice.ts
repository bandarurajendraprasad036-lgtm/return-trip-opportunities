/**
 * Free, in-browser voice for the family assistant: webkitSpeechRecognition to listen (te-IN) and
 * speechSynthesis to talk. No paid speech or video API is used.
 */

export type AvatarGender = 'female' | 'male';
export type MemberGender = 'male' | 'female' | 'other' | null | undefined;

/** Men see and hear the female avatar; women and transgender members see and hear the male avatar. */
export function avatarFor(gender: MemberGender): AvatarGender {
  return gender === 'female' || gender === 'other' ? 'male' : 'female';
}

export const AVATAR_PHOTO: Record<AvatarGender, string> = {
  female: '/images/avatar-female-face.jpg',
  male: '/images/avatar-male-face.jpg',
};

export const AVATAR_NAME: Record<AvatarGender, string> = { female: 'గాయత్రి అక్క', male: 'గాయత్రి అన్నయ్య' };

/**
 * How the avatar addresses the member. Women: "[పేరు] అమ్మా" with loving singular (బాగున్నావా?).
 * Men, transgender members and unknown visitors: "[పేరు] గారు" with the respectful plural (బాగున్నారా?) —
 * a man is never called అమ్మా / చెల్లి.
 */
export type FamilyAddress = { call: string; respectful: boolean };

export function familyAddress(gender: MemberGender | string, name?: string | null): FamilyAddress {
  const first = name?.trim().split(/\s+/)[0]?.slice(0, 40) ?? '';
  if (gender === 'female') return { call: first ? `${first} అమ్మా` : 'అమ్మా', respectful: false };
  return { call: first ? `${first} గారు` : 'అండీ', respectful: true };
}

/** Picks the singular (loving) or plural (respectful) wording for this member. */
export const byAddress = (address: FamilyAddress, loving: string, respectful: string) => (address.respectful ? respectful : loving);

export function familyGreeting(gender: MemberGender, name?: string | null) {
  const address = familyAddress(gender, name);
  if (!address.respectful) return `${address.call}, బాగున్నావా? తిన్నావా? ఏం చేస్తున్నావు? చెప్పు, నీకు ఏం కావాలి, నేను ఉన్నాను.`;
  const who = address.call === 'అండీ' ? 'నమస్కారం అండీ' : address.call;
  return `${who}, బాగున్నారా? తిన్నారా? ఏం చేస్తున్నారు? చెప్పండి, మీకు ఏం కావాలి, నేను ఉన్నాను.`;
}

type RecognitionResult = { isFinal?: boolean; 0: { transcript: string } };
export type Recognition = {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void; abort: () => void;
};
type RecognitionClass = new () => Recognition;

export function speechRecognitionClass(): RecognitionClass | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const FEMALE_HINT = /female|woman|lekha|shruti|veena|swara|priya|heera|kalpana|aditi|raveena|zira|samantha|neerja|pallavi|sapna|sobhana|aarohi|tanishaa|subhasini|vaani|dhwani|\bgul\b|-f\b|#f/i;
const MALE_HINT = /\bmale\b|\bman\b|hemant|ravi|rishi|prabhat|madhur|kiran|mohan|valluvar|gagan|midhun|manohar|bashkar|sukant|ojas|niranjan|salman|-m\b|#m/i;

const NATURAL_HINT = /natural|neural|online|enhanced|premium|wavenet|studio/i;
const ROBOTIC_HINT = /espeak|compact|robot|novelty|\bdefault\b/i;

/**
 * How human a free voice sounds: the reply's language first (Indian accent for English), then Google's and
 * Microsoft's Natural / Neural / Online voices (the smooth human-like ones on Android Chrome and Edge), then the
 * avatar's gender. eSpeak / compact voices sink.
 * Below 0 = not usable: another language's voice mispronounces the letters, so without a matching voice the
 * utterance only asks for the locale (e.g. "te-IN") and the phone's own engine speaks.
 */
export function voiceScore(voice: SpeechSynthesisVoice, gender: AvatarGender, lang = 'te') {
  const voiceLang = voice.lang.toLowerCase().replace('_', '-');
  if (voiceLang.split('-')[0] !== lang) return -1;
  let score = 100;
  if (voiceLang.endsWith('-in')) score += 10;
  if (/google/i.test(voice.name)) score += 30;
  if (NATURAL_HINT.test(voice.name)) score += 40;
  if (voice.localService === false) score += 5;
  if (ROBOTIC_HINT.test(voice.name)) score -= 50;
  if ((gender === 'female' ? FEMALE_HINT : MALE_HINT).test(voice.name)) score += 15;
  if ((gender === 'female' ? MALE_HINT : FEMALE_HINT).test(voice.name)) score -= 20;
  return score;
}

/** The most natural free voice on this phone for the avatar. */
export function pickVoice(voices: SpeechSynthesisVoice[], gender: AvatarGender, lang = 'te'): SpeechSynthesisVoice | null {
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -1;
  for (const voice of voices) {
    const score = voiceScore(voice, gender, lang);
    if (score > bestScore) { best = voice; bestScore = score; }
  }
  return bestScore >= 0 ? best : null;
}

/** Most phones only have a female Telugu voice: the male avatar lowers it to 0.75 so it clearly sounds male. */
export const MALE_FALLBACK_PITCH = 0.75;

/**
 * Calm, human pace (0.92). Pitch stays natural when the voice already matches the avatar; a female avatar on a
 * male voice is nudged up gently, a male avatar on any non-male voice goes down to a clear male 0.75.
 */
export function voiceTone(gender: AvatarGender, voice?: SpeechSynthesisVoice | null) {
  const name = voice?.name ?? '';
  const matches = (gender === 'female' ? FEMALE_HINT : MALE_HINT).test(name);
  const opposite = (gender === 'female' ? MALE_HINT : FEMALE_HINT).test(name);
  if (matches) return { rate: 0.92, pitch: 1 };
  if (gender === 'female') return { rate: 0.92, pitch: opposite ? 1.08 : 1.02 };
  return { rate: 0.92, pitch: MALE_FALLBACK_PITCH };
}

/** Cleans text for speaking: no markdown or symbols, and soft commas where a person would pause. */
export function naturalSpeech(text: string) {
  return text
    .replace(/[*#_`>~|]/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s*[—–]\s*|\s+-\s+|…|\.\.\./g, ', ')
    .replace(/\s*\n+\s*/g, '. ')
    .replace(/\s*,\s*(,\s*)+/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * One utterance per sentence: the browser leaves a short natural pause between them, like a person taking a
 * breath, and mobile browsers never cut long speech off. Very long sentences are split at commas.
 */
export function speechChunks(text: string, max = 180): string[] {
  const parts = naturalSpeech(text).split(/(?<=[.!?।])\s+/u).filter(Boolean);
  const chunks: string[] = [];
  for (const part of parts) {
    if (part.length <= max) { chunks.push(part); continue; }
    let current = '';
    for (const piece of part.split(/(?<=,)\s+/u)) {
      if ((current + ' ' + piece).trim().length > max && current) { chunks.push(current.trim()); current = piece; }
      else current = `${current} ${piece}`;
    }
    if (current.trim()) chunks.push(current.trim());
  }
  return chunks.flatMap(chunk => chunk.length <= max ? [chunk] : chunk.match(new RegExp(`.{1,${max}}(\\s|$)`, 'gu')) ?? [chunk]);
}

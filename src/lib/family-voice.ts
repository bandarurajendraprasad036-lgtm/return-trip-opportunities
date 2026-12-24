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

/** How the avatar lovingly addresses the member. */
export function familyAddress(gender: MemberGender) {
  if (gender === 'male') return 'అన్నయ్య';
  if (gender === 'female') return 'అమ్మా';
  return 'అమ్మా';
}

export function familyGreeting(gender: MemberGender, name?: string | null) {
  const call = familyAddress(gender);
  const first = name?.trim().split(/\s+/)[0];
  const who = first ? `${first} ${call}` : call;
  return `${who}, బాగున్నావా? ఎన్నాళ్ళకెన్నాళ్ళకు! తిన్నావా ${call}? చెప్పు, నీకు ఏం కావాలి? నేను ఉన్నాను.`;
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

const FEMALE_HINT = /female|woman|lekha|shruti|veena|swara|priya|heera|kalpana|aditi|raveena|zira|samantha|-f\b|#f/i;
const MALE_HINT = /\bmale\b|man\b|hemant|ravi|rishi|prabhat|madhur|kiran|-m\b|#m/i;

/** Best free voice on this phone: Telugu first, matching the avatar's gender when the name tells. */
export function pickVoice(voices: SpeechSynthesisVoice[], gender: AvatarGender): SpeechSynthesisVoice | null {
  const telugu = voices.filter(v => v.lang.toLowerCase().startsWith('te'));
  const pool = telugu.length ? telugu : voices.filter(v => /-(IN)$/i.test(v.lang));
  if (!pool.length) return null;
  const wanted = gender === 'female' ? FEMALE_HINT : MALE_HINT;
  const other = gender === 'female' ? MALE_HINT : FEMALE_HINT;
  return pool.find(v => wanted.test(v.name)) ?? pool.find(v => !other.test(v.name)) ?? pool[0] ?? null;
}

/** Smooth, slow and warm; pitch shapes the voice toward the avatar's gender when only one Telugu voice exists. */
export function voiceTone(gender: AvatarGender) {
  return gender === 'female' ? { rate: 0.9, pitch: 1.15 } : { rate: 0.88, pitch: 0.78 };
}

/** Long answers are split at sentence ends, so mobile browsers do not cut speech off mid-way. */
export function speechChunks(text: string, max = 180): string[] {
  const clean = text.replace(/[*#_`>]/g, '').replace(/\s+/g, ' ').trim();
  const parts = clean.split(/(?<=[.!?।])\s+/u);
  const chunks: string[] = [];
  let current = '';
  for (const part of parts) {
    if ((current + ' ' + part).trim().length > max && current) { chunks.push(current.trim()); current = part; }
    else current = `${current} ${part}`;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.flatMap(chunk => chunk.length <= max ? [chunk] : chunk.match(new RegExp(`.{1,${max}}(\\s|$)`, 'gu')) ?? [chunk]);
}

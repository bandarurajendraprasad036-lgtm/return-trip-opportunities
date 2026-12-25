import { safeLocal } from '@/lib/safe-storage';

/** Name, town and mobile said to the avatar by a new member, kept until the bell completes the registration. */
export type VoiceSignup = { name: string; town: string; mobile: string };
export type SignupStep = 'name' | 'town' | 'mobile';
type Profile = { full_name?: string | null; location?: string | null; phone?: string | null } | null | undefined;

const KEY = 'gayatri-voice-signup';

/** What is still missing; empty = already registered, the avatar greets them by name instead. */
export function missingSteps(signedIn: boolean, profile: Profile): SignupStep[] {
  if (!signedIn) return ['name', 'town', 'mobile'];
  return [
    ...(profile?.full_name?.trim() ? [] : ['name' as const]),
    ...(profile?.location?.trim() ? [] : ['town' as const]),
    ...(String(profile?.phone ?? '').replace(/\D/g, '').length >= 10 ? [] : ['mobile' as const]),
  ];
}

export const SIGNUP_ASK: Record<SignupStep, (name: string) => string> = {
  name: () => 'నమస్కారం అండీ, చెప్పండి మీ పేరు ఏం పేరండి?',
  town: name => `సరే ${name ? `${name} గారు` : 'అండీ'}, మీ ఊరు లేదా ఏరియా పేరు చెప్పండి?`,
  mobile: () => 'చాలా మంచిది, ఇప్పుడు మీ మొబైల్ నంబర్ చెప్పండి మరియు పైన ఉన్న గంట (Bell) కొట్టండి.',
};

const FILLER = /(నా పేరు|మా ఊరు|మా ఏరియా|నేను|పేరు|ఊరు|ఏరియా|నుండి|అండి|అండీ|గారు|my name is|i am|i'm|name|from|town|area|is)/giu;

/** "నా పేరు రమేష్ అండి" → "రమేష్"; "మా ఊరు మంచిర్యాల" → "మంచిర్యాల". */
export function cleanSpoken(text: string, max: number) {
  const words = text.replace(FILLER, ' ').replace(/[^\p{L}\p{M}\p{N} .'-]/gu, ' ').replace(/\s+/g, ' ').trim();
  return words.slice(0, max);
}

const DIGIT_WORDS: Record<string, string> = {
  సున్నా: '0', జీరో: '0', ఒకటి: '1', ఒక: '1', రెండు: '2', మూడు: '3', నాలుగు: '4', ఐదు: '5', అయిదు: '5', ఆరు: '6', ఏడు: '7', ఎనిమిది: '8', తొమ్మిది: '9',
  zero: '0', oh: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9',
};

/** A 10-digit Indian mobile from speech ("98765 43210", "తొమ్మిది ఎనిమిది…", "+91…"), else null. */
const REQUEST_WORDS = /కావాలి|కావాల|కావలెను|నంబర్|నెంబర్|ఎక్కడ|ఎలా|ఏమిటి|ఎవరు|ఎప్పుడు|ఎంత|చెప్పు|చూపించు|వెతుకు|ఉందా|ఉన్నారా|దొరుకు|వాహనం|ఉద్యోగం|పని|\?|\b(want|need|number|where|how|what|who|when|find|show|please)\b/iu;

/**
 * True when the member asked something ("మంచిర్యాలలో ప్లంబర్ నంబర్ కావాలి") instead of answering the
 * registration question: a name or town is a few words with no request words; a mobile has 10 digits.
 */
export function isRequestNotAnswer(text: string, step: SignupStep) {
  const said = text.trim();
  if (!said) return false;
  if (step === 'mobile') return !parseMobile(said) && (REQUEST_WORDS.test(said) || said.split(/\s+/).length > 3);
  return REQUEST_WORDS.test(said) || said.split(/\s+/).length > (step === 'name' ? 3 : 4);
}

export function parseMobile(text: string) {
  const digits = text.toLowerCase().split(/[\s,.-]+/u).map(word => DIGIT_WORDS[word] ?? word.replace(/\D/g, '')).join('');
  const mobile = digits.replace(/^(91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(mobile) ? mobile : null;
}

export function readVoiceSignup(): VoiceSignup | null {
  try {
    const value = JSON.parse(safeLocal.getItem(KEY) ?? 'null') as Partial<VoiceSignup> | null;
    if (!value || typeof value !== 'object') return null;
    const draft = { name: String(value.name ?? '').slice(0, 60), town: String(value.town ?? '').slice(0, 80), mobile: parseMobile(String(value.mobile ?? '')) ?? '' };
    return draft.name || draft.town || draft.mobile ? draft : null;
  } catch { return null; }
}

export function saveVoiceSignup(patch: Partial<VoiceSignup>) {
  const next = { ...(readVoiceSignup() ?? { name: '', town: '', mobile: '' }), ...patch };
  try { safeLocal.setItem(KEY, JSON.stringify(next)); } catch { /* Kept for this visit only. */ }
  return next;
}

/** Signed in: the spoken name / town fill only the empty fields of the member's own profile. */
export async function saveSpokenProfile(patch: { name?: string; town?: string }) {
  const { supabase } = await import('@/integrations/supabase/client');
  const userId = (await supabase.auth.getSession()).data.session?.user.id;
  if (!userId) return false;
  const { data: profile } = await supabase.from('profiles').select('full_name, location').eq('id', userId).maybeSingle();
  const changes = {
    ...(patch.name?.trim() && !profile?.full_name?.trim() ? { full_name: patch.name.trim().slice(0, 60) } : {}),
    ...(patch.town?.trim() && !profile?.location?.trim() ? { location: patch.town.trim().slice(0, 80) } : {}),
  };
  if (!Object.keys(changes).length) return true;
  const { error } = await supabase.from('profiles').update(changes).eq('id', userId);
  return !error;
}

export function clearVoiceSignup() {
  try { safeLocal.removeItem(KEY); } catch { /* Nothing saved. */ }
}

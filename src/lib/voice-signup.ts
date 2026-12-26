import { safeLocal } from '@/lib/safe-storage';

/** Name, mobile, work and town said to the avatar by a new member, kept until the account is saved. */
export type VoiceSignup = { name: string; mobile: string; category: string; town: string };
export type SignupStep = 'name' | 'mobile' | 'category' | 'town';
type Profile = { full_name?: string | null; location?: string | null; phone?: string | null; work_category?: string | null } | null | undefined;

const KEY = 'gayatri-voice-signup';

/** Home bell rung (sound + Allow): the avatar opens the mic and starts asking the details. */
export const BELL_SIGNUP_EVENT = 'gayatri-bell-signup';
/** The voice registration saved the account: the bell finishes the notification setup for it. */
export const VOICE_REGISTERED_EVENT = 'gayatri-voice-registered';
/** New accounts cannot be made right now: the bell opens its normal login box (Google / WhatsApp code). */
export const VOICE_LOGIN_EVENT = 'gayatri-voice-login';

/** Order the avatar asks in: name → mobile → work → town. */
const ORDER: SignupStep[] = ['name', 'mobile', 'category', 'town'];

/** What is still missing; empty = already registered, the avatar greets them by name instead. */
export function missingSteps(signedIn: boolean, profile: Profile): SignupStep[] {
  if (!signedIn) return [...ORDER];
  return ORDER.filter(step =>
    step === 'name' ? !profile?.full_name?.trim()
      : step === 'mobile' ? String(profile?.phone ?? '').replace(/\D/g, '').length < 10
        : step === 'category' ? !profile?.work_category?.trim()
          : !profile?.location?.trim());
}

/** First touch of the avatar box by someone not signed in: ring the bell first. */
export const BELL_FIRST = 'నమస్కారం అండి! ముందుగా పైన ఉన్న గంట (🔔) కొట్టి Allow నొక్కండి — ఆ తర్వాత మీ పేరు ఏమిటో చెప్పండి?';

export const SIGNUP_ASK: Record<SignupStep, (name: string) => string> = {
  name: () => 'చెప్పండి, మీ పేరు ఏమిటి?',
  mobile: name => `ధన్యవాదాలు ${name ? `${name} గారు` : 'అండి'}! ఇప్పుడు మీ మొబైల్ నంబర్ చెప్పండి?`,
  category: () => 'మీరు ఏం పని చేస్తారు? (డ్రైవర్/వెహికల్ ఓనర్, ప్లంబర్, ఎలక్ట్రీషియన్, షాప్ ఓనర్, లేదా ఉద్యోగం కావాలా?)',
  town: () => 'మీ ఊరు / ఏరియా ఏది?',
};

export const signupDoneLine = (name: string) => `మీ వివరాలు నమోదయ్యాయి ${name ? `${name} గారు` : 'అండి'}! ఇప్పుడు మీకు ఏం కావాలన్నా నన్ను అడగండి!`;

const FILLER = /(నా పేరు|మా ఊరు|మా ఏరియా|నేను|పేరు|ఊరు|ఏరియా|నుండి|అండి|అండీ|గారు|my name is|i am|i'm|name|from|town|area|is)/giu;

/** "నా పేరు రమేష్ అండి" → "రమేష్"; "మా ఊరు మంచిర్యాల" → "మంచిర్యాల". */
export function cleanSpoken(text: string, max: number) {
  const words = text.replace(FILLER, ' ').replace(/[^\p{L}\p{M}\p{N} .'/-]/gu, ' ').replace(/\s+/g, ' ').trim();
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
 * The work answer is always taken as the answer ("ఉద్యోగం కావాలి" is exactly what is being asked).
 */
export function isRequestNotAnswer(text: string, step: SignupStep) {
  const said = text.trim();
  if (!said || step === 'category') return false;
  if (step === 'mobile') return !parseMobile(said) && (REQUEST_WORDS.test(said) || said.split(/\s+/).length > 3);
  // "నా పేరు …" / "మా ఊరు …" is always the answer; the filler words do not count towards the length.
  if (/^(నా పేరు|మా ఊరు|మా ఏరియా|my name is)/iu.test(said)) return false;
  const words = cleanSpoken(said, 200).split(/\s+/).filter(Boolean).length;
  return REQUEST_WORDS.test(said) || words > (step === 'name' ? 3 : 4);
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
    const draft = {
      name: String(value.name ?? '').slice(0, 60),
      mobile: parseMobile(String(value.mobile ?? '')) ?? '',
      category: String(value.category ?? '').slice(0, 60),
      town: String(value.town ?? '').slice(0, 80),
    };
    return draft.name || draft.town || draft.mobile || draft.category ? draft : null;
  } catch { return null; }
}

export function saveVoiceSignup(patch: Partial<VoiceSignup>) {
  const next = { ...(readVoiceSignup() ?? { name: '', mobile: '', category: '', town: '' }), ...patch };
  try { safeLocal.setItem(KEY, JSON.stringify(next)); } catch { /* Kept for this visit only. */ }
  return next;
}

/** Signed in: the spoken name / town / work fill only the empty fields of the member's own profile. */
export async function saveSpokenProfile(patch: { name?: string; town?: string; category?: string }) {
  const { supabase } = await import('@/integrations/supabase/client');
  const userId = (await supabase.auth.getSession()).data.session?.user.id;
  if (!userId) return false;
  const { data: profile } = await supabase.from('profiles').select('full_name, location, work_category').eq('id', userId).maybeSingle();
  const changes = {
    ...(patch.name?.trim() && !profile?.full_name?.trim() ? { full_name: patch.name.trim().slice(0, 60) } : {}),
    ...(patch.town?.trim() && !profile?.location?.trim() ? { location: patch.town.trim().slice(0, 80) } : {}),
    ...(patch.category?.trim() && !profile?.work_category?.trim() ? { work_category: patch.category.trim().slice(0, 60) } : {}),
  };
  if (!Object.keys(changes).length) return true;
  const { error } = await supabase.from('profiles').update(changes).eq('id', userId);
  return !error;
}

export type VoiceRegistration = { ok: true } | { ok: false; reason: 'login_needed' | 'mobile_taken' | 'failed' };

/**
 * Saves the spoken details and signs the member in. Someone not signed in gets a brand-new account on this
 * phone (no password or code); a spoken mobile never opens an existing account, and a number already used by
 * another account is refused by record_my_bell. The number stays "not verified" until a WhatsApp code or approval.
 */
export async function registerByVoice(draft: VoiceSignup): Promise<VoiceRegistration> {
  const { supabase } = await import('@/integrations/supabase/client');
  let session = (await supabase.auth.getSession()).data.session;
  const created = !session;
  if (!session) {
    const { data, error } = await supabase.auth.signInAnonymously({
      options: { data: { full_name: draft.name.trim().slice(0, 60), location: draft.town.trim().slice(0, 80) } },
    });
    session = error ? null : data.session;
    if (!session) {
      // Anonymous sign-in switched off: the server makes the new account and hands back its session.
      const response = await fetch('/api/voice-account', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: draft.name, town: draft.town }),
      }).catch(() => null);
      const tokens = response?.ok ? await response.json().catch(() => null) as { access_token?: string; refresh_token?: string } | null : null;
      if (!tokens?.access_token || !tokens.refresh_token) return { ok: false, reason: 'login_needed' };
      const restored = await supabase.auth.setSession({ access_token: tokens.access_token, refresh_token: tokens.refresh_token });
      if (restored.error || !restored.data.session) return { ok: false, reason: 'login_needed' };
      session = restored.data.session;
    }
  }
  await saveSpokenProfile({ name: draft.name, town: draft.town, category: draft.category }).catch(() => false);
  if (draft.mobile) {
    const { error } = await supabase.rpc('record_my_bell', { _mobile: draft.mobile });
    if (error) {
      const taken = /MOBILE_ALREADY_REGISTERED/.test(error.message);
      // The number belongs to another account: leave this new one so they can log in to theirs (draft is kept).
      if (taken && created) await supabase.auth.signOut().catch(() => {});
      return { ok: false, reason: taken ? 'mobile_taken' : 'failed' };
    }
  }
  clearVoiceSignup();
  return { ok: true };
}

export function clearVoiceSignup() {
  try { safeLocal.removeItem(KEY); } catch { /* Nothing saved. */ }
}

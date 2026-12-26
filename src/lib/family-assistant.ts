/** Shared (client + server) rules for the family voice assistant. */
import type { FamilyAddress } from '@/lib/family-voice';
import type { FamilyLang } from '@/lib/family-languages';
import { hasTelugu, teluguToLatin } from '@/lib/telugu-latin';

export const FAMILY_INTENTS = ['service', 'return_vehicle', 'job', 'workers', 'referral', 'general'] as const;
export type FamilyIntent = (typeof FAMILY_INTENTS)[number];

/** `external` = the owner's own Google Business number (not a Gayatri One member); there is no profile to open. */
export type ServiceContact = { userId: string; name: string; service: string; town: string; phone: string | null; external?: boolean };

/** What the browser does next with the member's own session (the server never acts as the member). */
/** `role` = the old bell's choice: 'owner' for a driver going that way who wants a (return) load, else a customer. */
export type VehicleBellAction = { type: 'vehicle_bell'; from: string; to: string; date: string; vehicle: string; tonnage: string | null; role?: 'owner' | 'customer' };

/** "నేను మంచిర్యాల నుండి హైదరాబాద్ పోతున్నా, రిటర్న్ లోడ్ కావాలి": a driver offering the trip, not a customer. */
export function isDriverOffer(text: string) {
  return /లోడ్\s*(కావాలి|కావాల|ఉందా|ఉంటే|కోసం|ఇవ్వండి)|(need|want|any)\s+(a\s+)?(return\s+)?load|return\s+load|load\s+(kavali|undha|kosam)/iu.test(text);
}

/**
 * Before numbers show: "share with 10 more WhatsApp groups". After the share, up to 3 numbers unlock and the
 * area is alerted (providers, route owners, or 100 town members when nobody is listed).
 */
export type ShareGate = {
  type: 'share_gate'; kind: 'service' | 'vehicle'; service: string; town: string;
  categories: string[]; towns: string[]; listed: number; vehicle: VehicleBellAction | null;
  /** The service was not in the list yet and has just been added as a new category. */
  newCategory?: boolean;
};

export type FamilyAction =
  | ShareGate
  | { type: 'services_found'; contacts: ServiceContact[] }
  | { type: 'ask_town'; category: string; town: string }
  | VehicleBellAction
  | { type: 'notify_providers'; service: string; area: string }
  | { type: 'safety_flagged' }
  /** Personal / vulgar talk with an official photo: open the "+" photo box. */
  | { type: 'change_photo' }
  | { type: 'none' };

/** `lang` = the language the avatar answered in (the user's own), so the matching voice speaks it. */
export type FamilyReply = { reply: string; intent: FamilyIntent; action: FamilyAction; lang: FamilyLang };

const VULGAR_WORDS = ['sexy', 'sex', 'nude', 'porn', 'fuck', 'bitch', 'bastard', 'సెక్సీ', 'సెక్స్', 'న్యూడ్', 'పోర్న్', 'లంజ', 'దెంగ', 'బూతు బొమ్మ'];

/**
 * Own-photo mode is for decent talk with family and friends: vulgar words, or talking as a politician or film
 * actor, get "let us talk only about decent and safe things".
 */
export function needsDecency({ customPhoto, text, aiIndecent, aiImpersonation }: { customPhoto: boolean; text: string; aiIndecent: boolean; aiImpersonation: boolean }) {
  if (!customPhoto) return false;
  const lower = text.toLowerCase();
  return aiIndecent || aiImpersonation || VULGAR_WORDS.some(word => (/^[a-z]/.test(word) ? new RegExp(`\\b${word}`).test(lower) : lower.includes(word)));
}

/**
 * Words that point to illegal acts, theft or harm to people / the country. A match is logged for the admin with
 * the member's details; the AI's own judgement decides whether the assistant still helps (e.g. a theft victim).
 */
const SAFETY_WORDS = [
  'bomb', 'బాంబు', 'బాంబ్', 'explosive', 'పేలుడు', 'terror', 'ఉగ్రవాద', 'టెర్రర్',
  'kill', 'murder', 'చంపు', 'చంపేస్', 'హత్య', 'kidnap', 'కిడ్నాప్', 'అపహరణ',
  'gun', 'pistol', 'weapon', 'తుపాకీ', 'తుపాకి', 'ఆయుధ',
  'drugs', 'ganja', 'గంజాయి', 'డ్రగ్స్', 'smuggl', 'స్మగ్లింగ్', 'అక్రమ రవాణా',
  'steal', 'robbery', 'దొంగతనం', 'దోపిడీ', 'దోచుకో', 'chain snatch',
  'fake currency', 'నకిలీ నోట్', 'దొంగ నోట్', 'anti-national', 'anti national', 'దేశద్రోహ', 'దేశ ద్రోహ',
  'riot', 'అల్లర్లు', 'acid attack', 'యాసిడ్', 'blackmail', 'బ్లాక్‌మెయిల్', 'బెదిరించ',
];

export function safetyMatches(text: string): string[] {
  const lower = text.toLowerCase();
  return SAFETY_WORDS.filter(word => lower.includes(word.toLowerCase()));
}

/**
 * The two official photos only give Gayatri One information. Romantic / lover talk, flirting or vulgar words
 * with them get this answer and the "+" photo box (members may chat personally with a photo of their own).
 */
export const PHOTO_RULE_REPLY = 'దయచేసి ఫోటో మార్చుకోండి, ఈ రెండు ఫోటోలు కేవలం గాయత్రి వన్ సమాచారం ఇవ్వడం కొరకు మాత్రమే';

const PERSONAL_WORDS = [
  'i love you', 'love you', 'luv u', 'ఐ లవ్ యూ', 'లవ్ యూ', 'లవ్ యు', 'ప్రేమిస్తున్నా', 'నన్ను ప్రేమించు', 'ప్రేమించవా',
  'girlfriend', 'boyfriend', 'gf ', 'గర్ల్ ఫ్రెండ్', 'గర్ల్‌ఫ్రెండ్', 'బాయ్ ఫ్రెండ్', 'బాయ్‌ఫ్రెండ్', 'లవర్', 'lover',
  'darling', 'డార్లింగ్', 'sweetheart', 'kiss', 'కిస్', 'ముద్దు పెట్టు', 'ముద్దివ్వు', 'ముద్దు ఇవ్వు',
  'sexy', 'సెక్సీ', 'sex', 'సెక్స్', 'nude', 'న్యూడ్', 'హాట్ గా', 'marry me', 'నన్ను పెళ్లి చేసుకో', 'పెళ్లి చేసుకుంటావా', 'date కి వస్తావా',
];

export function personalTalkMatches(text: string): string[] {
  const lower = ` ${text.toLowerCase()} `;
  return PERSONAL_WORDS.filter(word => lower.includes(word));
}

/** Only the official photos are protected; a member's own photo (mother, loved one) may talk personally. */
export function needsOwnPhoto({ customPhoto, text, aiPersonal }: { customPhoto: boolean; text: string; aiPersonal: boolean }) {
  return !customPhoto && (aiPersonal || personalTalkMatches(text).length > 0);
}

export const SAFETY_REPLY = 'క్షమించండి, ఇలాంటి విషయాల్లో నేను సహాయం చేయలేను. ఏదైనా ప్రమాదం ఉంటే వెంటనే 100 (పోలీస్) లేదా 112 కి కాల్ చేయండి. మీ క్షేమమే మాకు ముఖ్యం.';

export const REFERRAL_EXPLANATION = [
  'చాలా మంచి ప్రశ్న! గాయత్రి వన్‌లో సంపాదన ఇలా మొదలవుతుంది:',
  '1. మీ రెఫరల్ లింక్‌తో 10 నుండి 15 మంది యాక్టివ్ సభ్యులను చేర్చండి.',
  '2. 7 నుండి 15 రోజుల వెరిఫికేషన్ పూర్తయిన తర్వాత మీ రోజువారీ సంపాదన మొదలవుతుంది.',
  '3. సంపాదన మూడు రకాలుగా వస్తుంది: యాడ్ రెవెన్యూలో వాటా, నంబర్లు ఇచ్చినందుకు రివార్డులు, బిజినెస్ రెఫరల్ కమిషన్.',
  'మీ రెఫరల్ లింక్ "నా వివరాలు" పేజీలో ఉంటుంది.',
].join(' ');

/** Used when the AI is unavailable: simple word matching still routes the most common asks. */
export function guessIntent(text: string): FamilyIntent {
  const t = text.toLowerCase();
  if (/(రెఫరల్|referral|refer|సంపాద|earning|earn|income)/.test(t)) return 'referral';
  if (/(నుండి|నుంచి|from).*(కి|కు|to)\b|టాటా|tata|ace|లారీ|lorry|truck|ట్రక్|బొలెరో|bolero|వ్యాన్|van|రిటర్న్|return/.test(t)) return 'return_vehicle';
  if (/(ఉద్యోగం|job|jobs|software|సాఫ్ట్‌వేర్)/.test(t)) return 'job';
  if (/(వర్కర్|worker|పనివాళ్ళు|కూలీ|helpers?)/.test(t)) return 'workers';
  if (/(నంబర్|number|కావాలి|ప్లంబర్|plumber|మెకానిక్|mechanic|ఎలక్ట్రిషియన్|ఎలక్ట్రిషన్|electrician|మేసన్|mason|డ్రైవర్|driver|కార్పెంటర్|carpenter)/.test(t)) return 'service';
  return 'general';
}

/** At most this many family notes are kept per member (oldest go first). */
export const MEMORY_LIMIT = 30;

const memoryKey = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** A cleaned note worth keeping, or null when empty, too short, or already remembered (same or contained). */
export function newMemory(fact: string, existing: string[]): string | null {
  const clean = fact.replace(/\s+/g, ' ').trim().slice(0, 200);
  const key = memoryKey(clean);
  if (key.length < 3) return null;
  return existing.some(old => { const k = memoryKey(old); return k === key || k.includes(key) || key.includes(k); }) ? null : clean;
}

/** The loving follow-up the avatar asks when the member comes back. */
export function memoryFollowUp(fact: string, address: FamilyAddress) {
  const told = address.respectful ? 'మొన్న మీరు చెప్పారు కదా' : 'మొన్న నువ్వు చెప్పావు కదా';
  return `${address.call}, ${told}, "${fact}". ఇప్పుడు ఎలా ఉంది? అంతా బాగుందా?`;
}

export const normalizePlace = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** "plumber" / "ప్లంబర్" in a listing's service or category (either way round). */
export function serviceMatches(listing: string, wanted: string[]) {
  const have = normalizePlace(listing);
  return have.length > 1 && wanted.some(word => { const w = normalizePlace(word); return w.length > 1 && (have.includes(w) || w.includes(have)); });
}

const PLACE_SUFFIX = /(లోని|లో|నుండి|నుంచి|కు|కి|దగ్గర)$/u;

/**
 * Sound skeleton of a town in any script: "మంచిర్యాలలో", "Mancherial" and "Mancheriyal" all become "mncrl",
 * so small spelling differences and Telugu / English listings still match.
 */
export function placeSkeleton(text: string) {
  const plain = text.trim().replace(/\s+/g, '').replace(PLACE_SUFFIX, '');
  const latin = (hasTelugu(plain) ? teluguToLatin(plain) : plain).toLowerCase().replace(/[^a-z]/g, '');
  return latin.replace(/h/g, '').replace(/w/g, 'v').replace(/z/g, 'j').replace(/[aeiouy]/g, '').replace(/(.)\1+/g, '$1');
}

function oneEditApart(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  const rest = (x: string, skip: number) => x.slice(i + skip);
  return rest(a, 1) === rest(b, 1) || rest(a, 1) === rest(b, 0) || rest(a, 0) === rest(b, 1);
}

export function placeMatches(listing: string, wanted: string[]) {
  const have = normalizePlace(listing);
  if (have.length < 2) return false;
  const haveSound = placeSkeleton(listing);
  return wanted.some(word => {
    const w = normalizePlace(word);
    if (w.length < 2) return false;
    if (have === w || have.includes(w) || w.includes(have)) return true;
    const sound = placeSkeleton(word);
    if (sound.length < 3 || haveSound.length < 3) return false;
    return sound === haveSound || haveSound.startsWith(sound) || sound.startsWith(haveSound) || (sound.length >= 4 && oneEditApart(sound, haveSound));
  });
}

/** Short stems for the database pre-filter, so "Mancheriyal" still finds rows saved as "Mancherial". */
export function placeStems(towns: string[]) {
  const stems = towns.flatMap(town => {
    // Telugu vowel signs and ం are marks (\p{M}): dropping them turned "మంచిర్యాల" into "మచర", which matches nothing.
    const plain = town.replace(/[^\p{L}\p{M}\p{N}]/gu, '').replace(PLACE_SUFFIX, '');
    const latin = hasTelugu(plain) ? teluguToLatin(plain).replace(/[^a-z]/gi, '') : '';
    return [Array.from(plain).slice(0, 3).join(''), latin.slice(0, 3)];
  });
  return [...new Set(stems.filter(stem => Array.from(stem).length >= 2))].slice(0, 8);
}

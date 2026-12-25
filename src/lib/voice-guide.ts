import { isDriverOffer } from '@/lib/family-assistant';

/**
 * The avatar's 3-step mic conversation: 1) greeting + "what do you need?", 2) the details for that need,
 * 3) the same request a home quick button sends (with the details), so the existing numbers and
 * notification flow runs unchanged.
 */
export type GuideKind = 'vehicle' | 'return' | 'load' | 'plumber' | 'electrician' | 'job' | 'hire';
export type GuideState = { step: 'kind' } | { step: 'details'; kind: GuideKind };
export type GuideNext = { say: string; state: GuideState } | { send: string } | { free: true };

export function guideGreeting(name: string) {
  const who = name.trim() ? `${name.trim()} గారు` : 'అండీ';
  return `నమస్కారం ${who}, బాగున్నారా? మీకు ఏం కావాలి? వెహికల్, రిటర్న్ వెహికల్, ప్లంబర్, ఎలక్ట్రీషియన్, లేదా జాబ్?`;
}

export const GUIDE_THANKS = 'ధన్యవాదాలు అండి! మీ అవసరానికి తగ్గట్టుగా నంబర్లను చూపిస్తున్నాను మరియు మన దగ్గర రిజిస్టర్ అయిన సంబంధిత సభ్యులందరికీ ఇప్పుడే నోటిఫికేషన్ పంపాను!';

const DETAILS_ASK: Record<GuideKind, string> = {
  vehicle: 'సరే అండీ. ఎన్ని టన్నుల వాహనం కావాలి, ఏ ఊరి నుండి ఏ ఊరికి? ఉదాహరణకు: రెండు టన్నులు, హైదరాబాద్ నుండి మంచిర్యాల.',
  return: 'సరే అండీ. ఎన్ని టన్నుల రిటర్న్ వాహనం కావాలి, ఏ ఊరి నుండి ఏ ఊరికి? ఉదాహరణకు: రెండు టన్నులు, హైదరాబాద్ నుండి మంచిర్యాల.',
  load: 'సరే అండీ. మీ వాహనం ఏ ఊరి నుండి ఏ ఊరికి వెళ్తోంది? ఉదాహరణకు: మంచిర్యాల నుండి హైదరాబాద్.',
  plumber: 'సరే అండీ. ఏ ఊరిలో ప్లంబర్ కావాలి? మీ ఊరు పేరు చెప్పండి.',
  electrician: 'సరే అండీ. ఏ ఊరిలో ఎలక్ట్రీషియన్ కావాలి? మీ ఊరు పేరు చెప్పండి.',
  job: 'సరే అండీ. ఏ ఊరిలో జాబ్ కావాలి? మీ ఊరు పేరు చెప్పండి.',
  hire: 'సరే అండీ. ఏ ఊరిలో మీకు వర్కర్లు కావాలి? మీ ఊరు పేరు చెప్పండి.',
};

/** What the member needs, from their own words; null = something else (the AI answers it normally). */
export function guideKind(text: string): GuideKind | null {
  const said = text.toLowerCase();
  // A driver asking for a (return) load, before "రిటర్న్ వెహికల్ కావాలి" (a customer).
  if (isDriverOffer(said) || /^\s*(రిటర్న్\s*)?లోడ్\s*$|^\s*(return\s+)?load\s*$/u.test(said)) return 'load';
  if (/రిటర్న్|రిటన్|return/u.test(said)) return 'return';
  if (/ప్లంబ|plumb/u.test(said)) return 'plumber';
  if (/ఎలక్ట్ర|ఎలెక్ట్ర|ఎలక్ట్రి|కరెంట్ పని|electric/u.test(said)) return 'electrician';
  if (/(జాబ్|పని|ఉద్యోగం|job|work).{0,12}(ఇస్తా|ఉంది|ఇవ్వ)|వర్కర్|కూలీలు|worker|hire/u.test(said)) return 'hire';
  if (/జాబ్|ఉద్యోగ|పని కావాలి|job|work/u.test(said)) return 'job';
  if (/వెహికల్|వెహికిల్|వాహన|లారీ|ఆటో|ట్రాక్టర్|ఐషర్|టాటా|బొలెరో|టన్ను|vehicle|lorry|truck|tempo/u.test(said)) return 'vehicle';
  return null;
}

/** "మంచిర్యాలలో ప్లంబర్ కావాలి" / "హైదరాబాద్ నుండి మంచిర్యాల" already carries the place: no need to ask again. */
function hasDetails(kind: GuideKind, text: string) {
  if (kind === 'vehicle' || kind === 'return' || kind === 'load') return /నుండి|నుంచి|\bfrom\b/iu.test(text);
  return /\S{2,}(లో|లోని)(\s|$)|\bin\s+[a-z]{3,}/iu.test(text);
}

/** The same sentence as the home quick button for this need, with the member's details in front. */
export function guideRequest(kind: GuideKind, details: string) {
  // Keep the words as said ("నుండి" carries the route); only stray symbols and extra spaces go.
  const place = details.replace(/[^\p{L}\p{M}\p{N} .,'-]/gu, ' ').replace(/\s+/g, ' ').replace(/^[\s.,]+|[\s.,]+$/g, '').slice(0, 120);
  switch (kind) {
    case 'vehicle': return `${place}, నాకు సరుకు వాహనం కావాలి`;
    case 'return': return `${place}, నాకు రిటర్న్ వాహనం కావాలి`;
    case 'load': return `నేను ${place} పోతున్నా, రిటర్న్ లోడ్ కావాలి`;
    case 'plumber': return `${place} లో నాకు ప్లంబర్ కావాలి`;
    case 'electrician': return `${place} లో నాకు ఎలక్ట్రీషియన్ కావాలి`;
    case 'job': return `${place} లో నాకు పని కావాలి`;
    case 'hire': return `${place} లో నా దగ్గర పని ఉంది, వర్కర్లు కావాలి`;
  }
}

export function nextGuide(state: GuideState, said: string): GuideNext {
  const text = said.trim();
  if (state.step === 'details') return text ? { send: guideRequest(state.kind, text) } : { say: DETAILS_ASK[state.kind], state };
  const kind = guideKind(text);
  if (!kind) return { free: true };
  // Already said with the place: send it as spoken (the AI reads category, town, tonnage from it).
  if (hasDetails(kind, text)) return { send: text };
  return { say: DETAILS_ASK[kind], state: { step: 'details', kind } };
}

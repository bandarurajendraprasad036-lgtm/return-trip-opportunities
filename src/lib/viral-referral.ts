export const FIRST_ROUND = 10;
export const EXTRA_ROUND = 3;

export const VIRAL_HEADING = 'మీకు తెలిసిన ప్లంబర్లు, ఎలక్ట్రీషియన్లు, డ్రైవర్లు లేదా వ్యాపారస్తులు 10 మందిని రిఫర్ చేయండి — వాళ్ల మొబైల్ నంబర్లు ఇవ్వండి (10 కంపల్సరీ)';
export const VIRAL_SHARE_TEXT = 'గాయత్రి వన్ (Gayatri One) — మన మంచిర్యాల లోకల్ సేవల యాప్. రిటర్న్ గూడ్స్ వెహికల్స్, జాబ్స్, ప్లంబర్ & ఎలక్ట్రీషియన్ నంబర్లు ఒకేచోట: https://www.gayatrione.com';

export const needMoreMessage = (existing: number) =>
  `🙏 ఇందులో దాదాపు ${existing} నంబర్లు మా దగ్గర ఇప్పటికే ఉన్నాయి. దయచేసి అపార్థం చేసుకోకండి — మరొక ${EXTRA_ROUND} కొత్త నంబర్లు జోడించండి!`;

export type ViralSubmitResult =
  | { status: 'need_numbers'; need: number; valid: number }
  | { status: 'need_more'; existing: number; need: number }
  | { status: 'still_existing'; numbers: string[]; need: number }
  | { status: 'unlocked'; invites?: number };

/** Last 10 digits of a typed or picked number ("+91 98480 12345" -> "9848012345"); '' when not an Indian mobile. */
export function cleanMobile(value: string) {
  const digits = value.replace(/\D/g, '');
  const local = digits.length > 10 && digits.startsWith('91') ? digits.slice(-10) : digits.length === 11 && digits.startsWith('0') ? digits.slice(1) : digits;
  return /^[6-9]\d{9}$/.test(local) ? local : '';
}

/** Boxes ready to submit: every box filled with a valid mobile, no number twice. */
export function boxProblems(values: string[]) {
  const clean = values.map(cleanMobile);
  const empty = clean.filter(v => !v).length;
  const duplicate = clean.filter(Boolean).length !== new Set(clean.filter(Boolean)).size;
  return { clean, empty, duplicate, ready: empty === 0 && !duplicate };
}

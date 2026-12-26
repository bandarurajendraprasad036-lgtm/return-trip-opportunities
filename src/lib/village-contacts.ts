export type ContactKind = 'vehicle' | 'service';
export type ContactSection = 'goods' | 'returns' | 'cars';
export type ContactEntry = { id: string; source: 'listing' | 'member' | 'answer'; name: string; label?: string | null; phone: string | null; locked?: boolean };
export type CommunityAsk = { ask?: string; notified?: number; existing?: boolean; limited?: boolean } | null;
export type RevealResult = {
  contacts: ContactEntry[];
  total: number;
  round?: number;
  has_more?: boolean;
  need_share?: boolean;
  /** Phone numbers are hidden until the member finishes the 10 + 3 referral unlock. */
  viral_locked?: boolean;
  signed_in: boolean;
  asked?: CommunityAsk;
};

export const CONTACTS_PER_ROUND = 3;
export const SHARE_TARGET = 10;
export const APP_LINK = 'https://gayatrione.com';
export const SHARE_TO_SEE_MORE = `మరిన్ని నంబర్లు చూడాలంటే దయచేసి గాయత్రి వన్ (${APP_LINK}) లింక్‌ను వాట్సాప్‌లో ${SHARE_TARGET} మందికి షేర్ చేయండి`;
export const NO_NUMBERS_MESSAGE = 'ప్రస్తుతం ఈ విభాగంలో నంబర్లు అందుబాటులో లేవు. దయచేసి మీ దగ్గర ఉన్న నంబర్లు ఇక్కడ ఇవ్వండి — మరికొందరికి సహాయం చేసినట్టు అవుతుంది.';

export function appShareUrl() {
  const text = `గాయత్రి వన్ (Gayatri One) — మన ఊరిలో వాహనాలు, ప్లంబర్, ఎలక్ట్రిషన్ అందరి నంబర్లు ఒకేచోట. ఇప్పుడే చూడండి: ${APP_LINK}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Never more than three rows on screen, whatever the server returns. */
export function visibleContacts(result: Pick<RevealResult, 'contacts'> | null | undefined) {
  return (result?.contacts ?? []).filter(Boolean).slice(0, CONTACTS_PER_ROUND);
}

/** Line under the zero-number message once the area was asked. */
export function askedLine(asked: CommunityAsk | undefined) {
  if (!asked) return null;
  if (asked.limited) return 'ఈ రోజు మీరు అడగగలిగినన్ని సార్లు అడిగారు. రేపు మళ్ళీ ప్రయత్నించండి.';
  if (!asked.notified) return 'మీ ప్రాంతంలో ఇంకా సభ్యులు లేరు. మీకు తెలిసిన నంబర్లు ఇక్కడ ఇవ్వండి.';
  return NUMBER_REQUEST_SENT;
}

/** The owner's own wording, word for word, whenever a number request goes out to the members. */
export const NUMBER_REQUEST_SENT = 'మీకు ఈ నంబర్ కావాలని చెప్పారు కదా, మన యాప్‌లో ఉన్న అందరికీ ఈ రిక్వెస్ట్ పంపబడింది. ఎవరికి వీలైతే వాళ్ళు మాకు ఆ నంబర్ ఇస్తారు, మా ద్వారా మీకు ఆ నంబర్ ఇవ్వడం జరుగుతుంది.';

const ERRORS: Record<string, string> = {
  LOGIN_REQUIRED: 'ముందు లాగిన్ అవ్వండి.',
  INVALID_PHONE: 'సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి.',
  TOO_MANY_NUMBERS: 'ఈ రోజు ఇచ్చే నంబర్ల పరిమితి (30) పూర్తయింది. రేపు మళ్ళీ ఇవ్వండి.',
  VILLAGE_REQUIRED: 'ముందు మీ ఊరి పేరు ఎంచుకోండి.',
  ASK_NOT_FOUND: 'ఈ అభ్యర్థన ఇక అందుబాటులో లేదు.',
  ACCOUNT_BLOCKED: 'మీ ఖాతా ఇప్పుడు ఈ పని చేయలేదు.',
};
export function contactErrorMessage(error: { message?: string } | null | undefined) {
  const code = Object.keys(ERRORS).find(key => error?.message?.includes(key));
  return code ? ERRORS[code]! : 'సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి.';
}

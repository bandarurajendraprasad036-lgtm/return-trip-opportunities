export const AWARD_CATEGORIES = [
  { key: 'influencer', label: 'Best Influencer' },
  { key: 'politician', label: 'Best Politician' },
  { key: 'teacher', label: 'Best Teacher' },
  { key: 'lecturer', label: 'Best Lecturer' },
  { key: 'service_provider', label: 'Best Service Provider', note: 'Plumber / Electrician / Mechanic / Carpenter' },
  { key: 'driver_owner', label: 'Best Driver & Vehicle Owner' },
  { key: 'woman_achiever', label: 'Best Woman Achiever' },
  { key: 'businessman', label: 'Best Businessman' },
  { key: 'farmer', label: 'Best Farmer' },
  { key: 'student', label: 'Best Student' },
  { key: 'community_builder', label: 'Best Community Builder', note: 'Top Subscribers / Referrals' },
  { key: 'other', label: 'Other Profession' },
] as const;

export type AwardCategory = (typeof AWARD_CATEGORIES)[number]['key'];
export const AWARD_CATEGORY_KEYS = AWARD_CATEGORIES.map(c => c.key) as [AwardCategory, ...AwardCategory[]];

export const AWARD_STATES = [
  { key: 'TG', label: 'తెలంగాణ' },
  { key: 'AP', label: 'ఆంధ్రప్రదేశ్' },
  { key: 'OTHER', label: 'ఇతర రాష్ట్రాలు' },
] as const;
export type AwardState = (typeof AWARD_STATES)[number]['key'];
export type AwardBoardScope = AwardState | 'ALL';

export const AWARD_DEADLINE = Date.parse('2027-03-31T23:59:59+05:30');
export const AWARD_GRAND_TARGET = 20_000;

export function awardCategoryLabel(key: string, profession?: string | null) {
  const found = AWARD_CATEGORIES.find(c => c.key === key);
  if (key === 'other' && profession) return `Other Profession · ${profession}`;
  return found?.label ?? key;
}

export const awardStateLabel = (key: string) => AWARD_STATES.find(s => s.key === key)?.label ?? key;

export type AwardBoardRow = {
  user_id: string; rank: number; score: number; votes: number; referrals: number; state: AwardState;
  name: string; town: string; profession: string | null; photo: string;
};
export type AwardBoard = { total: number; rows: AwardBoardRow[]; me: { rank: number; score: number; votes: number; referrals: number } | null };
export type AwardLeader = { state: AwardState; category: AwardCategory; user_id: string; score: number; entries: number; name: string };
export type AwardProfile = {
  user_id: string; name: string; category: AwardCategory; profession: string | null; state: AwardState; town: string;
  about: string | null; joined_at: string; entered_at: string; votes: number; referrals: number; score: number;
  rank: number | null; referral_code: string | null; photo: string;
  service: { name: string; service: string; town: string | null; bio: string | null } | null;
};

const VOTE_ERRORS: Record<string, string> = {
  SIGN_IN_REQUIRED: 'ముందుగా పైన గంట కొట్టి లాగిన్ అవ్వండి',
  MOBILE_REQUIRED: 'ముందుగా మీ 10 అంకెల మొబైల్ నంబర్ నింపండి',
  CONTEST_CLOSED: 'మార్చ్ 31, 2027 గడువు ముగిసింది',
  DEVICE_REQUIRED: 'ఈ బ్రౌజర్ నుండి ఓటు వేయలేము; మళ్లీ ప్రయత్నించండి',
  NOMINEE_NOT_FOUND: 'ఈ పోటీదారు ఇప్పుడు లేరు',
  SELF_VOTE: 'మీకు మీరే ఓటు వేయలేరు',
  ALREADY_VOTED: 'ఈ కేటగిరీలో మీరు ఇప్పటికే ఓటు వేశారు',
  MOBILE_USED: 'ఈ మొబైల్ నంబర్ తో ఈ కేటగిరీలో ఇప్పటికే ఓటు పడింది',
  DEVICE_USED: 'ఈ ఫోన్ నుండి ఈ కేటగిరీలో ఇప్పటికే ఓటు పడింది',
  CODE_INVALID: 'కోడ్ ఇంగ్లీష్ అక్షరంతో మొదలై 3 నుండి 12 అక్షరాలు/అంకెలు ఉండాలి (ఉదా: SUNIL99)',
  CODE_RESERVED: 'ఈ కోడ్ వాడలేము; వేరే కోడ్ ఎంచుకోండి',
  CODE_TAKEN: 'ఈ కోడ్ ఇప్పటికే వేరొకరు తీసుకున్నారు',
  CODE_ALREADY_CHOSEN: 'మీరు ఇప్పటికే మీ కోడ్ ఎంచుకున్నారు',
};

export function awardErrorMessage(error: unknown) {
  const text = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : '';
  const key = Object.keys(VOTE_ERRORS).find(k => text.includes(k));
  if (key) return VOTE_ERRORS[key]!;
  if (text.includes('profiles_mobile_unique') || text.includes('MOBILE_ALREADY_REGISTERED')) return 'ఈ మొబైల్ నంబర్ ఇప్పటికే వేరే ఖాతాలో ఉంది';
  return 'ఇప్పుడు కుదరలేదు; మళ్లీ ప్రయత్నించండి';
}

/** A random id kept in both storage and a cookie, so one browser counts as one device per category. */
export function awardDeviceId() {
  const key = 'gayatri-device-id';
  const fromCookie = document.cookie.split('; ').find(c => c.startsWith(`${key}=`))?.split('=')[1];
  let id: string | null = null;
  try { id = localStorage.getItem(key); } catch { /* Storage may be blocked. */ }
  id = id || fromCookie || crypto.randomUUID();
  try { localStorage.setItem(key, id); } catch { /* Cookie below still keeps it. */ }
  document.cookie = `${key}=${id}; max-age=${60 * 60 * 24 * 400}; path=/; samesite=lax; secure`;
  return id;
}

export const isAutoReferralCode = (code: string | null | undefined) => !code || /^G1[0-9A-F]{32}$/.test(code);

export const INVITE_PROFESSIONS = [
  'ఆటో డ్రైవర్ · Auto Driver', 'గూడ్స్ వెహికల్ · Goods Vehicle', 'కార్ డ్రైవర్ · Car Driver', 'ప్లంబర్ · Plumber',
  'ఎలక్ట్రీషియన్ · Electrician', 'మెకానిక్ · Mechanic', 'కార్పెంటర్ · Carpenter', 'వ్యాపారి · Businessman',
  'రైతు · Farmer', 'టీచర్ · Teacher',
] as const;

export const SITE_URL = 'https://www.gayatrione.com';
export const inviteLink = (code: string) => `${SITE_URL}/join/${code}`;
const professionName = (value: string) => value.split(' · ')[0]?.trim() || value.trim();

const joinText = (profession: string, link: string) =>
  `మీరు ${professionName(profession)} అయితే గాయత్రి వన్ (gayatrione.com) లో జాయిన్ కండి — ఇక్కడ క్లిక్ చేయండి: ${link}`;

export function inviteMessage(profession: string, code: string) {
  return joinText(profession, inviteLink(code));
}

/** Same invite with the site link, used when a personal one-tap link could not be made. */
export function inviteMessageWithoutCode(profession: string) {
  return joinText(profession, SITE_URL);
}

/** WhatsApp chat with that number, the invite text already typed in. */
export const whatsappUrl = (phone: string, text: string) => `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;

const ERRORS: Record<string, string> = {
  VALID_MOBILE_REQUIRED: 'సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి',
  PROFESSION_REQUIRED: 'వృత్తి ఎంచుకోండి లేదా రాయండి',
  ALREADY_MEMBER: 'ఈ నంబర్ ఇప్పటికే గాయత్రి వన్‌లో ఉంది',
  INVITE_DAILY_LIMIT: 'ఈ రోజుకు 20 ఆహ్వానాల పరిమితి అయిపోయింది',
  SIGN_IN_REQUIRED: 'ముందుగా లాగిన్ అవ్వండి',
  INVITE_NOT_FOUND: 'ఈ ఆహ్వాన లింక్ సరిగా లేదు',
  INVITE_USED: 'ఈ ఆహ్వానం ఇప్పటికే వేరొకరు వాడారు',
  INVITE_EXPIRED: 'ఈ ఆహ్వాన లింక్ గడువు ముగిసింది',
  OWN_INVITE: 'ఇది మీరు పంపిన ఆహ్వానమే',
};
export function inviteErrorMessage(error: unknown) {
  const text = typeof error === 'string' ? error : error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : '';
  const key = Object.keys(ERRORS).find(k => text.includes(k));
  return key ? ERRORS[key]! : 'ఇప్పుడు కుదరలేదు. మళ్లీ ప్రయత్నించండి.';
}

/** Every distinct Indian mobile (10 digits starting 6-9) in pasted text or contact numbers, e.g. "+91 98480 12345". */
export function mobilesFromText(text: string): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(/(?<!\d)(?:(?:\+|00)?91[\s-]?|0)?([6-9](?:[\s-]?\d){9})(?!\d)/g)) {
    found.add(match[1]!.replace(/\D/g, ''));
  }
  return [...found];
}

/** Names and mobiles from a phone's exported contacts file (.vcf): one row per contact, its first valid mobile. */
export function contactsFromVcf(text: string): { phone: string; name: string }[] {
  const unfolded = text.replace(/\r?\n[ \t]/g, '');
  return unfolded.split(/BEGIN:VCARD/i).slice(1).flatMap(card => {
    const lines = card.split(/\r?\n/);
    const name = (lines.find(line => /^FN[;:]/i.test(line))?.replace(/^FN[^:]*:/i, '') ?? '').trim().slice(0, 60);
    const tels = lines.filter(line => /^(item\d+\.)?TEL[;:]/i.test(line)).map(line => line.slice(line.indexOf(':') + 1)).join(' ');
    const phone = mobilesFromText(tels)[0];
    return phone ? [{ phone, name }] : [];
  });
}

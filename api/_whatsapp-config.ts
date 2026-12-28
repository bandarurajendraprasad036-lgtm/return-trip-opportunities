import type { SupabaseClient } from '@supabase/supabase-js';
// The `.js` extension is required: Vercel runs these functions as plain ES modules.
import { readAuthkeyConfig, sendConversationText, sendNoticeWith, type NoticeKind, type SendResult } from './_authkey.js';

/** Must stay in step with src/lib/whatsapp-settings.ts (admin screens) and public.saved_contacts. */
export const TEMPLATES_KEY = 'whatsapp_templates';
const SITE = 'https://www.gayatrione.com';
const DEFAULT_VIDEO = 'https://youtube.com/shorts/2CyZUshmrrU?si=9qq3llD4CcI_Jr9r';
// The official API has no per-SIM ban risk; a short gap only keeps a long list inside Authkey's rate limit.
const SEND_GAP_MS = 300;

/** The admin's own number (direct chats and calls): payment help alerts go here from 917995799088. */
// Private: where the admin's own payment-help alerts are delivered (the official 7995799088 cannot message itself).
// It is never shown to members; every visible number in the app is 7995799088.
export const ADMIN_ALERT_PHONE = '7032436036';

/** Must stay in step with MENU_CHOICES in src/lib/whatsapp-settings.ts. */
export const MENU_TITLES = {
  '1': 'రిటర్న్ వెహికల్స్ / కార్లు & గూడ్స్ ఆటోలు',
  '2': 'లోకల్ గూడ్స్ వెహికల్స్',
  '3': 'వెహికల్ డ్రైవర్లు & లారీ యజమానులు',
  '4': 'పని కావాలి (Jobs)',
  '5': 'పని ఇస్తాను (Hire)',
  '6': 'సర్వీస్ ప్రొవైడర్లు (ఎలక్ట్రీషియన్ / ప్లంబర్ / మెకానిక్)',
  '7': 'వ్యాపారస్తులు & షాపులు',
  '8': 'యాప్ ఎలా వాడాలి & పూర్తి వివరాలు',
} as const;
export type MenuChoice = keyof typeof MENU_TITLES;
export const isMenuChoice = (value: string): value is MenuChoice => /^[1-8]$/.test(value);
const KEYCAPS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣'];
/** Menu 8 is the app guide, not a kind of work: it does not start a registration in a category. */
export const GUIDE_CHOICE: MenuChoice = '8';

const MENU_LINES = (Object.keys(MENU_TITLES) as MenuChoice[])
  .map((key, i) => `${KEYCAPS[i]} ${MENU_TITLES[key]}${key === '1' ? ' (Up to 70% Discount)' : ''}`).join('\n');
const MENU_ASK = '👇 మీకు ఏ వివరాలు కావాలి? ఈ పై వాటిలో నంబర్ (1 నుండి 8) టైప్ చేసి పంపండి:';

export const DEFAULT_HI_REPLY = `నమస్కారం! 🙏 గాయత్రి వన్ (Gayatri One) కి స్వాగతం!

${MENU_LINES}

${MENU_ASK}`;

/** Goes right below the 1-8 menu (Hi / first message, 8 AM messages) and with the reply to 8. */
export const APP_GUIDE_STEPS = `📌 గాయత్రి వన్ (Gayatri One) వాడే సులభమైన 3 స్టెప్స్:
1️⃣ యాప్ ఇన్‌స్టాల్ (Install): www.gayatrione.com ఓపెన్ చేసి పైన ఉన్న "డౌన్లోడ్" బటన్ నొక్కండి — మీ ఫోన్ స్క్రీన్‌పై యాప్ ఐకాన్ వస్తుంది.
2️⃣ గంట కొట్టండి (Ring the Bell): హోమ్ పేజీలో మీకు ఏ సేవ కావాలో (వెహికల్, పని, లేదా సర్వీస్) ఎంచుకుని బంగారు "గంట కొట్టండి" బటన్ నొక్కండి.
3️⃣ లాగిన్ అవ్వండి (Login): గంట కొట్టిన వెంటనే మీ మొబైల్ నంబర్ & OTP (లేదా Google) తో లాగిన్ అవ్వండి — మీకు మ్యాచింగ్ నోటిఫికేషన్లు & బెల్ అలర్ట్స్ ఆటోమేటిక్‌గా వస్తాయి! 🔔`;

/** Added to every 8 AM WhatsApp message: the same 1-8 menu, the 3-step guide, the 1-minute video and the site. */
export const DAILY_MENU_BLOCK = `${MENU_LINES}

${MENU_ASK}

${APP_GUIDE_STEPS}

🎥 1 నిమిషం వీడియో: ${DEFAULT_VIDEO}
🌐 ${SITE}`;

export type Templates = { hiReply?: string; otpWithMenu?: boolean; menu?: Partial<Record<MenuChoice, string>>; vehicleGuideVideo?: string; categories?: Record<string, { template?: string; video?: string }> };

async function readSetting(db: SupabaseClient, key: string): Promise<unknown> {
  const { data, error } = await db.from('app_settings').select('value').eq('key', key).maybeSingle();
  if (error || !data) return null;
  try { return typeof data.value === 'string' ? JSON.parse(data.value) : data.value; } catch { return null; }
}

const httpsUrl = (value: unknown) => typeof value === 'string' && /^https:\/\/\S+$/.test(value.trim()) ? value.trim() : '';

export async function readTemplates(db: SupabaseClient): Promise<Templates> {
  const value = await readSetting(db, TEMPLATES_KEY);
  return value && typeof value === 'object' ? value as Templates : {};
}

/** Welcome menu (the admin's own text, or the default), with the 3-step guide right below it. */
export function hiReplyText(templates: Templates) {
  const text = typeof templates.hiReply === 'string' ? templates.hiReply.trim() : '';
  return `${text || DEFAULT_HI_REPLY}\n\n${APP_GUIDE_STEPS}`;
}

/** Reply to 1-8: the admin's Video N for that option (or the general video); 8 also carries the 3-step guide. */
export function menuReplyText(templates: Templates, choice: MenuChoice) {
  const video = httpsUrl(templates.menu?.[choice]) || DEFAULT_VIDEO;
  const reply = `🙏 ${KEYCAPS[Number(choice) - 1]} ${MENU_TITLES[choice]}\n\nపూర్తి వివరాలు ఈ వీడియోలో చూడండి:\n🎥 ${video}`;
  return `${reply}${choice === GUIDE_CHOICE ? `\n\n${APP_GUIDE_STEPS}` : ''}\n\n🌐 ${SITE}`;
}

export const VEHICLE_REMINDER = `నమస్కారం అన్నయ్యా! మీరు ఈరోజు కిరాయి ఎక్కడికి వెళ్తున్నారు? మీ ట్రిప్ వివరాలు పోస్ట్ పెట్టండి—దీనివల్ల మీకు రిటర్న్ కిరాయి కూడా దొరుకుతుంది. పోస్ట్ ఎలా పెట్టాలో తెలియకపోతే 'తెలియదు' అని రిప్లై ఇవ్వండి.\n\n${DAILY_MENU_BLOCK}\n\n(ఇవి వద్దంటే NO అని రిప్లై ఇవ్వండి.)`;

/** Answer to "తెలియదు": the admin's Vehicle Post Guide video. */
export function vehicleGuideText(templates: Templates) {
  const video = httpsUrl(templates.vehicleGuideVideo) || DEFAULT_VIDEO;
  return `🙏 ట్రిప్ పోస్ట్ ఎలా పెట్టాలో ఈ వీడియోలో చూడండి:\n🎥 ${video}\n\nపోస్ట్ పెట్టడానికి: ${SITE}/vehicles`;
}

/** App push version of the 8 AM reminder: no WhatsApp reply possible there, so the guide video is included. */
export function vehicleReminderPush(templates: Templates) {
  const video = httpsUrl(templates.vehicleGuideVideo) || DEFAULT_VIDEO;
  return `నమస్కారం అన్నయ్యా! మీరు ఈరోజు కిరాయి ఎక్కడికి వెళ్తున్నారు? మీ ట్రిప్ వివరాలు పోస్ట్ పెట్టండి—దీనివల్ల మీకు రిటర్న్ కిరాయి కూడా దొరుకుతుంది. ఎలా పెట్టాలో వీడియో: ${video}`;
}

export const paymentLinkText = (phone: string) =>
  `🙏 ధన్యవాదాలు అన్నయ్యా! 3 నెలల చందా (749/-) ఈ లింక్ ద్వారా నేరుగా చెల్లించవచ్చు:\n${SITE}/subscribe?phone=${phone}\n\nపేమెంట్ అర్థం కాకపోతే ఆ పేజీలో "Need Payment Help" నొక్కండి.`;

export const REFERRAL_ASK = 'అన్నయ్యా, మీ ఏరియాలో మీకు తెలిసిన తోటి వర్కర్లు లేదా సర్వీస్ ప్రొవైడర్ల (ప్లంబర్, ఎలక్ట్రీషియన్, డ్రైవర్) 5 నంబర్లు పంపగలరా? వాళ్లకు కూడా ఉచితంగా పనుల వివరాలు పంపుతాము.';

export function referralThanks(counts: { new: number; duplicate: number; limited: number }) {
  if (counts.duplicate > 0) {
    return `ధన్యవాదాలు అన్నయ్యా! ${counts.new} కొత్త నంబర్లు నమోదయ్యాయి. ${counts.duplicate} నంబర్లు ఇప్పటికే మా దగ్గర ఉన్నాయి. దయచేసి మరో ${counts.duplicate} కొత్త నంబర్లు పంపగలరా?`;
  }
  if (counts.limited > 0 && counts.new === 0) return 'ధన్యవాదాలు అన్నయ్యా! 🙏 ఈరోజుకి నంబర్లు సరిపోయాయి, రేపు మరిన్ని పంపవచ్చు.';
  return `ధన్యవాదాలు అన్నయ్యా! 🙏 ${counts.new} కొత్త నంబర్లు నమోదయ్యాయి. వాళ్లకు కూడా ఉచితంగా పనుల వివరాలు పంపుతాము.`;
}

/** The one invitation a referred number ever gets. The referrer's number is not revealed. */
export const REFERRAL_INVITE = `నమస్కారం! 🙏 మీకు తెలిసిన ఒకరు మీ నంబర్‌ను గాయత్రి వన్ (Gayatri One) కి సూచించారు.
మీ ఊరిలో పనులు, వాహనాలు, కస్టమర్ల వివరాలు ఉచితంగా: ${SITE}
మెనూ కోసం "Hi" అని రిప్లై ఇవ్వండి.

(ఇవి వద్దంటే NO అని రిప్లై ఇవ్వండి — మళ్ళీ మెసేజ్ రాదు.)`;

/** A message the app starts (not a reply): Authkey template 60026 (service) or 60025 (vehicle) with the text as {{1}}. */
export async function sendNotice(db: SupabaseClient, mobile: string, text: string, kind: NoticeKind = 'service'): Promise<SendResult> {
  return sendNoticeWith(await readAuthkeyConfig(db), mobile, text, kind);
}

/** The same notice to many numbers, one after another; one result per number in the same order. */
export async function sendNotices(db: SupabaseClient, mobiles: string[], text: string, kind: NoticeKind = 'service') {
  const config = await readAuthkeyConfig(db);
  const results: SendResult[] = [];
  for (let i = 0; i < mobiles.length; i++) {
    results.push(await sendNoticeWith(config, mobiles[i]!, text, kind));
    if (i < mobiles.length - 1) await new Promise(resolve => setTimeout(resolve, SEND_GAP_MS));
  }
  return results;
}

/**
 * Reply to someone who just wrote to 917995799088: free text, line breaks kept. If WhatsApp's 24-hour window has
 * already closed (a slow retry), the service template carries it instead so the answer still arrives.
 */
export async function sendReply(db: SupabaseClient, mobile: string, text: string): Promise<SendResult> {
  const config = await readAuthkeyConfig(db);
  const sent = await sendConversationText(config, mobile, text);
  if (sent.ok || sent.error === 'NOT_CONFIGURED') return sent;
  return sendNoticeWith(config, mobile, text, 'service');
}

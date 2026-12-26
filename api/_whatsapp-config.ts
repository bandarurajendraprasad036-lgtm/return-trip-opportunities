import type { SupabaseClient } from '@supabase/supabase-js';
// The `.js` extension is required: Vercel runs these functions as plain ES modules.
import { sendOne } from './send-whatsapp.js';

/** Must stay in step with src/lib/whatsapp-settings.ts (admin screens) and public.saved_contacts. */
export const BULK_SIMS_KEY = 'whatsapp_bulk_sims';
export const TEMPLATES_KEY = 'whatsapp_templates';
export const MAX_BULK_SIMS = 9;
const SITE = 'https://www.gayatrione.com';
const DEFAULT_VIDEO = 'https://youtube.com/shorts/2CyZUshmrrU?si=9qq3llD4CcI_Jr9r';
const SEND_GAP_MS = 3000;

const SESSION_DOWN = new Set(['disconnected', 'need_scan', 'need_passkey', 'logged_out', 'expired']);

/** A WaSender SIM's login state: logged out / disconnected rings the admin (bell push + red banner), connected clears it. */
export async function reportSessionStatus(db: SupabaseClient, simKey: string, which: string, status: string) {
  const key = `whatsapp:session:${simKey}`;
  const state = status.trim().toLowerCase();
  if (state === 'connected') {
    await db.from('admin_alerts').update({ resolved_at: new Date().toISOString() }).eq('dedupe_key', key).is('resolved_at', null).then(() => {}, () => {});
    return;
  }
  if (!SESSION_DOWN.has(state)) return;
  const phone = simKey === 'main' ? ` (${MAIN_SIM_PHONE})` : '';
  await db.rpc('raise_admin_alert', {
    _kind: 'whatsapp', _key: key,
    _te: `⚠️ అలర్ట్: వాట్సాప్ API${phone} ${which} లాగౌట్ అయింది (${state}), వెంటనే చెక్ చేయండి.`,
    _en: `Alert: WhatsApp API${phone} ${which} is ${state}. OTPs and replies are not going out. Check WaSender now.`,
    _details: `status=${state} at=${new Date().toISOString()}`,
  }).then(() => {}, error => console.error('[whatsapp] session alert failed', error instanceof Error ? error.message : error));
}

/** Asks WaSender for a SIM's login state; '' when WaSender cannot be reached (that alone is not a logout). */
export async function fetchSessionStatus(apiKey: string): Promise<string> {
  try {
    const response = await fetch('https://www.wasenderapi.com/api/status', { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(8000) });
    if (response.status === 401 || response.status === 403) return 'logged_out';
    const body = await response.json().catch(() => null) as { status?: unknown; data?: { status?: unknown } } | null;
    return String(body?.status ?? body?.data?.status ?? '');
  } catch { return ''; }
}

/** Every 15 minutes: the main SIM (7032436036) and SIM 2 are checked even when no one is logging in. */
export async function checkSessions(db: SupabaseClient) {
  const sims: [string, string, string | undefined][] = [['main', 'Main SIM', process.env['WASENDER_API_KEY']]];
  const second = await readSecondSim(db).catch(() => null);
  if (second) sims.push(['second', 'SIM 2', second.apiKey]);
  const result: Record<string, string> = {};
  for (const [simKey, which, apiKey] of sims) {
    if (!apiKey) continue;
    const status = await fetchSessionStatus(apiKey);
    result[simKey] = status || 'unknown';
    if (status) await reportSessionStatus(db, simKey, which, status);
  }
  return result;
}

/** The admin's number: payment help alerts go here (sent from a bulk SIM, since a SIM cannot message itself). */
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

/** The saved bulk SIM keys (Admin Settings, SIM 2-10), without any fallback. */
async function savedBulkKeys(db: SupabaseClient): Promise<string[]> {
  const value = await readSetting(db, BULK_SIMS_KEY) as { keys?: unknown } | null;
  return Array.isArray(value?.keys)
    ? [...new Set(value!.keys.filter((key): key is string => typeof key === 'string').map(key => key.trim()).filter(key => key.length >= 10))].slice(0, MAX_BULK_SIMS)
    : [];
}

/**
 * API keys of the bulk SIMs (SIM 2-10). Bulk campaigns and the 8 AM messages use only these, so the
 * Main Promotion SIM (WASENDER_API_KEY) stays free for OTPs, welcome messages and replies. With no bulk SIM
 * saved yet it falls back to the main key so nothing stops.
 */
export async function bulkKeys(db: SupabaseClient): Promise<string[]> {
  const keys = await savedBulkKeys(db);
  if (keys.length) return keys;
  const main = process.env['WASENDER_API_KEY'];
  return main ? [main] : [];
}

/** Main SIM first, then SIM 2-10 in order: used for replies, OTPs and welcome messages. */
export async function mainThenBulkKeys(db: SupabaseClient): Promise<string[]> {
  const main = process.env['WASENDER_API_KEY'];
  return [...new Set([...(main ? [main] : []), ...(await savedBulkKeys(db))])];
}

/** Must stay in step with SECOND_SIM_KEY in src/lib/whatsapp-settings.ts. */
export const SECOND_SIM_KEY = 'whatsapp_second_sim';
export const MAIN_SIM_PHONE = '7032436036';
export type SecondSim = { phone: string; apiKey: string; webhookSecret: string };

/** The New SIM (Admin Settings): it takes "Hi" and 1-8 replies like the main SIM, on `/api/whatsapp-webhook?sim=2`. */
export async function readSecondSim(db: SupabaseClient): Promise<SecondSim | null> {
  const value = await readSetting(db, SECOND_SIM_KEY) as Partial<Record<keyof SecondSim, unknown>> | null;
  const text = (field: unknown) => typeof field === 'string' ? field.trim() : '';
  const apiKey = text(value?.apiKey);
  if (apiKey.length < 10) return null;
  return { phone: text(value?.phone).replace(/\D/g, '').slice(-10), apiKey, webhookSecret: text(value?.webhookSecret) };
}

/** Replies go back from the SIM the person wrote to; only if that SIM is blocked or fails, the others in turn. */
export async function replyKeys(db: SupabaseClient, sim: SecondSim | null): Promise<string[]> {
  const rest = await mainThenBulkKeys(db);
  return sim ? [...new Set([sim.apiKey, ...rest])] : rest;
}

// A wrong number fails on every SIM, so only sender-side problems (blocked / logged-out SIM, rate limit,
// provider or network outage) move the message to the next SIM.
const SENDER_PROBLEM = /^(NETWORK_ERROR|HTTP_(400|401|402|403|404|408|409|423|425|429|5\d\d))$/;
const senderProblem = (error?: string) => !error || SENDER_PROBLEM.test(error);

/**
 * Tries the keys in order until one SIM delivers (Multi-SIM failover). `dead` collects SIMs that are
 * blocked or logged out, so the rest of the same run skips them.
 */
export async function sendWithFailover(keys: string[], mobile: string, text: string, dead = new Set<string>()) {
  let last: { phone: string; ok: boolean; error?: string } = { phone: `+91${mobile}`, ok: false, error: 'NO_SENDER' };
  for (const key of keys) {
    if (dead.has(key)) continue;
    last = await sendOne(key, mobile, text);
    if (last.ok) return last;
    if (/^HTTP_(401|403|423)$/.test(last.error ?? '')) dead.add(key);
    if (!senderProblem(last.error)) return last;
  }
  return last;
}

/**
 * Sends one by one, rotating evenly across the given keys (random start so every SIM takes turns first).
 * When a SIM fails (blocked, logged out, rate limited) the same message moves on to the next SIM.
 */
export async function sendAllRotating(keys: string[], mobiles: string[], text: string) {
  const results: { phone: string; ok: boolean; error?: string }[] = [];
  if (!keys.length) return mobiles.map(mobile => ({ phone: `+91${mobile}`, ok: false, error: 'NO_SENDER' }));
  const start = Math.floor(Math.random() * keys.length);
  const dead = new Set<string>();
  for (let i = 0; i < mobiles.length; i++) {
    const first = (start + i) % keys.length;
    const order = [...keys.slice(first), ...keys.slice(0, first)];
    results.push(await sendWithFailover(order, mobiles[i]!, text, dead));
    // Each SIM waits for its own turn; with many SIMs the overall pace is faster but each SIM stays slow.
    if (i < mobiles.length - 1) await new Promise(resolve => setTimeout(resolve, Math.max(500, Math.round(SEND_GAP_MS / keys.length))));
  }
  return results;
}

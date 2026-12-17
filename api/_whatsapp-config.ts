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

export const DEFAULT_HI_REPLY = `నమస్కారం! 🙏 గాయత్రి వన్ (Gayatri One) కి స్వాగతం!

మీకు ఏది కావాలన్నా ఒక్కసారి గంట కొట్టండి — పూర్తి వివరాలు ఈ 1 నిమిషం వీడియోలో చూడండి:
🎥 ${DEFAULT_VIDEO}

🔗 మా వెబ్‌సైట్ & యాప్ లింక్:
${SITE}

మీకు ఏ సేవ కావాలో ఆ నంబర్ రిప్లై ఇవ్వండి:
1 👉 వెహికల్ డ్రైవర్లు / లారీలు / కార్లు & గూడ్స్ ఆటోలు
2 👉 ఎలక్ట్రీషియన్ / ప్లంబర్ & ఇతర సర్వీసులు
3 👉 పని కావాలి / పని ఇవ్వాలి (Jobs)`;

const MENU_TITLES: Record<MenuChoice, string> = {
  '1': 'వెహికల్ డ్రైవర్లు / లారీలు / కార్లు & గూడ్స్ ఆటోలు',
  '2': 'ఎలక్ట్రీషియన్ / ప్లంబర్ & ఇతర సర్వీసులు',
  '3': 'పని కావాలి / పని ఇవ్వాలి (Jobs)',
};
export type MenuChoice = '1' | '2' | '3';
type Templates = { hiReply?: string; menu?: Partial<Record<MenuChoice, string>>; categories?: Record<string, { template?: string; video?: string }> };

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

export function hiReplyText(templates: Templates) {
  const text = typeof templates.hiReply === 'string' ? templates.hiReply.trim() : '';
  return text || DEFAULT_HI_REPLY;
}

export function menuReplyText(templates: Templates, choice: MenuChoice) {
  const video = httpsUrl(templates.menu?.[choice]) || DEFAULT_VIDEO;
  return `🙏 ${MENU_TITLES[choice]}\n\nపూర్తి వివరాలు ఈ వీడియోలో చూడండి:\n🎥 ${video}\n\n🔗 ${SITE}`;
}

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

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

/**
 * API keys of the 9 bulk SIMs (Admin Settings). Bulk campaigns and the 8 AM alerts use only these, so the
 * Main Promotion SIM (WASENDER_API_KEY) stays free for OTPs, welcome messages and replies. With no bulk SIM
 * saved yet it falls back to the main key so nothing stops.
 */
export async function bulkKeys(db: SupabaseClient): Promise<string[]> {
  const value = await readSetting(db, BULK_SIMS_KEY) as { keys?: unknown } | null;
  const keys = Array.isArray(value?.keys)
    ? [...new Set(value!.keys.filter((key): key is string => typeof key === 'string').map(key => key.trim()).filter(key => key.length >= 10))].slice(0, MAX_BULK_SIMS)
    : [];
  if (keys.length) return keys;
  const main = process.env['WASENDER_API_KEY'];
  return main ? [main] : [];
}

/** Sends one by one, rotating evenly across the given keys (random start so every SIM takes turns first). */
export async function sendAllRotating(keys: string[], mobiles: string[], text: string) {
  const results: { phone: string; ok: boolean; error?: string }[] = [];
  if (!keys.length) return mobiles.map(mobile => ({ phone: `+91${mobile}`, ok: false, error: 'NO_SENDER' }));
  const start = Math.floor(Math.random() * keys.length);
  for (let i = 0; i < mobiles.length; i++) {
    results.push(await sendOne(keys[(start + i) % keys.length]!, mobiles[i]!, text));
    // Each SIM waits for its own turn; with many SIMs the overall pace is faster but each SIM stays slow.
    if (i < mobiles.length - 1) await new Promise(resolve => setTimeout(resolve, Math.max(500, Math.round(SEND_GAP_MS / keys.length))));
  }
  return results;
}

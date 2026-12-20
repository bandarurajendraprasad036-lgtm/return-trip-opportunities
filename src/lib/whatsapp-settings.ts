import { supabase } from '@/integrations/supabase/client';

/** Must stay in step with api/_whatsapp-config.ts and public.saved_contacts. */
export const BULK_SIMS_KEY = 'whatsapp_bulk_sims';
export const TEMPLATES_KEY = 'whatsapp_templates';
export const MAX_BULK_SIMS = 9;

export const CONTACT_CATEGORIES = [
  { key: 'vehicle_drivers', label: 'వెహికల్ డ్రైవర్లు · Vehicle Drivers' },
  { key: 'lorry_owners', label: 'లారీ ఓనర్లు · Lorry Owners' },
  { key: 'car_auto_owners', label: 'కార్ & గూడ్స్ ఆటో ఓనర్లు · Car & Goods Auto Owners' },
  { key: 'want_work', label: 'పని కావాలి · Want Work' },
  { key: 'give_work', label: 'పని ఇస్తాను · Give Work' },
  { key: 'service_providers', label: 'సర్వీస్ ప్రొవైడర్లు · Service Providers' },
  { key: 'businesses', label: 'బిజినెస్‌లు · Businesses' },
] as const;
/** A built-in key, or one the admin added in `contact_categories`. */
export type ContactCategory = typeof CONTACT_CATEGORIES[number]['key'] | (string & {});
export type ContactSource = 'single' | 'paste' | 'picker' | 'vcf' | 'provider';
/** Must stay in step with MENU_TITLES in api/_whatsapp-config.ts. */
export const MENU_CHOICES = [
  { key: '1', label: 'Option 1 · రిటర్న్ వెహికల్స్ / కార్లు & గూడ్స్ ఆటోలు (Return Vehicles)' },
  { key: '2', label: 'Option 2 · లోకల్ గూడ్స్ వెహికల్స్ (Local Goods Vehicles)' },
  { key: '3', label: 'Option 3 · వెహికల్ డ్రైవర్లు & లారీ యజమానులు (Drivers & Lorry Owners)' },
  { key: '4', label: 'Option 4 · పని కావాలి (Want Work / Jobs)' },
  { key: '5', label: 'Option 5 · పని ఇస్తాను (Give Work / Hire)' },
  { key: '6', label: 'Option 6 · సర్వీస్ ప్రొవైడర్లు (ఎలక్ట్రీషియన్ / ప్లంబర్ / మెకానిక్)' },
  { key: '7', label: 'Option 7 · వ్యాపారస్తులు & షాపులు (Businesses & Shops)' },
  { key: '8', label: 'Option 8 · యాప్ ఎలా వాడాలి & పూర్తి వివరాలు (How to Use App - Full Guide)' },
] as const;

/** Must stay in step with SECOND_SIM_KEY in api/_whatsapp-config.ts. */
export const SECOND_SIM_KEY = 'whatsapp_second_sim';
export const MAIN_SIM_PHONE = '7032436036';
export const DEFAULT_SECOND_SIM_PHONE = '7995799088';
export const SECOND_SIM_WEBHOOK_URL = 'https://www.gayatrione.com/api/whatsapp-webhook?sim=2';
export type MenuKey = typeof MENU_CHOICES[number]['key'];

const DEFAULT_MENU_TITLES = [
  'రిటర్న్ వెహికల్స్ / కార్లు & గూడ్స్ ఆటోలు (Up to 70% Discount)',
  'లోకల్ గూడ్స్ వెహికల్స్',
  'వెహికల్ డ్రైవర్లు & లారీ యజమానులు',
  'పని కావాలి (Jobs)',
  'పని ఇస్తాను (Hire)',
  'సర్వీస్ ప్రొవైడర్లు (ఎలక్ట్రీషియన్ / ప్లంబర్ / మెకానిక్)',
  'వ్యాపారస్తులు & షాపులు',
  'యాప్ ఎలా వాడాలి & పూర్తి వివరాలు',
];
const DEFAULT_KEYCAPS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣'];

/** Must stay identical to DEFAULT_HI_REPLY in api/_whatsapp-config.ts (checked by a test): sent when no custom text is saved. */
export const DEFAULT_HI_REPLY = `నమస్కారం! 🙏 గాయత్రి వన్ (Gayatri One) కి స్వాగతం!

${DEFAULT_MENU_TITLES.map((title, i) => `${DEFAULT_KEYCAPS[i]} ${title}`).join('\n')}

👇 మీకు ఏ వివరాలు కావాలి? ఈ పై వాటిలో నంబర్ (1 నుండి 8) టైప్ చేసి పంపండి:`;

export type WhatsAppTemplates = {
  hiReply?: string;
  /** ON: the full Welcome Menu goes below every WhatsApp OTP; OFF: only the code + "reply Hi". */
  otpWithMenu?: boolean;
  menu?: Partial<Record<MenuKey, string>>;
  vehicleGuideVideo?: string;
  categories?: Partial<Record<ContactCategory, { template?: string; video?: string }>>;
};

export function parseJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  try { const parsed = typeof value === 'string' ? JSON.parse(value) : value; return parsed && typeof parsed === 'object' ? parsed as T : fallback; }
  catch { return fallback; }
}

export const isHttpsUrl = (value: string) => !value.trim() || /^https:\/\/\S+$/.test(value.trim());

/** Last 4 characters only, so a saved key is recognisable but never shown in full. */
export const maskKey = (key: string) => key ? `•••• ${key.slice(-4)}` : '';

const CHUNK = 500;

/** Saves numbers under one category (10-digit, numbers already saved are skipped); returns totals or null. */
/**
 * Admin bulk add into the village directory: every number under the chosen village (+ district), category and
 * profession, so searching that village lists them at once. Numbers already listed there are counted as duplicates.
 */
export async function saveDirectoryContacts(rows: { phone: string; name: string }[], place: { town: string; district: string }, category: ContactCategory, profession: string) {
  const totals = { saved: 0, duplicates: 0, invalid: 0 };
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { data, error } = await supabase.rpc('admin_save_directory_contacts', {
      _rows: rows.slice(i, i + CHUNK), _town: place.town, _district: place.district, _category: category, _profession: profession,
    });
    if (error) return { error: error.message };
    const result = data as { saved?: number; duplicates?: number; invalid?: number } | null;
    totals.saved += result?.saved ?? 0; totals.duplicates += result?.duplicates ?? 0; totals.invalid += result?.invalid ?? 0;
  }
  return totals;
}

export async function saveCategoryContacts(phones: string[], category: ContactCategory, source: ContactSource) {
  const totals = { saved: 0, duplicates: 0, invalid: 0 };
  for (let i = 0; i < phones.length; i += CHUNK) {
    const { data, error } = await supabase.rpc('save_contacts', { _phones: phones.slice(i, i + CHUNK), _category: category, _source: source });
    if (error) return null;
    const result = data as { saved?: number; duplicates?: number; invalid?: number } | null;
    totals.saved += result?.saved ?? 0; totals.duplicates += result?.duplicates ?? 0; totals.invalid += result?.invalid ?? 0;
  }
  return totals;
}

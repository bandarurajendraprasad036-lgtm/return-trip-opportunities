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
export type ContactCategory = typeof CONTACT_CATEGORIES[number]['key'];
export type ContactSource = 'single' | 'paste' | 'picker' | 'vcf' | 'provider';
/** Must stay in step with MENU_TITLES in api/_whatsapp-config.ts. */
export const MENU_CHOICES = [
  { key: '1', label: 'Video 1 · లోకల్ గూడ్స్ వెహికల్ కావాలా?' },
  { key: '2', label: 'Video 2 · రిటర్న్ గూడ్స్ వెహికల్ బుక్ చేసుకోవాలా?' },
  { key: '3', label: 'Video 3 · రిటర్న్ గూడ్స్ వెహికల్ పోస్ట్ చేయాలా?' },
  { key: '4', label: 'Video 4 · లోకల్ కార్లు (Local Cars) కావాలా?' },
  { key: '5', label: 'Video 5 · మీకు జాబ్ (పని) కావాలా?' },
  { key: '6', label: 'Video 6 · మీరు జాబ్ (పని) ఇస్తారా?' },
  { key: '7', label: 'Video 7 · మీరు సర్వీస్ ప్రొవైడర్ నా?' },
  { key: '8', label: 'Video 8 · మీకు సర్వీస్ ప్రొవైడర్ కావాలా?' },
] as const;
export type MenuKey = typeof MENU_CHOICES[number]['key'];

export type WhatsAppTemplates = {
  hiReply?: string;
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

import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { CONTACT_CATEGORIES } from '@/lib/whatsapp-settings';

export type ContactKind = 'service' | 'vehicle';
export type ContactCategoryRow = {
  key: string; te: string; en: string; kind: ContactKind; builtin: boolean; visible: boolean; sort_order: number; label: string; fromDatabase: boolean;
};
export const CONTACT_CATEGORIES_QUERY = ['contact-categories'] as const;
export const CONTACT_KIND_LABELS: Record<ContactKind, string> = {
  service: 'పని / సర్వీస్ నంబర్లు · Service',
  vehicle: 'వాహనాల నంబర్లు · Vehicle',
};

const label = (te: string, en: string) => (en && en !== te ? `${te} · ${en}` : te);
const VEHICLE_KEYS = new Set(['vehicle_drivers', 'lorry_owners', 'car_auto_owners']);

export const FALLBACK_CONTACT_CATEGORIES: ContactCategoryRow[] = CONTACT_CATEGORIES.map((item, index) => {
  const [te = item.label, en = ''] = item.label.split(' · ');
  return { key: item.key, te, en, kind: VEHICLE_KEYS.has(item.key) ? 'vehicle' : 'service', builtin: true, visible: true, sort_order: index * 10, label: item.label, fromDatabase: false };
});

/** Category list the admin manages (Supabase `contact_categories`), hidden ones included; built-in list until it loads. */
export function useContactCategories() {
  return useQuery({
    queryKey: CONTACT_CATEGORIES_QUERY,
    staleTime: 60_000,
    placeholderData: FALLBACK_CONTACT_CATEGORIES,
    queryFn: async (): Promise<ContactCategoryRow[]> => {
      const { data, error } = await supabase.from('contact_categories').select('key,label_te,label_en,kind,builtin,visible,sort_order').order('sort_order').order('created_at');
      if (error) throw error;
      if (!data.length) return FALLBACK_CONTACT_CATEGORIES;
      return data.map(row => ({
        key: row.key, te: row.label_te, en: row.label_en, kind: row.kind === 'vehicle' ? 'vehicle' : 'service',
        builtin: row.builtin, visible: row.visible, sort_order: row.sort_order, label: label(row.label_te, row.label_en), fromDatabase: true,
      }));
    },
  });
}

/** Categories shown in the dropdowns. */
export function useVisibleContactCategories() {
  const rows = useContactCategories().data ?? FALLBACK_CONTACT_CATEGORIES;
  return rows.filter(row => row.visible);
}

/** The key a category dropdown really shows: a chosen key that was hidden or deleted falls back to the first one. */
export const shownContactCategory = (chosen: string, list: readonly ContactCategoryRow[]) =>
  list.some(item => item.key === chosen) ? chosen : (list[0]?.key ?? chosen);

/** A new key from the English (or Telugu) name; stable, lowercase, and unique enough to not collide. */
export const newContactCategoryKey = (en: string) => {
  const base = en.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30);
  return `${base.length >= 2 ? base : 'cat'}_${Math.random().toString(36).slice(2, 7)}`;
};

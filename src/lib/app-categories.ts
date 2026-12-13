import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { safeLocal } from '@/lib/safe-storage';

export type CategoryKind = 'goods' | 'returns' | 'cars' | 'service';
export type BuiltinCategoryKey = 'goods' | 'returns' | 'cars' | 'service-providers';
export type AppCategory = {
  id: string; parent_id: string | null; kind: CategoryKind; builtin_key: BuiltinCategoryKey | null;
  name_te: string; name_en: string; icon: string; sort_order: number; visible: boolean;
};

export const CATEGORY_KIND_LABELS: Record<CategoryKind, string> = {
  goods: 'లోకల్ సరకు వాహనం బెల్ · Local goods bell',
  returns: 'రిటర్న్ వాహనం బెల్ · Return vehicle bell',
  cars: 'కార్ బెల్ · Car bell',
  service: 'సర్వీస్ బెల్ · Service bell',
};

export const APP_CATEGORIES_QUERY = ['app-categories'] as const;
const CACHE_KEY = 'gayatri-app-categories';
const COLUMNS = 'id,parent_id,kind,builtin_key,name_te,name_en,icon,sort_order,visible';

// One live channel shared by every component that lists categories. Supabase returns the same channel for the same
// name, and adding a listener to an already-subscribed channel throws, which crashed pages using the hook twice.
const listeners = new Set<() => void>();
let channel: ReturnType<typeof supabase.channel> | null = null;
function watchCategories(listener: () => void) {
  listeners.add(listener);
  if (!channel) {
    try {
      channel = supabase.channel('app-categories')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'app_categories' }, () => { listeners.forEach(notify => notify()); })
        .subscribe();
    } catch {
      channel = null; // Live updates are optional; the list still loads and refreshes on its own.
    }
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && channel) {
      const closing = channel;
      channel = null;
      void supabase.removeChannel(closing).catch(() => {});
    }
  };
}

const readCache = (): AppCategory[] | undefined => {
  try { const raw = safeLocal.getItem(CACHE_KEY); return raw ? JSON.parse(raw) as AppCategory[] : undefined; } catch { return undefined; }
};

/**
 * Every main category and sub-category from Supabase `app_categories`, refreshed live when the admin changes one.
 * The last good list is kept on the device so pages still show categories when offline.
 */
export function useAppCategories() {
  const qc = useQueryClient();
  useEffect(() => watchCategories(() => { void qc.invalidateQueries({ queryKey: APP_CATEGORIES_QUERY }); }), [qc]);
  return useQuery({
    queryKey: APP_CATEGORIES_QUERY,
    queryFn: async (): Promise<AppCategory[]> => {
      const { data, error } = await supabase.from('app_categories').select(COLUMNS).order('sort_order').order('created_at');
      if (error) { const cached = readCache(); if (cached) return cached; throw error; }
      const rows = data as AppCategory[];
      try { safeLocal.setItem(CACHE_KEY, JSON.stringify(rows)); } catch { /* storage blocked */ }
      return rows;
    },
    initialData: () => (typeof window === 'undefined' ? undefined : readCache()),
    initialDataUpdatedAt: 0,
    staleTime: 5 * 60_000,
  });
}

export const categoryLabel = (row: Pick<AppCategory, 'name_te' | 'name_en'>) => (row.name_en ? `${row.name_te} · ${row.name_en}` : row.name_te);
/** The value a sub-category sends to the existing bells (services match providers by their English key). */
export const categoryBellValue = (row: AppCategory) => (row.kind === 'service' ? (row.name_en || row.name_te).toLowerCase() : categoryLabel(row));

export const mainCategories = (rows: readonly AppCategory[]) => rows.filter(row => !row.parent_id);
export const subCategories = (rows: readonly AppCategory[], mainId: string | undefined) =>
  mainId ? rows.filter(row => row.parent_id === mainId) : [];
export const builtinMain = (rows: readonly AppCategory[], key: BuiltinCategoryKey) => rows.find(row => row.builtin_key === key);
/** Visible sub-categories of a built-in main category; empty when the admin hid that main category. */
export const builtinSubs = (rows: readonly AppCategory[], key: BuiltinCategoryKey) => {
  const main = builtinMain(rows, key);
  return main?.visible ? subCategories(rows, main.id).filter(row => row.visible) : [];
};

import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { AWARD_CATEGORIES } from '@/lib/awards';

export type AwardCategoryRow = { key: string; label: string; note?: string | null; prize_enabled?: boolean; prize_text?: string | null };

/** Prize text to show for a category: only while its admin switch is ON. */
export const categoryPrize = (row: AwardCategoryRow) => (row.prize_enabled && row.prize_text?.trim()) || null;

/** Categories the admin manages; the 12 starting ones are shown until the list loads. */
export function useAwardCategories() {
  return useQuery({
    queryKey: ['award-categories'],
    placeholderData: AWARD_CATEGORIES.map(c => ({ key: c.key, label: c.label, note: 'note' in c ? c.note : null })) as AwardCategoryRow[],
    queryFn: async () => {
      const { data, error } = await supabase.from('award_categories').select('key,label,note,prize_enabled,prize_text').eq('active', true).order('sort');
      if (error) throw error;
      return data as AwardCategoryRow[];
    },
  });
}

export function categoryLabel(rows: AwardCategoryRow[] | undefined, key: string, profession?: string | null) {
  const label = rows?.find(c => c.key === key)?.label ?? AWARD_CATEGORIES.find(c => c.key === key)?.label ?? key;
  return key === 'other' && profession ? `${label} · ${profession}` : label;
}

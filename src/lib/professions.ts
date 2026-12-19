import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { INVITE_PROFESSIONS } from '@/lib/invites';

export type Profession = { id?: string; te: string; en: string; sort_order: number; label: string };
export const PROFESSIONS_QUERY = ['directory-professions'] as const;

const label = (te: string, en: string) => (en && en !== te ? `${te} · ${en}` : te);

export const FALLBACK_PROFESSIONS: Profession[] = INVITE_PROFESSIONS.map((item, index) => {
  const [te = item, en = ''] = item.split(' · ');
  return { te, en, sort_order: index * 10, label: item };
});

/** Profession list the admin manages (Supabase `directory_professions`); built-in list until it loads or if empty. */
export function useProfessions() {
  return useQuery({
    queryKey: PROFESSIONS_QUERY,
    staleTime: 60_000,
    placeholderData: FALLBACK_PROFESSIONS,
    queryFn: async (): Promise<Profession[]> => {
      const { data, error } = await supabase.from('directory_professions').select('id,name_te,name_en,sort_order').order('sort_order').order('created_at');
      if (error) throw error;
      if (!data.length) return FALLBACK_PROFESSIONS;
      return data.map(row => ({ id: row.id, te: row.name_te, en: row.name_en, sort_order: row.sort_order, label: label(row.name_te, row.name_en) }));
    },
  });
}

/** The value a profession dropdown really shows: a chosen value that left the list falls back to the first entry. */
export const shownProfession = (chosen: string, list: readonly Profession[]) =>
  chosen === 'other' || list.some(item => item.label === chosen) ? chosen : (list[0]?.label ?? 'other');

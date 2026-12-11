import { useQuery } from '@tanstack/react-query';
import { mergeList, type AdminListName, type AdminLists } from '@/lib/admin-lists-schema';

export const ADMIN_LISTS_QUERY = ['admin-lists'] as const;

export function useAdminLists() {
  return useQuery({
    queryKey: ADMIN_LISTS_QUERY,
    queryFn: async (): Promise<AdminLists> => {
      const { getAdminLists } = await import('@/lib/admin-lists.functions');
      return getAdminLists();
    },
    staleTime: 5 * 60_000,
  });
}

/** Code defaults with the admin's additions and deletions applied. */
export function useAdminList(name: AdminListName, defaults: readonly string[]) {
  const { data } = useAdminLists();
  return mergeList(defaults, data?.[name]);
}

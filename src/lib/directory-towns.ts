import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type DirectoryTown = { town: string; district: string; listings: number };

/** Every village / area that has directory listings, including custom names the admin typed. */
export function useDirectoryTowns() {
  return useQuery({
    queryKey: ['directory-towns'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('directory_towns');
      if (error) throw error;
      return (data ?? []) as DirectoryTown[];
    },
  });
}

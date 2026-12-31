import { useQuery, type QueryClient } from '@tanstack/react-query';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

// The rashi share RPCs are newer than the generated types.
const db = supabase as unknown as SupabaseClient;

export const RASHI_SHARE_COUNT_QUERY = ['rashi-share-count'] as const;
export const RASHI_SHARE_COUNTER_KEY = 'rashi_share_counter';

/** Only the total number of shares (never names or numbers); null when the admin switched the counter OFF. */
export function useRashiShareCount() {
  return useQuery({
    queryKey: RASHI_SHARE_COUNT_QUERY,
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await db.rpc('rashi_share_count');
      if (error) throw error;
      return data === null || data === undefined ? null : Number(data);
    },
  });
}

/** Logs one share (never blocks the WhatsApp share) and refreshes the live count. */
export function recordRashiShare(qc: QueryClient, rashi: number) {
  void db.rpc('record_rashi_share', { _rashi: rashi }).then(
    ({ error }) => { if (error) console.warn('rashi share not counted', error.message); void qc.invalidateQueries({ queryKey: RASHI_SHARE_COUNT_QUERY }); },
    () => {},
  );
}

export const rashiShareBadgeText = (count: number) => `🔥 ఇప్పటివరకు ${count.toLocaleString('en-IN')} మంది తమ 2027 రాశి ఫలాలను షేర్ చేశారు!`;

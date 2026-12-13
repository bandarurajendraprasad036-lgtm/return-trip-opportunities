import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { safeLocal } from '@/lib/safe-storage';

const cacheKey = (key: string) => `gayatri-setting:${key}`;

function readCache(key: string): string | null {
  try { return safeLocal.getItem(cacheKey(key)); } catch { return null; }
}
function writeCache(key: string, value: string) {
  try { safeLocal.setItem(cacheKey(key), value); } catch { /* storage full or blocked */ }
}

function parse<T>(schema: z.ZodType<T>, raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    const result = schema.safeParse(JSON.parse(raw));
    return result.success ? result.data : fallback;
  } catch { return fallback; }
}

export const settingQueryKey = (key: string) => ['app-setting', key] as const;

/**
 * An admin-editable JSON setting from Supabase `app_settings`. The last good copy is kept on the device, so the
 * page still shows it when the network or Supabase is unavailable; Supabase stays the source of truth.
 */
export function useJsonSetting<T>(key: string, schema: z.ZodType<T>, fallback: T) {
  return useQuery({
    queryKey: settingQueryKey(key),
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', key).maybeSingle();
      if (error) return parse(schema, readCache(key), fallback);
      if (data?.value) writeCache(key, data.value);
      return parse(schema, data?.value, fallback);
    },
    // The device copy shows instantly and is treated as stale, so Supabase is asked straight away.
    initialData: (): T => parse(schema, typeof window === 'undefined' ? null : readCache(key), fallback),
    initialDataUpdatedAt: 0,
    staleTime: 60_000,
  });
}

/** Admin save for a JSON setting; the database policy only lets the admin write. */
export function useSaveJsonSetting<T>(key: string, schema: z.ZodType<T>) {
  const qc = useQueryClient();
  return async (value: T) => {
    const checked = schema.parse(value);
    const raw = JSON.stringify(checked);
    const { error } = await supabase.from('app_settings').upsert({ key, value: raw, updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (error) throw error;
    writeCache(key, raw);
    qc.setQueryData(settingQueryKey(key), checked);
  };
}

export const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

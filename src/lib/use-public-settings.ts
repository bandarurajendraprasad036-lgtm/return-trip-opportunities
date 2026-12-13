import { useQuery } from '@tanstack/react-query';
import { DEFAULT_LOGIN_CONFIG } from '@/lib/login-config';
import { getPublicSettings, type PublicSettings } from '@/lib/public-settings.functions';
import { safeLocal } from '@/lib/safe-storage';

const CACHE_KEY = 'gayatri-public-settings';
export const PUBLIC_SETTINGS_QUERY = ['public-settings'] as const;

function cached(): PublicSettings | undefined {
  try {
    const value = JSON.parse(safeLocal.getItem(CACHE_KEY) ?? 'null') as PublicSettings | null;
    return value && Array.isArray(value.videos) && value.login ? value : undefined;
  } catch { return undefined; }
}

export function cachePublicSettings(settings: PublicSettings) {
  safeLocal.setItem(CACHE_KEY, JSON.stringify(settings));
}

/** Videos and login switches; the last copy on this device is used while offline or if the server read fails. */
export function usePublicSettings() {
  return useQuery({
    queryKey: PUBLIC_SETTINGS_QUERY,
    queryFn: async () => {
      try {
        const settings = await getPublicSettings();
        cachePublicSettings(settings);
        return settings;
      } catch (error) {
        const fallback = cached();
        if (fallback) return fallback;
        throw error;
      }
    },
    staleTime: 60_000,
    placeholderData: cached,
  });
}

export function useLoginConfig() {
  return usePublicSettings().data?.login ?? DEFAULT_LOGIN_CONFIG;
}

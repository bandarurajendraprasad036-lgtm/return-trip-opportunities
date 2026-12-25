import { useQuery } from '@tanstack/react-query';
import { DEFAULT_LOGIN_CONFIG } from '@/lib/login-config';
import { getPublicSettings, type PublicSettings } from '@/lib/public-settings.functions';
import { safeLocal } from '@/lib/safe-storage';
import type { CompetitionPart } from '@/lib/competition';
import { DEFAULT_HOME_SCOREBOARD } from '@/lib/home-scoreboard';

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
export function usePublicSettings(refetchInterval?: number) {
  return useQuery({
    refetchInterval: refetchInterval ?? false,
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

/**
 * Admin master switch for bulk contact picking. Rechecked every 30 seconds (and on focus), so switching it off
 * hides the contact picker on every phone almost immediately. Off while unknown.
 */
export function useBulkContactsEnabled() {
  return usePublicSettings(30_000).data?.bulkContacts === true;
}

/**
 * Admin's competition ON/OFF (awards, voting, vote popup, reels battle). ON unless the admin switched it OFF;
 * with a part, that part also needs its own switch ON.
 */
export function useCompetitionEnabled(part?: CompetitionPart) {
  const data = usePublicSettings(60_000).data;
  if (data?.competition === false) return false;
  return part ? data?.competitionParts?.[part] !== false : true;
}

/** Admin's Razorpay ON/OFF. ON unless the admin switched it OFF. */
export function useRazorpayEnabled() {
  return usePublicSettings(60_000).data?.razorpay !== false;
}

/** Admin's home scoreboard (ON/OFF, title, one line). Rechecked every minute. */
export function useHomeScoreboard() {
  return usePublicSettings(60_000).data?.scoreboard ?? DEFAULT_HOME_SCOREBOARD;
}

export function useLoginConfig() {
  return usePublicSettings().data?.login ?? DEFAULT_LOGIN_CONFIG;
}

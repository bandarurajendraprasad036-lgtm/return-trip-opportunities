import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';

export const HOME_SETTINGS_KEY = 'home_controls';

/**
 * Home Sections Master ON/OFF. The home shows only the bell, the voice search, the quick buttons and the two
 * videos by default; every other block stays hidden until the admin switches it ON. Saved inside `home_controls`
 * because that is the settings row guests can read.
 */
export const homeSectionsSchema = z.object({
  welcomeCards: z.boolean().default(false),
  jobsOffer: z.boolean().default(false),
  areaBox: z.boolean().default(false),
  pioneerBox: z.boolean().default(false),
  helpVideo: z.boolean().default(false),
  routeSearch: z.boolean().default(false),
  customCategories: z.boolean().default(false),
  guestCategories: z.boolean().default(false),
  setupGuide: z.boolean().default(false),
  scoreboard: z.boolean().default(false),
  bellActions: z.boolean().default(false),
  foundingOffer: z.boolean().default(false),
  reels: z.boolean().default(false),
  announcements: z.boolean().default(false),
  getStarted: z.boolean().default(false),
  video1: z.boolean().default(true),
  video2: z.boolean().default(true),
});
export type HomeSections = z.infer<typeof homeSectionsSchema>;

export const HOME_SECTION_LABELS: { key: keyof HomeSections; label: string }[] = [
  { key: 'welcomeCards', label: 'మన ఊరు / లొకేషన్ చేంజ్ చేసుకోండి కార్డులు' },
  { key: 'jobsOffer', label: 'షాపు & కంపెనీ యజమానులకు సువర్ణావకాశం (జాబ్ యాడ్)' },
  { key: 'areaBox', label: 'మా సర్వీసు ఇతర ప్రాంతాల్లో… ఏరియా బాక్స్' },
  { key: 'pioneerBox', label: 'అందుబాటులో ఉన్నవారు / 10 స్థానాలు మిగిలి ఉన్నాయి' },
  { key: 'helpVideo', label: 'మీకు ఏది కావాలి అన్న ఇది టచ్ చేయండి' },
  { key: 'routeSearch', label: 'నుండి / వరకు / వెతకండి రూట్ సెర్చ్' },
  { key: 'customCategories', label: 'అదనపు కేటగిరీల గ్రిడ్' },
  { key: 'guestCategories', label: 'గెస్ట్ కేటగిరీ బటన్లు (వాహనాలు, ఉద్యోగాలు…)' },
  { key: 'setupGuide', label: 'సెటప్ గైడ్' },
  { key: 'scoreboard', label: 'స్కోర్‌బోర్డ్ లైన్' },
  { key: 'bellActions', label: 'గంట కొట్టండి / యాప్ ఇన్‌స్టాల్ బటన్లు (సెర్చ్ కింద)' },
  { key: 'foundingOffer', label: 'ఫౌండింగ్ ఆఫర్ బ్యానర్ (గెస్ట్‌లకు)' },
  { key: 'reels', label: 'రీల్స్' },
  { key: 'announcements', label: 'హోమ్ ప్రకటనలు' },
  { key: 'getStarted', label: 'ప్రారంభించండి / Open app బటన్లు' },
  { key: 'video1', label: 'YouTube వీడియో 1' },
  { key: 'video2', label: 'YouTube వీడియో 2' },
];

export const homeSettingsSchema = z.object({
  sections: homeSectionsSchema.default({}),
  fromLocation: z.string().trim().max(80).default(''),
  toLocation: z.string().trim().max(80).default(''),
  showAdminChat: z.boolean().default(true),
  showLocation: z.boolean().default(true),
  showVehicles: z.boolean().default(true),
  showJobs: z.boolean().default(true),
  showServices: z.boolean().default(true),
  showSharing: z.boolean().default(true),
  /**
   * The 8 older big home boxes (local / return goods vehicles, cars, bell rings, work wanted / offered,
   * service providers). Hidden by default for a clean home; the quick-tap pills under the search bar replace them.
   */
  showOldBoxes: z.boolean().default(false),
  /** The voice avatar (గాయత్రి అక్క) under the home bell. OFF by default; the code stays for when the admin turns it ON. */
  showVoiceAvatar: z.boolean().default(false),
});
export type HomeSettings = z.infer<typeof homeSettingsSchema>;
export const DEFAULT_HOME_SETTINGS: HomeSettings = homeSettingsSchema.parse({});

export function parseHomeSettings(value: string | null | undefined): HomeSettings {
  if (!value) return DEFAULT_HOME_SETTINGS;
  try {
    const parsed = homeSettingsSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : DEFAULT_HOME_SETTINGS;
  } catch {
    return DEFAULT_HOME_SETTINGS;
  }
}

export function useHomeSettings() {
  return useQuery({
    queryKey: ['home-settings'],
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', HOME_SETTINGS_KEY).maybeSingle();
      if (error) throw error;
      return parseHomeSettings(data?.value);
    },
  });
}

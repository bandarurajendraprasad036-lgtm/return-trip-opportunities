import { createServerFn } from '@tanstack/react-start';
import { parseManagedVideos, YOUTUBE_VIDEOS_KEY, type ManagedVideo } from '@/lib/about-videos';
import { LOGIN_CONFIG_KEY, parseLoginConfig, type LoginConfig } from '@/lib/login-config';
import { HELP_VIDEO_KEY, parseHelpVideo } from '@/lib/help-video';
import { VEHICLE_OWNERS_VIDEO_KEY } from '@/lib/vehicle-owners-video';
import { BULK_CONTACTS_KEY, parseBulkContacts } from '@/lib/bulk-contacts';

import { COMPETITION_KEY, competitionVisibility, parseCompetition, type CompetitionPart } from '@/lib/competition';
import { RAZORPAY_KEY, parseRazorpay } from '@/lib/razorpay-setting';
import { HOME_SCOREBOARD_KEY, parseHomeScoreboard, type HomeScoreboard } from '@/lib/home-scoreboard';

export type PublicSettings = { videos: ManagedVideo[]; login: LoginConfig; helpVideo: string; vehicleOwnersVideo?: string; bulkContacts?: boolean; competition?: boolean; competitionParts?: Record<CompetitionPart, boolean>; razorpay?: boolean; scoreboard?: HomeScoreboard };

/**
 * Public read of the admin's videos and login switches. app_settings only lets admins read new keys, so this
 * trusted server read returns just these validated values (visible videos only) to every visitor.
 */
export const getPublicSettings = createServerFn({ method: 'GET' }).handler(async (): Promise<PublicSettings> => {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin.from('app_settings').select('key, value').in('key', [YOUTUBE_VIDEOS_KEY, LOGIN_CONFIG_KEY, HELP_VIDEO_KEY, VEHICLE_OWNERS_VIDEO_KEY, BULK_CONTACTS_KEY, COMPETITION_KEY, RAZORPAY_KEY, HOME_SCOREBOARD_KEY]);
  if (error) throw new Error('SETTINGS_UNAVAILABLE');
  const value = (key: string) => data.find(row => row.key === key)?.value;
  return {
    videos: parseManagedVideos(value(YOUTUBE_VIDEOS_KEY)).filter(video => video.visible),
    login: parseLoginConfig(value(LOGIN_CONFIG_KEY)),
    helpVideo: parseHelpVideo(value(HELP_VIDEO_KEY)),
    vehicleOwnersVideo: parseHelpVideo(value(VEHICLE_OWNERS_VIDEO_KEY)),
    bulkContacts: parseBulkContacts(value(BULK_CONTACTS_KEY)),
    competition: parseCompetition(value(COMPETITION_KEY)),
    competitionParts: competitionVisibility(value(COMPETITION_KEY)),
    razorpay: parseRazorpay(value(RAZORPAY_KEY)),
    scoreboard: parseHomeScoreboard(value(HOME_SCOREBOARD_KEY)),
  };
});

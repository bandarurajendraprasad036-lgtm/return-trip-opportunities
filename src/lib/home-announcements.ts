import { z } from 'zod';

export const HOME_ANNOUNCEMENTS_KEY = 'home_announcements';

export const announcementSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().max(120),
  body: z.string().trim().max(2000),
  visible: z.boolean(),
});
export const announcementsSchema = z.array(announcementSchema).max(30);
export type Announcement = z.infer<typeof announcementSchema>;

export const DEFAULT_ANNOUNCEMENTS: Announcement[] = [{
  id: 'weekly-winners',
  title: '🏆 వారపు విజేతలు · Weekly Winners',
  body: 'ప్రతి ఆదివారం రాత్రి వారపు విజేతలను, టాప్ 100 జాబితాను ప్రకటిస్తాం. ఎక్కువ మంది నిజమైన సభ్యులను చేర్చి, మీకు నచ్చిన విజేతకు ఓటు వేయండి.',
  visible: true,
}];

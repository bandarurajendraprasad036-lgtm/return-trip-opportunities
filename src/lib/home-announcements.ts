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

// The old weekly winners / Top 100 card was removed; the admin adds any announcement from the panel.
export const DEFAULT_ANNOUNCEMENTS: Announcement[] = [];

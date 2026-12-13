import { Megaphone } from 'lucide-react';
import { useJsonSetting } from '@/lib/app-setting';
import { announcementsSchema, DEFAULT_ANNOUNCEMENTS, HOME_ANNOUNCEMENTS_KEY } from '@/lib/home-announcements';

/** The admin's home and competition announcements; only cards switched to "show" appear. */
export function HomeAnnouncements() {
  const { data = DEFAULT_ANNOUNCEMENTS } = useJsonSetting(HOME_ANNOUNCEMENTS_KEY, announcementsSchema, DEFAULT_ANNOUNCEMENTS);
  const shown = data.filter(item => item.visible && (item.title || item.body));
  if (!shown.length) return null;
  return <section aria-labelledby="home-announcements-title" className="flex flex-col gap-3 py-3">
    <h2 id="home-announcements-title" className="flex items-center gap-2 text-xl font-bold text-gold">
      <Megaphone className="size-5" aria-hidden="true" />ప్రకటనలు · Announcements
    </h2>
    {shown.map(item => <article key={item.id} className="flex flex-col gap-1 rounded-xl border border-gold/50 bg-card p-4 text-card-foreground">
      {item.title && <h3 className="text-lg font-bold text-gold text-balance">{item.title}</h3>}
      {item.body && <p className="whitespace-pre-line text-base leading-relaxed text-pretty">{item.body}</p>}
    </article>)}
  </section>;
}

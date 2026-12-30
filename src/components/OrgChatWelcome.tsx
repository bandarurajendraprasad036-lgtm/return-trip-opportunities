import { Link } from '@tanstack/react-router';
import { PlayCircle } from 'lucide-react';
import { usePublicSettings } from '@/lib/use-public-settings';
import { youtubeEmbed } from '@/lib/about-videos';
import { DEFAULT_HELP_VIDEO } from '@/lib/help-video';

const MAX_WELCOME_VIDEOS = 2;

const LINKS = [
  { to: '/services', label: 'సేవలు · ప్లంబర్, ఎలక్ట్రీషియన్…' },
  { to: '/vehicles', label: 'రిటర్న్ వాహనాలు బుక్ చేయండి' },
  { to: '/biodata', label: 'బయోడేటా / రెజ్యూమ్ తయారీ' },
  { to: '/subscribe', label: 'మెంబర్‌షిప్ ప్లాన్లు' },
  { to: '/about', label: 'మా గురించి & అన్ని వీడియోలు' },
] as const;

/**
 * Shown at the top of "మా సంస్థతో చాట్ చేయండి" as soon as it opens: who we are, the important links and the
 * admin's first intro videos (app_settings `youtube_videos`), all inside the app; nothing goes through WhatsApp.
 */
export function OrgChatWelcome({ onNavigate }: { onNavigate: () => void }) {
  const settings = usePublicSettings();
  const helpVideo = settings.data?.helpVideo || DEFAULT_HELP_VIDEO;
  const visible = (settings.data?.videos ?? []).flatMap(video => {
    const embed = youtubeEmbed(video.url);
    return embed ? [{ id: video.id, title: video.titleTe || video.titleEn, embed }] : [];
  }).slice(0, MAX_WELCOME_VIDEOS);
  // While the admin has no visible intro video, the "how to use the app" video is played here instead.
  const helpEmbed = youtubeEmbed(helpVideo);
  const videos = visible.length || !helpEmbed ? visible : [{ id: 'help', title: 'యాప్ ఎలా వాడాలి', embed: helpEmbed }];

  return <section aria-labelledby="org-welcome-title" className="flex flex-col gap-3 rounded-2xl bg-muted p-3 text-foreground">
    <h3 id="org-welcome-title" className="text-pretty text-base font-extrabold leading-snug">నమస్కారం! గాయత్రి వన్ కి స్వాగతం</h3>
    <p className="text-pretty text-sm leading-relaxed">
      మాది మంచిర్యాల (తెలంగాణ), కానీ గాయత్రి వన్ సేవలు అన్ని ఊర్లలో పనిచేస్తాయి: 70% వరకు తక్కువ ధరలో రిటర్న్ వాహనాలు,
      మీ ఊరి సర్వీస్ ప్రొవైడర్లు, ఉద్యోగాలు, ఉచిత 2027 రాశి ఫలాలు, AI జాతకం, బయోడేటా. మీ డౌట్ కింద టైప్ చేయండి, వెంటనే జవాబు వస్తుంది.
    </p>
    <nav aria-label="ముఖ్యమైన లింక్స్" className="flex flex-col gap-1">
      <p className="text-sm font-bold">ముఖ్యమైన లింక్స్</p>
      <ul className="flex flex-wrap gap-2">
        {LINKS.map(link => <li key={link.to}>
          <Link to={link.to} onClick={onNavigate} className="inline-flex min-h-10 items-center rounded-full border bg-card px-3 text-sm font-bold underline-offset-2 hover:underline">{link.label}</Link>
        </li>)}
      </ul>
    </nav>
    <div className="flex flex-col gap-2">
      <p className="text-sm font-bold">పరిచయ వీడియోలు</p>
      {videos.map(video => {
        const title = video.title || 'గాయత్రి వన్ వీడియో';
        return <iframe key={video.id} loading="lazy" className="aspect-video w-full rounded-lg border-0" src={video.embed} title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />;
      })}
      <a href={helpVideo} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 text-sm font-bold underline underline-offset-2">
        <PlayCircle className="size-5 shrink-0" aria-hidden="true" />యాప్ ఎలా వాడాలి (వీడియో)<span className="sr-only"> (YouTube కొత్త ట్యాబ్‌లో)</span>
      </a>
    </div>
  </section>;
}

import { Button } from '@/components/ui/button';
import { youtubeEmbed } from '@/lib/about-videos';
import { usePublicSettings } from '@/lib/use-public-settings';

/**
 * The admin's visible Gayatri One YouTube videos, playable in place. `show` (home page) keeps only those
 * positions switched ON, e.g. [true, false] = first video only.
 */
export function AboutVideos({ show }: { show?: boolean[] }) {
  const settings = usePublicSettings();
  if (settings.isPending) return <p role="status">వీడియోలు వస్తున్నాయి…</p>;
  if (settings.isError || !settings.data) return <div role="alert" className="flex flex-col gap-2">
    <p>వీడియోలు రాలేదు.</p>
    <Button variant="outline" className="min-h-11" onClick={() => void settings.refetch()}>మళ్లీ ప్రయత్నించండి</Button>
  </div>;
  const videos = show ? settings.data.videos.filter((_, index) => show[index] === true) : settings.data.videos;
  if (!videos.length) return <p className="text-muted-foreground">ఇంకా వీడియోలు పెట్టలేదు · No videos yet.</p>;
  return <section aria-label="గాయత్రి వన్ వీడియోలు · Gayatri One videos" className="flex flex-col gap-5">
    {videos.map(video => {
      const embed = youtubeEmbed(video.url);
      if (!embed) return null;
      const title = video.titleTe || video.titleEn || 'గాయత్రి వన్ వీడియో';
      return <article key={video.id} className="flex flex-col gap-2">
        <div translate="no">
          <h3 className="text-pretty text-lg font-bold leading-snug">{title}</h3>
          {video.titleEn && video.titleTe && <p className="text-sm text-muted-foreground">{video.titleEn}</p>}
        </div>
        <iframe loading="lazy" className="aspect-video w-full rounded-lg border-0" src={embed} title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
      </article>;
    })}
  </section>;
}

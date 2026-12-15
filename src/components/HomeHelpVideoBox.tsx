import { PlayCircle } from 'lucide-react';
import { usePublicSettings } from '@/lib/use-public-settings';

/** Home: opens the admin's "how to post" YouTube video. Hidden until the admin saves a link. */
export function HomeHelpVideoBox() {
  const link = usePublicSettings().data?.helpVideo ?? '';
  if (!link) return null;
  return <a href={link} target="_blank" rel="noopener noreferrer"
    className="mx-auto my-2 flex min-h-14 w-full items-center justify-center gap-2 rounded-lg border-2 border-primary bg-card px-3 py-2 text-center text-base font-bold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
    <PlayCircle className="size-6 shrink-0 text-primary" aria-hidden="true" />
    <span className="text-balance">మీకు ఏది కావాలి అన్న ఇది టచ్ చేయండి</span>
    <span className="sr-only">(YouTube వీడియో కొత్త ట్యాబ్‌లో తెరుచుకుంటుంది)</span>
  </a>;
}

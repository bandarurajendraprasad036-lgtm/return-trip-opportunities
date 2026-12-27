import { Link, createFileRoute, notFound } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { z } from 'zod';
import { AppShell } from '@/components/AppShell';
import { LiveTrackPanel } from '@/components/LiveTracking';
import { Button } from '@/components/ui/button';

export const Route = createFileRoute('/_authenticated/track/$postId')({
  beforeLoad: ({ params }) => { if (!z.string().uuid().safeParse(params.postId).success) throw notFound(); },
  head: () => ({
    meta: [
      { title: 'లైవ్ ట్రాకింగ్ · Live tracking — గాయత్రి వన్ · Gayatri One' },
      { name: 'description', content: 'See where your booked vehicle is now, with the KM and time left to your destination.' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: TrackPage,
});

function TrackPage() {
  const { postId } = Route.useParams();
  return (
    <AppShell>
      <section aria-labelledby="track-title" className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4">
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="icon" aria-label="వెనక్కి · Back">
            <Link to="/dashboard" search={{ view: 'notifications' }}><ArrowLeft /></Link>
          </Button>
          <h1 id="track-title" className="text-balance text-2xl font-extrabold text-gold">వాహనం ఇప్పుడు ఎక్కడ ఉంది</h1>
        </div>
        <LiveTrackPanel postId={postId} />
      </section>
    </AppShell>
  );
}

import { createFileRoute } from '@tanstack/react-router';
import { AccountProfile } from '@/components/AccountProfile';
import { AskMobileNumber } from '@/components/AskMobileNumber';

export const Route = createFileRoute('/_authenticated/my-details')({
  head: () => ({ meta: [
    { title: 'మీ వివరాలు ఇవ్వండి | గాయత్రి వన్' },
    { name: 'description', content: 'మీ పేరు, ఊరు, వాహనం వివరాలు నింపండి.' },
    { property: 'og:title', content: 'మీ వివరాలు ఇవ్వండి | గాయత్రి వన్' },
    { property: 'og:description', content: 'మీ పేరు, ఊరు, వాహనం వివరాలు నింపండి.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary' },
  ] }),
  component: () => <main className="mx-auto max-w-2xl p-4 space-y-3"><h1 className="text-2xl font-bold">మీ వివరాలు ఇవ్వండి</h1><p className="text-pretty text-base leading-relaxed">కేవలం 3 తప్పనిసరి: 1) మీరు ఎవరు? 2) మొబైల్ నంబర్ 3) చివరలో గంట కొట్టి Allow. మిగతా బాక్సులు ఖాళీగా వదిలేసినా పరవాలేదు.</p><AskMobileNumber /><AccountProfile /></main>,
});

import { useEffect, useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HoroscopeReportView } from '@/components/horoscope/HoroscopeReportView';
import { getHoroscopeReport, type HoroscopeView } from '@/lib/horoscope.functions';

/** The full report from the WhatsApp link or the dialog: read, print as PDF, unlock remedies, ask questions. */
export const Route = createFileRoute('/jatakam/$id')({
  validateSearch: (search: Record<string, unknown>): { k: string } => ({ k: typeof search['k'] === 'string' ? search['k'].slice(0, 64) : '' }),
  // Personal report: never indexed.
  head: () => ({ meta: [{ title: '2027 AI జాతకం — గాయత్రి వన్' }, { name: 'robots', content: 'noindex, nofollow' }] }),
  component: ReportPage,
});

function ReportPage() {
  const { id } = Route.useParams();
  const { k } = Route.useSearch();
  const query = useQuery({
    queryKey: ['horoscope-report', id, k],
    queryFn: () => getHoroscopeReport({ data: { id, key: k } }),
    retry: false,
    enabled: /^[0-9a-f]{32}$/.test(k),
  });
  const [view, setView] = useState<HoroscopeView | null>(null);
  useEffect(() => { if (query.data) setView(query.data); }, [query.data]);

  return <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4">
    <div className="flex items-center justify-between gap-3 print:hidden">
      <h1 className="text-pretty text-2xl font-extrabold text-gold">2027 AI జాతకం</h1>
      <Button asChild variant="outline" className="min-h-11"><Link to="/">హోమ్</Link></Button>
    </div>
    {(query.isPending && query.fetchStatus !== 'idle') && <p role="status" className="flex items-center gap-2"><Loader2 className="size-5 animate-spin" aria-hidden="true" />జాతకం వస్తోంది…</p>}
    {(query.isError || !/^[0-9a-f]{32}$/.test(k)) && <p role="alert" className="text-pretty font-bold text-destructive">ఈ జాతకం లింక్ సరిగా లేదు. WhatsApp లో వచ్చిన పూర్తి లింక్‌తో తెరవండి.</p>}
    {view && <HoroscopeReportView view={view} onChange={setView} fullPage />}
    <p className="hidden text-sm print:block">గాయత్రి వన్ · gayatrione.com</p>
  </main>;
}

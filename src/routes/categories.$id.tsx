import { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Bell, Phone } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { BellPaymentNotice } from '@/components/BellPaymentNotice';
import { VehicleDemandBell } from '@/components/VehicleDemandBell';
import { WorkAreaInput } from '@/components/WorkAreaInput';
import { Button } from '@/components/ui/button';
import { categoryBellValue, categoryLabel, subCategories, useAppCategories } from '@/lib/app-categories';
import { useMasterArea } from '@/lib/master-area';
import { useServiceRequest } from '@/lib/use-service-request';
import { VillageContacts } from '@/components/VillageContacts';
import type { ContactSection } from '@/lib/village-contacts';

export const Route = createFileRoute('/categories/$id')({
  head: () => ({ meta: [
    { title: 'కేటగిరీ — గాయత్రి వన్ · Gayatri One' },
    { name: 'description', content: 'గాయత్రి వన్ కేటగిరీలు: మీకు కావాల్సిన సేవ లేదా వాహనం కోసం గంట కొట్టండి.' },
  ] }),
  component: () => <AppShell hideTopActions><CategoryPage /></AppShell>,
});

/** An admin-created main category: its sub-categories as cards, each ringing the bell its kind uses. */
function CategoryPage() {
  const { id } = Route.useParams();
  const { data: rows = [], isPending } = useAppCategories();
  const [area, setArea] = useMasterArea('');
  const { request, busy, paymentOpen, setPaymentOpen } = useServiceRequest();
  const main = rows.find(row => row.id === id && !row.parent_id && row.visible);
  const subs = subCategories(rows, main?.id).filter(row => row.visible);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = subs.find(row => row.id === pickedId);

  if (isPending && !main) return <p role="status" className="p-4">వస్తోంది…</p>;
  if (!main) return <div className="flex flex-col gap-3 p-4">
    <p role="alert">ఈ కేటగిరీ ఇప్పుడు అందుబాటులో లేదు.</p>
    <Button asChild variant="outline"><Link to="/" search={{}}>హోమ్‌కు వెళ్లండి</Link></Button>
  </div>;

  return <section className="flex flex-col gap-3 p-4" aria-labelledby="category-title">
    <h1 id="category-title" className="text-2xl font-bold text-gold text-balance">{main.icon && <span aria-hidden="true">{main.icon} </span>}{categoryLabel(main)}</h1>
    <WorkAreaInput id="category-area" value={area} onChange={setArea} />
    {subs.length === 0 ? <p>ఈ కేటగిరీలో ఇంకా ఉప కేటగిరీలు లేవు.</p> :
      <ul className="flex flex-col gap-2">
        {subs.map(row => <li key={row.id} className="flex items-center justify-between gap-3 rounded-lg border bg-card p-3">
          <div className="min-w-0">
            <p className="text-lg font-bold" translate="no">{row.icon && <span aria-hidden="true">{row.icon} </span>}{categoryLabel(row)}</p>
            <p className="text-sm text-muted-foreground">గంట కొడితే ఈ ప్రాంతంలోని వారికి తెలుస్తుంది</p>
          </div>
          <span className="flex shrink-0 items-center gap-2">
            <Button type="button" variant={pickedId === row.id ? 'default' : 'outline'} className="min-h-11 gap-1" aria-pressed={pickedId === row.id} aria-controls="category-numbers" onClick={() => setPickedId(pickedId === row.id ? null : row.id)}><Phone aria-hidden="true" className="size-4" />నంబర్లు</Button>
            {row.kind === 'service'
              ? <Button type="button" variant="outline" size="icon" aria-label={`${categoryLabel(row)} గంట`} disabled={busy} onClick={() => void request(categoryBellValue(row), area)}><Bell aria-hidden="true" /></Button>
              : <VehicleDemandBell category={row.kind} from={area} to="" vehicle={categoryLabel(row)} />}
          </span>
        </li>)}
      </ul>}
    {picked && <div id="category-numbers">
      {area.trim().length >= 2
        ? <VillageContacts key={picked.id} town={area} kind={picked.kind === 'service' ? 'service' : 'vehicle'} category={categoryLabel(picked)} section={picked.kind === 'service' ? undefined : picked.kind as ContactSection} title={`${categoryLabel(picked)} నంబర్లు`} />
        : <p role="alert" className="rounded-lg border border-gold p-3 text-sm">నంబర్లు చూడటానికి పైన మీ ఊరి పేరు ఇవ్వండి.</p>}
    </div>}
    <BellPaymentNotice open={paymentOpen} onOpenChange={setPaymentOpen} />
  </section>;
}

import { useState } from 'react';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { RefreshCw, Users, Truck, IndianRupee, Clock, Phone } from 'lucide-react';
import { loadAdminOverview } from '@/lib/admin-overview-client';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { AdminAccountActions } from './AdminAccountActions';

export const adminOverviewQuery = queryOptions({
  queryKey: ['admin-overview'],
  queryFn: loadAdminOverview,
  refetchInterval: 15000,
  staleTime: 10000,
  retry: 1,
});

const money = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const date = (value: string) => new Date(value).toLocaleString('te-IN', { timeZone: 'Asia/Kolkata' });

export function AdminOverview() {
  const { data, refetch, isFetching, isError } = useQuery(adminOverviewQuery);
  const [memberLimit, setMemberLimit] = useState(20);
  const [vehicleLimit, setVehicleLimit] = useState(20);
  const [peopleLimit, setPeopleLimit] = useState(20);

  if (isError) {
    return (
      <section className="space-y-2 rounded-lg border p-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold">నిజమైన నమోదుల వివరాలు లోడ్ కాలేదు</p>
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => void refetch()}>
            <RefreshCw className="mr-1 size-3" /> మళ్లీ ప్రయత్నించండి
          </Button>
        </div>
      </section>
    );
  }

  if (!data) {
    return <p className="p-2 text-xs text-muted-foreground">నమోదుల వివరాలు లోడ్ అవుతున్నాయి...</p>;
  }

  const stats = [
    { label: 'నిర్ధారించిన చందా ఆదాయం', value: money(data.revenue), icon: IndianRupee },
    { label: 'చందా చెల్లించినవారు', value: data.paid100, icon: Users },
    { label: 'ప్రస్తుతం చందా ఉన్నవారు', value: data.active, icon: Users },
    { label: 'చందా పరిశీలనలో ఉన్నవారు', value: data.pending100, icon: Clock },
  ];

  return (
    <section aria-label="నిర్వాహకుల పూర్తి వివరాలు" className="space-y-2.5 border-b pb-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold">నిజమైన నమోదుల వివరాలు</h2>
          <p className="text-[11px] text-muted-foreground">
            చివరిగా చూసిన సమయం: <span translate="no">{date(data.loadedAt)}</span>
          </p>
        </div>
        <Button
          variant="outline"
          size="icon"
          className="size-7 shrink-0"
          aria-label="తాజా వివరాలు చూడండి"
          title="తాజా వివరాలు చూడండి"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {stats.map(s => (
          <article key={s.label} className="flex items-center gap-2 rounded border p-2">
            <s.icon className="size-4 shrink-0 text-primary" />
            <div className="min-w-0">
              <p translate="no" className="truncate text-sm font-bold text-primary">
                {s.value}
              </p>
              <h3 className="truncate text-[11px] text-muted-foreground">{s.label}</h3>
            </div>
          </article>
        ))}
      </div>

      <p className="text-[11px] text-muted-foreground">
        ఆదాయం: ఆమోదించిన చందా చెల్లింపులు మాత్రమే. వాహన ప్రయాణ ఛార్జీలు కాదు.
      </p>

      <Tabs defaultValue="subscriptions">
        <TabsList className="grid h-auto w-full grid-cols-3 gap-1 bg-muted/50 p-1">
          <TabsTrigger className="py-1 text-xs" value="subscriptions">చందా వివరాలు</TabsTrigger>
          <TabsTrigger className="py-1 text-xs" value="vehicles">వాహనాలు</TabsTrigger>
          <TabsTrigger className="py-1 text-xs" value="customers">వినియోగదారులు</TabsTrigger>
        </TabsList>

        <TabsContent value="subscriptions" className="space-y-1.5 pt-2">
          <h3 className="text-xs font-bold">చెల్లింపు, ప్రస్తుత చందా</h3>
          <p className="text-[11px] text-muted-foreground">చెల్లింపు నిర్ధారణ లేనివారిని చెల్లించినట్లు చూపించము.</p>
          {data.members.length === 0 && <p className="text-xs text-muted-foreground">ఇంకా వినియోగదారుల నమోదులు లేవు.</p>}
          {data.members.slice(0, memberLimit).map(p => (
            <article key={p.id} className="space-y-1 rounded border p-2">
              <div className="flex items-center justify-between gap-2">
                <h4 translate="no" className="truncate text-xs font-bold">{p.full_name || 'పేరు నమోదు కాలేదు'}</h4>
                {p.phone && (
                  <Button asChild variant="outline" size="icon" className="size-6 shrink-0" aria-label="నంబర్‌కు ఫోన్ చేయండి">
                    <a href={`tel:${p.phone}`}><Phone className="size-3" /></a>
                  </Button>
                )}
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-[11px]">
                <dt className="text-muted-foreground">ఫోన్:</dt><dd translate="no" className="break-all">{p.phone || 'నమోదు కాలేదు'}</dd>
                <dt className="text-muted-foreground">ఊరు:</dt><dd translate="no" className="break-words">{p.location || 'నమోదు కాలేదు'}</dd>
                <dt className="text-muted-foreground">వర్గం:</dt>
                <dd translate="no" className="break-words">
                  {p.member_kind === 'owner'
                    ? 'వాహన యజమాని'
                    : p.member_kind === 'business'
                    ? 'వ్యాపారం'
                    : p.member_kind === 'service'
                    ? 'సేవలు'
                    : p.member_kind
                    ? 'పని / ఉద్యోగం'
                    : 'నమోదు కాలేదు'}
                  {p.category && ` · ${p.category}`}
                </dd>
                <dt className="text-muted-foreground">వృత్తి:</dt><dd translate="no">{p.occupation || 'నమోదు కాలేదు'}</dd>
                <dt className="text-muted-foreground">చందా:</dt>
                <dd className="font-semibold text-primary">
                  {p.paid ? 'ఆమోదించారు' : p.pending ? 'పరిశీలనలో' : p.rejected ? 'ఆమోదించలేదు' : 'చెల్లింపు లేదు'} ({p.active ? 'యాక్టివ్' : 'లేదు'})
                </dd>
                <dt className="text-muted-foreground">మిగిలిన రోజులు:</dt>
                <dd translate="no">{p.daysRemaining}{p.expires ? ` (${date(p.expires)})` : ''}</dd>
              </dl>
              <AdminAccountActions user={p.id} name={p.full_name} />
            </article>
          ))}
          {memberLimit < data.members.length && (
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setMemberLimit(n => n + 20)}>
              మరిన్ని వివరాలు
            </Button>
          )}
        </TabsContent>

        <TabsContent value="vehicles" className="space-y-1.5 pt-2">
          <h3 className="text-xs font-bold">నమోదైన వాహనాలు <span translate="no">({data.vehicles.length})</span></h3>
          {!data.vehicles.length && <p className="text-xs text-muted-foreground">వాహన ప్రకటనలు లేవు.</p>}
          {data.vehicles.slice(0, vehicleLimit).map(v => (
            <article key={v.id} className="space-y-1 rounded border p-2">
              <h4 translate="no" className="flex items-center gap-1.5 truncate text-xs font-bold">
                <Truck className="size-3.5 shrink-0 text-primary" />
                {v.vehicle_name || v.vehicle_type || 'వాహనం పేరు నమోదు కాలేదు'}
              </h4>
              <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-[11px]">
                {[
                  ['రకం:', v.vehicle_type],
                  ['నంబరు:', v.vehicle_number],
                  ['డ్రైవర్:', v.driver_name],
                  ['ఫోన్:', v.contact_phone],
                  ['నుండి:', v.from_place],
                  ['వరకు:', v.to_place],
                ].map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd translate="no" className="break-words">{value || 'నమోదు కాలేదు'}</dd>
                  </div>
                ))}
                <dt className="text-muted-foreground">స్థితి:</dt>
                <dd>{v.status === 'active' ? 'అందుబాటులో ఉంది' : v.status === 'closed' ? 'ముగిసింది' : 'ఇతర స్థితి'}</dd>
              </dl>
            </article>
          ))}
          {vehicleLimit < data.vehicles.length && (
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setVehicleLimit(n => n + 20)}>
              మరిన్ని వాహనాలు
            </Button>
          )}
        </TabsContent>

        <TabsContent value="customers" className="space-y-1.5 pt-2">
          <h3 className="text-xs font-bold">వినియోగదారులు <span translate="no">({data.members.length})</span></h3>
          {data.members.slice(0, peopleLimit).map(p => (
            <article key={p.id} translate="no" className="space-y-1 rounded border p-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="truncate text-xs font-bold">{p.full_name || 'పేరు నమోదు కాలేదు'}</h4>
                {p.phone && (
                  <Button asChild variant="outline" size="icon" className="size-6 shrink-0" aria-label="నంబర్‌కు ఫోన్ చేయండి">
                    <a href={`tel:${p.phone}`}><Phone className="size-3" /></a>
                  </Button>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">
                📞 {p.phone || '—'} · 📍 {p.location || '—'}
              </p>
              <AdminAccountActions user={p.id} name={p.full_name} />
            </article>
          ))}
          {peopleLimit < data.members.length && (
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setPeopleLimit(n => n + 20)}>
              మరిన్ని వినియోగదారులు
                          </Button>
          )}
        </TabsContent>
      </Tabs>
    </section>
  );
}


import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { POST_LIST_COLUMNS } from '@/lib/post-access';
import { vehiclePageRows, vehicleDisplay, vehicleSearchFrom, type VehiclePageKind } from '@/lib/vehicle-page';
import { builtinSubs, categoryLabel, useAppCategories } from '@/lib/app-categories';
import { useMe } from '@/lib/session';
import { PostCard, type Post } from '@/components/PostCard';
import { AddCategoryBox, useAddedCategories } from '@/components/AddCategoryBox';
import { categoryNames } from '@/lib/discovery-categories';
import { AppShell } from '@/components/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { VehicleDemandBell } from '@/components/VehicleDemandBell';
import { useMasterArea } from '@/lib/master-area';
import { BELL_BOARD_REFRESH_MS } from '@/lib/bell-board-refresh';
import { IncomingBellList } from '@/components/IncomingBellList';
import { VillageContacts } from '@/components/VillageContacts';
import { useAlongRoute } from '@/lib/use-along-route';
import { GOODS_CAPACITY_CATEGORIES, GOODS_CAPACITY_HINT } from '@/lib/load-options';
import { useLanguage } from '@/lib/language';
import { TONNAGE_BANDS, inTonnageBand, isTonnageBand, type TonnageBand } from '@/lib/tonnage';
import { useLocalRadius, withinLocalRadius } from '@/lib/use-local-radius';
import { RouteMapView, RouteSummary, useRoute } from '@/components/RouteMap';
import { VehicleOwnersVideo } from '@/components/VehicleOwnersVideo';

export const Route = createFileRoute('/vehicles')({
  validateSearch: (s: Record<string, unknown>): { category: VehiclePageKind; from: string; to: string; ton?: TonnageBand } => ({ category: s['category'] === 'cars' || s['category'] === 'returns' ? s['category'] : 'goods', from: typeof s['from'] === 'string' ? s['from'].slice(0,80) : '', to: typeof s['to'] === 'string' ? s['to'].slice(0,80) : '', ...(isTonnageBand(s['ton']) ? { ton: s['ton'] } : {}) }),
  head: ({ match }) => { const title = match.search.category === 'cars' ? 'స్థానిక కార్లు' : match.search.category === 'returns' ? 'తిరిగి వచ్చే, ముందస్తు వాహనాలు' : 'స్థానిక సరకు వాహనాలు'; return { meta: [{ title: `${title} — గాయత్రి వన్` }, { name: 'description', content: `${title}: నిజమైన ప్రకటనలు, మార్గం, తేదీ ఎంపిక.` }, { property: 'og:title', content: `${title} — గాయత్రి వన్` }, { property: 'og:description', content: 'నిజమైన వాహన ప్రకటనలు, మార్గం, తేదీ ఎంపిక.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }; },
  component: VehiclesPage,
});
/** Businesses pick how much load they have; vehicle cards and directory numbers below follow the choice. */
function TonnageFilter({ value }: { value: TonnageBand | undefined }) {
  const navigate = useNavigate({ from: Route.fullPath });
  const choose = (band: TonnageBand | undefined) => void navigate({ search: ({ ton: _ton, ...rest }) => (band ? { ...rest, ton: band } : rest), replace: true, resetScroll: false });
  const pill = (selected: boolean) => `inline-flex min-h-11 items-center rounded-full border-2 px-4 text-base font-bold tabular-nums ${selected ? 'border-gold bg-gold text-success-foreground' : 'border-border bg-card text-card-foreground'}`;
  return <div role="group" aria-labelledby="tonnage-filter-title" className="flex flex-col gap-2">
    <p id="tonnage-filter-title" className="text-base font-bold">⚖️ మీ సరుకు బరువు ఎంచుకోండి · Choose load weight</p>
    <div className="flex flex-wrap gap-2">
      <button type="button" aria-pressed={!value} className={pill(!value)} onClick={() => choose(undefined)}>అన్నీ · All</button>
      {TONNAGE_BANDS.map(band => <button key={band.id} type="button" aria-pressed={value === band.id} className={pill(value === band.id)} onClick={() => choose(band.id)}>{band.label}</button>)}
    </div>
  </div>;
}

function VehiclesPage() { const search = Route.useSearch(); return <AppShell hideTopActions><Vehicles /></AppShell>; }
function Vehicles() {
  const search = Route.useSearch();
  const { data: categories = [] } = useAddedCategories(search.category);
  const { data: appCategories = [] } = useAppCategories();
  // Local and return goods vehicles are listed by load capacity instead of vehicle names.
  const byCapacity = search.category !== 'cars';
  const catalog = byCapacity ? GOODS_CAPACITY_CATEGORIES : builtinSubs(appCategories, search.category).map(categoryLabel);
  const { data: me } = useMe();
  const language = useLanguage();
  const [area] = useMasterArea(search.from);
  const from = vehicleSearchFrom(search.from, area);
  const { data: paid = false } = useQuery({queryKey:['vehicle-display-access',me?.id],enabled:!!me?.id,queryFn:async()=>{if(!me?.id)return false;const result=await supabase.rpc('has_paid_bell',{_user:me.id});if(result.error)throw result.error;return !!result.data;}});
  const [date, setDate] = useState('');
  const [carMode, setCarMode] = useState<'advance' | 'return'>('advance');
  const instant = search.category === 'goods';
  const { data: posts = [], isError, isPending, refetch } = useQuery({ queryKey: ['vehicle-page-posts',me?.id], refetchInterval: BELL_BOARD_REFRESH_MS, queryFn: async () => { const result = await supabase.from('posts').select(POST_LIST_COLUMNS).eq('module','vehicle').eq('status','active').order('created_at',{ ascending: false }); if (result.error) throw result.error; return result.data as Post[]; } });
  const { data: alongRoute } = useAlongRoute(from, search.to, instant ? '' : date, undefined, !instant);
  const band = byCapacity ? search.ton : undefined;
  const matched = vehiclePageRows(posts, search.category, from, search.to, instant ? '' : date, alongRoute)
    .filter(p => search.category !== 'cars' || carMode === 'advance' || (p.from_place ?? '').trim().toLowerCase() !== (p.to_place ?? '').trim().toLowerCase())
    .filter(p => !band || inTonnageBand(p.capacity_tons, band));
  // Local goods and local cars: only vehicles based within 20 km of the searched town.
  const local = search.category === 'goods' || search.category === 'cars';
  const { data: nearTowns } = useLocalRadius(from, matched.map(p => p.from_place ?? ''), local);
  const rows = local ? withinLocalRadius(matched, from, nearTowns) : matched;
  const display = vehicleDisplay(paid, isPending, isError, rows.length);
  const road = useRoute(from, search.to, Boolean(from.trim() && search.to.trim()));
  return <div className="space-y-3 p-4"><h2 className="text-xl font-bold">{search.category === 'cars' ? 'స్థానిక కార్ల బుకింగ్ · Local cars booking' : search.category === 'returns' ? 'తిరిగి & ముందస్తు సరకు వాహనాలు · Return & advance goods' : 'స్థానిక సరకు వాహన బుకింగ్ · Local goods booking'}</h2><VehicleOwnersVideo />
    {(search.from || search.to) && <p>{search.from} → {search.to}</p>}
    {road.isFetching && !road.data && <p role="status" className="text-sm">మ్యాప్ వస్తోంది · Loading map…</p>}
    {road.data && <div className="flex flex-col gap-2"><RouteSummary route={road.data} /><RouteMapView route={road.data} /></div>}
    {search.category === 'cars' && <div className="grid grid-cols-2 gap-2"><Button variant={carMode === 'advance' ? 'default' : 'outline'} aria-pressed={carMode === 'advance'} className="h-auto min-h-12 whitespace-normal" onClick={() => setCarMode('advance')}>ముందస్తు కార్లు · Advance cars</Button><Button variant={carMode === 'return' ? 'default' : 'outline'} aria-pressed={carMode === 'return'} className="h-auto min-h-12 whitespace-normal" onClick={() => setCarMode('return')}>ముందస్తు + తిరుగు కార్లు · Advance + return cars</Button></div>}
    {instant ? <p className="text-muted-foreground">ఇప్పటికప్పుడు బుక్ చేసే వాహనాలు · Instant booking vehicles</p> : <><Label htmlFor="vehicle-date">వాహన తేదీ · Vehicle date</Label><Input id="vehicle-date" type="date" value={date} onChange={e => setDate(e.target.value)} /><Button variant="ghost" onClick={() => setDate('')}>అన్ని తేదీలు · All dates</Button></>}
    {isPending && <p role="status">వస్తున్నాయి · Loading</p>}{isError && <Button onClick={() => void refetch()}>మళ్లీ చూడండి · Retry</Button>}
    <p translate="no" className="text-sm">{from}</p>
    {(display.showCatalog || categories.length > 0) && <ul className="space-y-2">{categoryNames(display.showCatalog ? catalog : [], categories).map(name => <li key={name} className="flex items-center justify-between gap-3 rounded-lg border bg-card p-3"><div className="min-w-0"><p className="text-lg font-bold" translate="no">{byCapacity ? `${name} 🔔` : name}</p><p className="text-sm text-muted-foreground">{paid ? 'వాహన రకం మాత్రమే; ఈ ఎంపికకు నమోదైన వాహనం లేదు · Category, not an available listing' : 'వాహన రకం మాత్రమే'}</p></div><VehicleDemandBell category={search.category} from={from} to={search.to} vehicle={name} date={instant ? undefined : date || undefined} /></li>)}</ul>}
    {byCapacity && <TonnageFilter value={band} />}
    <VillageContacts town={from} kind="vehicle" category={band ? `ton:${band}` : undefined} section={search.category} title={band ? `${TONNAGE_BANDS.find(item => item.id === band)!.label} వాహనాల నంబర్లు · Vehicle numbers` : 'వాహనాల నంబర్లు · Vehicle numbers'} />
    <IncomingBellList section={search.category} />
    {rows.map(post => <PostCard key={post.id} post={post} meId={me?.id} />)}
    <AddCategoryBox label={byCapacity ? '+ Add Category' : 'కేటగిరి చేర్చండి'} section={search.category} placeholder={byCapacity ? GOODS_CAPACITY_HINT[language] ?? GOODS_CAPACITY_HINT['en'] : undefined} />
  </div>;
}

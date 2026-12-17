import { BELL_BOARD_LABELS } from '@/lib/bell-board';
import { POST_LIST_COLUMNS } from '@/lib/post-access';
import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { MapPin, Route, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PostCard, type Post } from '@/components/PostCard';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { homeVehicleResults, homeJobs, type HomeVehicleSection } from '@/lib/home-listings';
import { SearchExample } from '@/components/SearchExample';
import { areaExamples } from '@/lib/search-examples';
import { IndiaPlaceInput } from '@/components/IndiaPlaceInput';
import { VoiceInputButton } from '@/components/VoiceInputButton';
import type { Coordinates } from '@/lib/india-places';
import { useCurrentArea } from '@/lib/use-current-area';
import type { HomeSettings } from '@/lib/home-settings';
import { ServiceDirectory } from '@/components/ServiceDirectory';
import { requireHomeBell, useHomeBellRung } from '@/lib/home-bell';
import { BellBoardLink } from '@/components/BellBoardLink';
import { rememberAreaIfEmpty, useMasterArea } from '@/lib/master-area';
import { WorkAreaInput } from '@/components/WorkAreaInput';
import { canOpenWorkArea } from '@/lib/work-area';
import { FreeWorkBox } from '@/components/FreeWorkBox';
import { VillageTopList } from '@/components/VillageTopList';
import { BELL_BOARD_REFRESH_MS } from '@/lib/bell-board-refresh';
import { builtinMain, useAppCategories, type BuiltinCategoryKey } from '@/lib/app-categories';
import { CustomCategoryGrid } from '@/components/CustomCategoryGrid';
import { blockProfanity } from '@/lib/profanity';
import { RouteMapView, useRoute } from '@/components/RouteMap';
import { gapKmText, useAlongRoute } from '@/lib/use-along-route';
import { AvailableVehicles } from '@/components/AvailableVehicles';
import { HomeHelpVideoBox } from '@/components/HomeHelpVideoBox';

const SECTION_CATEGORY: Record<HomeVehicleSection, BuiltinCategoryKey> = { local: 'goods', return: 'returns', cars: 'cars' };
const sections: { key: HomeVehicleSection; te: string; en: string; className: string }[] = [
  { key: 'local', te: 'స్థానిక సరకు వాహనాలు', en: 'Local Goods Vehicle', className: 'vehicle-choice-local' },
  { key: 'return', te: 'స్థానిక తిరుగు & ముందస్తు సరకు వాహనాలు', en: 'Local Return & Advance Return Goods Vehicles', className: 'vehicle-choice-return' },
  { key: 'cars', te: 'స్థానిక కార్ల సమాచారం', en: 'Local Car Information', className: 'vehicle-choice-car' },
];


export function HomeListings({ today, settings }: { today: string; settings: HomeSettings }) {
  const [from, setFrom] = useState(settings.fromLocation);
  const [to, setTo] = useState(settings.toLocation);
  const [fromCoords, setFromCoords] = useState<Coordinates | null>(null);
  const [toCoords, setToCoords] = useState<Coordinates | null>(null);
  const [fromEdited, setFromEdited] = useState(false);
  const [toEdited, setToEdited] = useState(false);
  const [route, setRoute] = useState<{ from: string; to: string; km: number | null; date?: string; fromPoint?: Coordinates | null; toPoint?: Coordinates | null }>({
    from: '',
    to: '',
    km: null,
  });
  const [vehicleSection, setVehicleSection] = useState<HomeVehicleSection | null>(null);
  const [workArea, setWorkArea] = useMasterArea();
  const { data: me } = useMe();
  const { data: appCategories = [] } = useAppCategories();
  // The admin can rename or hide the three vehicle sections; their search behavior stays built in.
  const vehicleSections = sections.flatMap(section => {
    const main = builtinMain(appCategories, SECTION_CATEGORY[section.key]);
    if (main && !main.visible) return [];
    return [main ? { ...section, te: `${main.icon ? `${main.icon} ` : ''}${main.name_te}`, en: main.name_en } : section];
  });
  const rung = useHomeBellRung();
  const { area, message: areaMessage, locating } = useCurrentArea(me?.id);
  const actualArea = area?.area || area?.address || '';
  const activeLandmark = (workArea || actualArea || '').trim();

  useEffect(() => {
    if (workArea.trim()) {
      setFrom(workArea);
      setFromEdited(true);
      setRoute({ from: '', to: '', km: null });
      setVehicleSection(null);
    }
  }, [workArea]);

  useEffect(() => {
    if (actualArea) rememberAreaIfEmpty(actualArea);
  }, [actualArea]);

  useEffect(() => {
    if (!fromEdited) setFrom(actualArea || settings.fromLocation);
  }, [actualArea, fromEdited, settings.fromLocation]);

  useEffect(() => {
    if (!toEdited) setTo(settings.toLocation);
  }, [settings.toLocation, toEdited]);

  const jobLocation = route.to || route.from;
  const searched = Boolean(route.from || route.to);
  const vehiclesUnlocked = Boolean(route.from && route.to);

  // Real road distance (OSRM via getRoute), never a straight-line guess.
  const roadQuery = useRoute(
    searched ? route.from : from,
    searched ? route.to : to,
    searched ? vehiclesUnlocked : Boolean(fromCoords && toCoords),
    { from: searched ? route.fromPoint ?? null : fromCoords, to: searched ? route.toPoint ?? null : toCoords },
  );
  const roadKm = roadQuery.data?.km ?? null;
  const roadKmLoading = roadQuery.isFetching && roadKm === null;
  const displayKm = roadKm;

  const { data: posts = [], isLoading, isError } = useQuery({
    queryKey: ['posts'],
    refetchInterval: BELL_BOARD_REFRESH_MS,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('posts')
        .select(POST_LIST_COLUMNS)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return data as Post[];
    },
  });

  const { data: alongRoute } = useAlongRoute(route.from, route.to, route.date ?? '', { from: route.fromPoint, to: route.toPoint });

  const vehicleRows = homeVehicleResults(posts, { from: route.from, to: route.to, area: '', date: route.date, alongRoute }, today, vehicleSection);
  // Every section at once for the list under the route map, each vehicle once.
  const availableVehicles = searched
    ? [...new Map(vehicleSections.flatMap(section => homeVehicleResults(posts, { from: route.from, to: route.to, area: '', date: route.date, alongRoute }, today, section.key)).map(post => [post.id, post])).values()]
    : [];
  // e.g. "మంచిర్యాల నుండి బెల్లంపల్లి 20.6 కి.మీ." for return vehicles matched inside the 25% radius.
  const mapNotes = [...new Set(availableVehicles.flatMap(post => {
    const gap = alongRoute?.get(post.id);
    if (!gap) return [];
    return [
      gap.startGapKm >= 1 && post.from_place ? `${post.from_place} నుండి ${route.from} ${gapKmText(gap.startRoadKm, gap.startGapKm)}` : '',
      gap.endGapKm >= 1 && post.to_place ? `${post.to_place} నుండి ${route.to} ${gapKmText(gap.endRoadKm, gap.endGapKm)}` : '',
    ].filter(Boolean);
  }))].slice(0, 3);

  const status = () => {
    if (!searched) return <p className="home-empty">ఊరి పేరు రాయండి · Enter your place</p>;
    if (isLoading) return <p role="status" className="home-empty">వస్తున్నాయి · Loading…</p>;
    if (isError) return <p role="alert" className="home-empty">నిజమైన నమోదులు రాలేదు · Could not load listings</p>;
    return null;
  };

  const examples = (category: HomeVehicleSection | 'seeker' | 'employer', realCount: number) =>
    searched && !isLoading && realCount === 0
      ? areaExamples(route.from, route.to, category).map((example, index) => (
          <SearchExample key={`${category}-${index}`} example={example} />
        ))
      : null;

  const focusFrom = () => {
    document.getElementById('work-area')?.focus();
  };

  return (
    <>
      <section className="home-market-section border-t-0! pt-0!" aria-label="ఒకే వెతుకులాట · Shared search">
        {settings.showLocation && (
          <div className="home-quick-grid grid-cols-1!">
            {settings.showLocation && (
              <div className="home-quick-box home-location-box">
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto min-h-12 w-full whitespace-normal px-1 text-sm"
                  onClick={focusFrom}
                >
                  <MapPin className="shrink-0" />
                  <span>
                    మా సర్వీసు ఇతర ప్రాంతాల్లో కూడా వాడుకునే అవకాశం ఉంటుంది. కాబట్టి ఇతర ప్రాంతాల్లో వాడుకోవాలంటే ఏ ఏరియా అనేది ఇక్కడ కింద బాక్స్ లో టైపు చేయండి
                  </span>
                </Button>
                <p className="w-full break-words px-1 text-center text-xs">
                  {activeLandmark ? <span translate="no">{activeLandmark}</span> : <span>{locating ? 'చూస్తున్నాం…' : 'ఊరి పేరు ఎంచుకోండి'}</span>}
                </p>
                <IndiaPlaceInput
                  id="work-area"
                  value={workArea}
                  onChange={setWorkArea}
                  onSelect={pt => {
                    setFromCoords({ latitude: pt.latitude, longitude: pt.longitude });
                  }}
                  maxLength={80}
                  placeholder="మీ ఊరి పేరు / ల్యాండ్‌మార్క్ (ఉదా: రాంనగర్ హనుమాన్ టెంపుల్)"
                />
              </div>
            )}
          </div>
        )}
        {!actualArea && areaMessage && <p className="pb-1 text-xs text-muted-foreground">{areaMessage}</p>}
        {activeLandmark && <VillageTopList town={activeLandmark} />}
        <HomeHelpVideoBox />

        <form
          className="home-location-form"
          onSubmit={event => {
            event.preventDefault();
            const cleanFrom = from.trim();
            const cleanTo = to.trim();
            if (blockProfanity(cleanFrom, cleanTo)) return;
            setRoute({
              from: cleanFrom,
              to: cleanTo,
              km: null,
              // The date is chosen on the results, not in the home search box.
              date: '',
              fromPoint: fromCoords,
              toPoint: toCoords,
            });
            setVehicleSection(null);
          }}
        >
          <div className="home-route-fields">
            <div className="home-route-row">
              <label htmlFor="home-from">
                నుండి<span>FROM</span>
              </label>
              <div className="home-route-input">
                <IndiaPlaceInput
                  id="home-from"
                  value={from}
                  onChange={value => {
                    setFromEdited(true);
                    setFrom(value);
                    setFromCoords(null);
                  }}
                  onSelect={pt => {
                    setFromCoords({ latitude: pt.latitude, longitude: pt.longitude });
                  }}
                  maxLength={80}
                  placeholder="ఊరి పేరు / ల్యాండ్‌మార్క్"
                />
                <VoiceInputButton label="నుండి · From" onText={text => {
                  setFromEdited(true);
                  setFrom(text);
                  setFromCoords(null);
                  // Focus opens the place suggestions for the spoken name.
                  document.getElementById('home-from')?.focus();
                }} />
              </div>
            </div>
            <div className="home-route-row">
              <label htmlFor="home-to">
                వరకు<span>TO</span>
              </label>
              <div className="home-route-input">
                <IndiaPlaceInput
                  id="home-to"
                  value={to}
                  onChange={value => {
                    setToEdited(true);
                    setTo(value);
                    setToCoords(null);
                  }}
                  onSelect={pt => {
                    setToCoords({ latitude: pt.latitude, longitude: pt.longitude });
                  }}
                  maxLength={80}
                  placeholder="ఊరి పేరు / ల్యాండ్‌మార్క్"
                />
                <VoiceInputButton label="వరకు · To" onText={text => {
                  setToEdited(true);
                  setTo(text);
                  setToCoords(null);
                  // Focus opens the place suggestions for the spoken name.
                  document.getElementById('home-to')?.focus();
                }} />
              </div>
            </div>
          </div>
          <Button type="submit" aria-label="వెతకండి · Search">
            <Search />
            వెతకండి · SEARCH
          </Button>
        </form>

        {(searched || displayKm !== null || activeLandmark) && (
          <div className="mt-2 rounded-md border bg-muted/20 p-2 text-xs space-y-1">
            {activeLandmark && (
              <p className="break-words">
                <span className="font-semibold">లొకేషన్ / ల్యాండ్‌మార్క్: </span>
                {activeLandmark}
              </p>
            )}
            {searched && (
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 break-words font-medium">
                  {[route.from, route.to].filter(Boolean).join(' → ')}
                  {roadKm !== null ? ` · రోడ్డు దూరం ${roadKm} KM` : roadKmLoading ? ' · దూరం లెక్కిస్తున్నాం…' : ''}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="వెతుకులాట తీసేయండి · Clear search"
                  onClick={() => {
                    setRoute({ from: '', to: '', km: null });
                    setFrom('');
                    setTo('');
                    setFromCoords(null);
                    setToCoords(null);
                    setFromEdited(true);
                    setToEdited(true);
                    setVehicleSection(null);
                  }}
                >
                  <X />
                </Button>
              </div>
            )}
            {searched && (
              <div className="flex items-center gap-2 text-sm">
                <label htmlFor="results-date" className="shrink-0 font-semibold">తేదీ · Date</label>
                <input
                  id="results-date"
                  type="date"
                  value={route.date ?? ''}
                  min={today || undefined}
                  onChange={event => setRoute({ ...route, date: event.target.value })}
                  className="h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-base text-foreground"
                />
                {route.date && (
                  <Button type="button" variant="outline" className="h-11 shrink-0" onClick={() => setRoute({ ...route, date: '' })}>
                    అన్ని తేదీలు · All
                  </Button>
                )}
              </div>
            )}
            {!searched && displayKm !== null && (
              <p className="flex items-center gap-1 font-medium">
                <Route className="h-3.5 w-3.5 shrink-0" />
                <span>రోడ్డు దూరం · Road distance: {displayKm} KM</span>
              </p>
            )}
            {searched && roadQuery.data && <RouteMapView route={roadQuery.data} notes={mapNotes} />}
          </div>
        )}
        {searched && <div className="mt-2"><AvailableVehicles rows={availableVehicles} loading={isLoading} meId={me?.id} gaps={alongRoute} searchFrom={route.from} searchTo={route.to} /></div>}

        {settings.showVehicles && (
          <div className="grid grid-cols-3 gap-2 mt-2" role="group" aria-label="వాహన ఎంపికలు · Vehicle options">
            {vehicleSections.map(section => (
              <div key={section.key} className="flex min-w-0 flex-col gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className={`h-auto min-h-20 whitespace-normal px-1 py-2 text-sm ${section.className}`}
                  asChild
                >
                  <Link
                    to="/vehicles"
                    search={{
                      category: section.key === 'local' ? 'goods' : section.key === 'return' ? 'returns' : 'cars',
                      from: searched ? route.from : from.trim(),
                      to: searched ? route.to : to.trim(),
                    }}
                  >
                    <span>
                      {section.te}
                      {section.key !== 'return' && section.en && (
                        <span translate="no" className="block text-xs">
                          {section.en}
                        </span>
                      )}
                    </span>
                  </Link>
                </Button>
                <BellBoardLink
                  section={section.key === 'local' ? 'goods' : section.key === 'return' ? 'returns' : 'cars'}
                />
              </div>
            ))}
          </div>
        )}
        <CustomCategoryGrid />

        {settings.showVehicles && vehicleSection !== null && (
          <section
            id="home-vehicle-results"
            className="home-display-column mt-2"
            aria-live="polite"
            aria-label="వాహన ఫలితాలు · Vehicle results"
          >
            <h3>{vehicleSections.find(section => section.key === vehicleSection)?.te}</h3>
            <div className="home-display-list">
              {status()}
              {vehicleRows.map(post => (
                <PostCard
                  key={post.id}
                  post={post}
                  meId={me?.id}
                  compact
                  hideDate={vehicleSection === 'local'}
                />
              ))}
              {examples(vehicleSection, vehicleRows.length)}
            </div>
          </section>
        )}
      </section>

      {(settings.showJobs || settings.showServices) && (
        <div className="py-3">
          <WorkAreaInput id="home-work-service-area" value={workArea} onChange={setWorkArea} />
        </div>
      )}

      {settings.showJobs && (
        <section className="home-market-section" aria-label="పని కావాలి / పని ఇస్తాను">
          <div className="home-job-columns">
            {(
              [
                { kind: 'seeker', te: 'పని కావాలి', sub: '(వర్కర్స్)', display: 'పని కోసం అప్లై చేసిన వాళ్ళు' },
                { kind: 'employer', te: 'పని ఇస్తాను', sub: '(ఓనర్స్)', display: 'పని ఇచ్చే వాళ్ళు' },
              ] as const
            ).map(section => {
              const free = section.kind === 'seeker' ? 'work-wanted' : 'work-offered';
              return (
                <div key={section.kind} className="min-w-0 space-y-2">
                  <FreeWorkBox section={free} area={workArea} />
                  <BellBoardLink section={free} />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {settings.showServices && (
        <section className="home-market-section" aria-label="సర్వీస్ ప్రొవైడర్లు">
          <div className="grid grid-cols-2 gap-2">
            <div className="min-w-0 space-y-2">
              <FreeWorkBox section="service-providers" area={workArea} />
              <BellBoardLink section="service-providers" />
            </div>
            <div className="min-w-0 space-y-2">
              <FreeWorkBox section="service-wanted" area={workArea} />
              <BellBoardLink section="service-wanted" />
            </div>
          </div>
        </section>
      )}
    </>
  );
    }

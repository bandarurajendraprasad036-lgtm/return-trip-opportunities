import { BELL_BOARD_LABELS } from '@/lib/bell-board';
import { POST_LIST_COLUMNS } from '@/lib/post-access';
import { useEffect, useMemo, useState } from 'react';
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

const SECTION_CATEGORY: Record<HomeVehicleSection, BuiltinCategoryKey> = { local: 'goods', return: 'returns', cars: 'cars' };
const sections: { key: HomeVehicleSection; te: string; en: string; className: string }[] = [
  { key: 'local', te: 'స్థానిక సరకు వాహనాలు', en: 'Local Goods Vehicle', className: 'vehicle-choice-local' },
  { key: 'return', te: 'స్థానిక తిరుగు & ముందస్తు సరకు వాహనాలు', en: 'Local Return & Advance Return Goods Vehicles', className: 'vehicle-choice-return' },
  { key: 'cars', te: 'స్థానిక కార్ల సమాచారం', en: 'Local Car Information', className: 'vehicle-choice-car' },
];

// Zero-billing approximate road KM between two coordinates
function estimateRoadKm(a?: Coordinates | null, b?: Coordinates | null): number | null {
  if (!a || !b) return null;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const straightKm = R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  const roadFactor = straightKm < 40 ? 1.25 : 1.2;
  return Math.max(1, Math.round(straightKm * roadFactor));
}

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
  const [tripDate, setTripDate] = useState('');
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

  const previewKm = useMemo(() => estimateRoadKm(fromCoords, toCoords), [fromCoords, toCoords]);
  const displayKm = route.km ?? previewKm;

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

  const { data: alongRoute } = useQuery({
    queryKey: ['route-vehicles', route.fromPoint, route.toPoint, route.date ?? ''],
    enabled: Boolean(route.fromPoint && route.toPoint),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('search_route_vehicles', {
        _from_lat: route.fromPoint!.latitude, _from_lng: route.fromPoint!.longitude,
        _to_lat: route.toPoint!.latitude, _to_lng: route.toPoint!.longitude,
        ...(route.date ? { _date: route.date } : {}),
      });
      if (error) throw error;
      return new Set((data ?? []).map(row => row.post_id));
    },
  });

  const vehicleRows = homeVehicleResults(posts, { from: route.from, to: route.to, area: '', date: route.date, alongRoute }, today, vehicleSection);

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
                    లొకేషన్ చేంజ్ చేసుకోండి మీకు నచ్చిన ప్లేస్ లో మీకు నచ్చిన మా సర్వీస్ ను యూస్ చేసుకోవచ్చు
                  </span>
                </Button>
                <p translate="no" className="w-full break-words px-1 text-center text-xs">
                  {activeLandmark || (locating ? 'చూస్తున్నాం…' : 'ఊరి పేరు ఎంచుకోండి')}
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
              km: estimateRoadKm(fromCoords, toCoords),
              date: tripDate,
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
            </div>
            <div className="home-route-row">
              <label htmlFor="home-to">
                వరకు<span>TO</span>
              </label>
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
            </div>
            <div className="home-route-row">
              <label htmlFor="home-date">
                తేదీ<span>DATE</span>
              </label>
              <input
                id="home-date"
                type="date"
                value={tripDate}
                min={today || undefined}
                onChange={event => setTripDate(event.target.value)}
                className="h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-base text-foreground"
                aria-describedby="home-date-help"
              />
            </div>
            <p id="home-date-help" className="text-xs">తేదీ ఖాళీగా వదిలితే అన్ని తేదీల వాహనాలు. ఊరి పేరు లిస్ట్ నుండి ఎంచుకుంటే మధ్య దారిలోని రిటర్న్ వాహనాలు కూడా కనిపిస్తాయి.</p>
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
                  {route.km !== null ? ` · సుమారు ${route.km} KM` : ''}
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
            {!searched && displayKm !== null && (
              <p className="flex items-center gap-1 font-medium">
                <Route className="h-3.5 w-3.5 shrink-0" />
                <span>అంచనా దూరం: సుమారు {displayKm} KM (100% ఫ్రీ · No Billing)</span>
              </p>
            )}
          </div>
        )}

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

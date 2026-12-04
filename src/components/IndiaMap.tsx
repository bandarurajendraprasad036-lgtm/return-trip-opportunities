import { MapPin, Navigation, Route } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { areaMap, type MapSelection } from '@/lib/area-map';

export type ExtendedMapSelection = MapSelection & {
  fromLocation?: string;
  toLocation?: string;
  distanceKm?: number | string;
  userLandmark?: string;
  vehicleStatusText?: string;
  returnProgressText?: string;
};

export function IndiaMap({ selection = {} }: { selection?: ExtendedMapSelection }) {
  const map = areaMap(selection);

  const hasRoute = Boolean(selection.fromLocation || selection.toLocation);
  const kmText =
    selection.distanceKm !== undefined && selection.distanceKm !== ''
      ? typeof selection.distanceKm === 'number'
        ? `${selection.distanceKm} KM`
        : selection.distanceKm
      : null;

  return (
    <section className="space-y-3 py-3" aria-labelledby="india-map-heading">
      <h3 id="india-map-heading" className="home-section-title">
        <MapPin />
        భారతదేశం పటం · India map
      </h3>

      {map.label !== 'India' && <p className="break-words text-sm">{map.label}</p>}

      {selection.userLandmark && (
        <div className="rounded-md border bg-muted/30 p-2.5 text-sm">
          <span className="font-semibold">లొకేషన్ / ల్యాండ్‌మార్క్: </span>
          <span className="break-words">{selection.userLandmark}</span>
        </div>
      )}

      {(hasRoute || kmText) && (
        <div className="rounded-md border bg-muted/30 p-2.5 text-sm space-y-1">
          <div className="flex items-center gap-1.5 font-semibold">
            <Route className="h-4 w-4 shrink-0" />
            <span>రూట్ &amp; దూరం (A to Z)</span>
          </div>
          {hasRoute && (
            <p className="break-words">
              {selection.fromLocation || 'ప్రారంభం'} → {selection.toLocation || 'గమ్యం'}
            </p>
          )}
          {kmText && (
            <p className="font-semibold">
              మొత్తం దూరం: {kmText}
            </p>
          )}
        </div>
      )}

      {(selection.vehicleStatusText || selection.returnProgressText) && (
        <div className="rounded-md border bg-muted/30 p-2.5 text-sm space-y-1">
          {selection.vehicleStatusText && (
            <p className="break-words">
              <span className="font-semibold">వెహికల్ స్థితి: </span>
              {selection.vehicleStatusText}
            </p>
          )}
          {selection.returnProgressText && (
            <p className="break-words">
              <span className="font-semibold">రిటర్న్ ట్రాకింగ్: </span>
              {selection.returnProgressText}
            </p>
          )}
        </div>
      )}

      <iframe
        key={map.embed}
        title="భారతదేశం పటం · India map"
        src={map.embed}
        width="100%"
        height="300"
        className="h-[300px] w-full border-0"
        loading="lazy"
        referrerPolicy="no-referrer"
        allowFullScreen
      />

      <Button asChild className="w-full whitespace-normal">
        <a href={map.directions} target="_blank" rel="noopener noreferrer">
          <Navigation />
          దారి చూపించండి · Get Directions
        </a>
      </Button>
    </section>
  );
          }

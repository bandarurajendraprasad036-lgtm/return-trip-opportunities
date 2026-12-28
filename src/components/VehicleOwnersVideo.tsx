import { PlayCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePublicSettings } from '@/lib/use-public-settings';

/**
 * Vehicle Owners section: the admin's YouTube guide (Admin → హెల్ప్ వీడియో). Read through the trusted public settings,
 * because members may not read this app_settings key directly. Nothing shows until a link is saved.
 */
export function VehicleOwnersVideo() {
  const { data } = usePublicSettings();
  const link = data?.vehicleOwnersVideo ?? '';
  if (!link) return null;
  return <Button asChild variant="outline" className="h-auto min-h-12 w-full whitespace-normal border-2 border-gold text-base font-bold">
    <a href={link} target="_blank" rel="noopener noreferrer"><PlayCircle aria-hidden="true" className="text-destructive" />వెహికల్ ఓనర్స్ కోసం వీడియో చూడండి (YouTube)</a>
  </Button>;
}

import type { Post } from '@/components/PostCard';
import { jobIsVisible } from '@/lib/post-publication';
import { isCar } from '@/lib/vehicle-types';
export type VehiclePageKind = 'goods' | 'returns' | 'cars';
export function vehicleDisplay(paid: boolean, loading: boolean, failed: boolean, rowCount: number) {
  return { showCatalog: !loading && !failed && rowCount === 0, showListings: true };
}
export function vehicleSearchFrom(from: string, area: string) {
  // An explicit route wins over the saved work/service village preference.
  return from.trim() || area.trim();
}
/** `alongRoute`: return vehicles whose road covers the searched towns (see useAlongRoute), shown even when the names differ. */
export function vehiclePageRows(posts: Post[], kind: VehiclePageKind, from = '', to = '', date = '', alongRoute?: { has(id: string): boolean }) {
  const norm = (v: string | null | undefined) => v?.trim().toLocaleLowerCase() || '';
  return posts.filter(p => p.module === 'vehicle' && jobIsVisible(p)
    && ((kind !== 'goods' && alongRoute?.has(p.id)) || ((!from || norm(p.from_place).includes(norm(from))) && (!to || norm(p.to_place).includes(norm(to)))))
    && (!date || p.trip_date === date)
    && (kind === 'cars' ? isCar(p.vehicle_type) : !isCar(p.vehicle_type)
      && (kind === 'goods' ? !!norm(p.from_place) && norm(p.from_place) === norm(p.to_place) : norm(p.from_place) !== norm(p.to_place))));
}

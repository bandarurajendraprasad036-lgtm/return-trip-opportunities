import type { Post } from '@/components/PostCard';
import { jobIsVisible } from '@/lib/post-publication';
import { isCar } from '@/lib/vehicle-types';

export type VehicleSection = 'local' | 'return' | 'advance';
export type HomeVehicleSection = 'local' | 'return' | 'cars';
const normalized = (value: string | null | undefined) => value?.trim().toLocaleLowerCase() ?? '';

// Without map data, only identical named endpoints establish a local trip.
export function vehicleSection(post: Post, today: string): VehicleSection {
  const from = normalized(post.from_place);
  if (from && from === normalized(post.to_place)) return 'local';
  return post.trip_date && post.trip_date > today ? 'advance' : 'return';
}

export function homeVehicles(posts: Post[], from: string, to: string, today: string, section: VehicleSection) {
  const start = normalized(from), end = normalized(to);
  if (!start && !end) return [];
  return posts.filter(post => jobIsVisible(post) && post.module === 'vehicle'
    && (!start || normalized(post.from_place).includes(start))
    && (!end || normalized(post.to_place).includes(end))
    && vehicleSection(post, today) === section);
}

export function homeJobs(posts: Post[], location: string, kind: 'seeker' | 'employer') {
  const place = normalized(location);
  if (!place) return [];
  return posts.filter(post => jobIsVisible(post) && post.module === 'job'
    && post.service_type !== 'service' && post.kind === kind && normalized(post.location).includes(place));
}

// Named-area search only: an endpoint match is not proof of proximity or a local trip.
export function homeLocalVehicles(posts: Post[], area: string) {
  const terms = normalized(area).split(/[\s,]+/).filter(Boolean);
  if (!terms.length) return [];
  return posts.filter(post => jobIsVisible(post) && post.module === 'vehicle' && terms.every(term =>
    normalized([post.from_place, post.to_place, post.location, post.district, post.state].filter(Boolean).join(' ')).includes(term)));
}

/** A trip without a date counts as today's return trip. */
export function onTripDate(post: Post, date: string, today: string) {
  return !date || post.trip_date === date || (!post.trip_date && date === today);
}

// Categories use the same submitted route or named area; never infer distance/booking.
// `alongRoute` holds vehicles whose road passes through both searched towns in the travel direction.
export function homeVehicleResults(posts: Post[], selection: { from: string; to: string; area: string; date?: string | undefined; alongRoute?: { has(id: string): boolean } | undefined }, today: string, section: HomeVehicleSection | null) {
  if (section === null) return [];
  const start = normalized(selection.from), end = normalized(selection.to);
  const along: { has(id: string): boolean } = selection.alongRoute ?? new Set<string>();
  const rows = selection.area.trim() ? homeLocalVehicles(posts, selection.area) : posts.filter(post =>
    jobIsVisible(post) && post.module === 'vehicle' && Boolean(start || end)
    && (along.has(post.id) || ((!start || normalized(post.from_place).includes(start))
    && (!end || normalized(post.to_place).includes(end)))));
  return rows.filter(post => jobIsVisible(post) && onTripDate(post, selection.date ?? '', today)
    && (section === 'cars' ? isCar(post.vehicle_type) : !isCar(post.vehicle_type) && (along.has(post.id) ? section === 'return' : vehicleSection(post, today) === section)));
}

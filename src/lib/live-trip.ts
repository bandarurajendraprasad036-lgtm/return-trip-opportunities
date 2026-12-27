/** A vehicle this close to the drop point has arrived. */
export const ARRIVED_METERS = 500;
/** Starting next to the drop point (a return leg, a test) must not end the trip at once. */
export const MIN_TRIP_MS = 5 * 60_000;

export type Point = { latitude: number; longitude: number };

export function distanceMeters(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

export function hasArrived(at: Point, destination: Point | null, startedAt: string, now = Date.now()) {
  if (!destination) return false;
  if (now - new Date(startedAt).getTime() < MIN_TRIP_MS) return false;
  return distanceMeters(at, destination) <= ARRIVED_METERS;
}

export const trackPath = (postId: string) => `/track/${postId}`;

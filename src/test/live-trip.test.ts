import { describe, expect, it } from 'vitest';
import { ARRIVED_METERS, MIN_TRIP_MS, distanceMeters, hasArrived, trackPath } from '@/lib/live-trip';
import { phoneNoticeData } from '@/lib/phone-notice';

const mancherial = { latitude: 18.8756, longitude: 79.4591 };
const nearby = { latitude: 18.878, longitude: 79.4591 }; // ~270 m north
const hyderabad = { latitude: 17.385, longitude: 78.4867 };
const longAgo = new Date(Date.now() - 2 * MIN_TRIP_MS).toISOString();

describe('live trip arrival', () => {
  it('measures real distances', () => {
    expect(distanceMeters(mancherial, nearby)).toBeGreaterThan(200);
    expect(distanceMeters(mancherial, nearby)).toBeLessThan(ARRIVED_METERS);
    // About 195 km in a straight line.
    expect(distanceMeters(mancherial, hyderabad)).toBeGreaterThan(180_000);
    expect(distanceMeters(mancherial, hyderabad)).toBeLessThan(210_000);
  });

  it('arrives only within 500 m of a known destination', () => {
    expect(hasArrived(nearby, mancherial, longAgo)).toBe(true);
    expect(hasArrived(hyderabad, mancherial, longAgo)).toBe(false);
    expect(hasArrived(nearby, null, longAgo)).toBe(false);
  });

  it('does not end a trip that just started next to its destination', () => {
    expect(hasArrived(nearby, mancherial, new Date().toISOString())).toBe(false);
  });
});

describe('trip notice on the phone', () => {
  it('opens the live map and shows its own text', () => {
    const data = phoneNoticeData({ id: 'n1', message: 'మీరు బుక్ చేసిన వాహనం బయలుదేరింది', live_trip: '11111111-1111-4111-8111-111111111111' });
    expect(data.path).toBe(trackPath('11111111-1111-4111-8111-111111111111'));
    expect(data.body).toContain('బయలుదేరింది');
  });

  it('keeps other notices on the notifications list without private text', () => {
    const data = phoneNoticeData({ id: 'n2', message: 'private' });
    expect(data.path).toBe('/notifications');
    expect(data.body).not.toContain('private');
  });
});

import { describe, expect, it } from 'vitest';
import { LOCAL_RADIUS_KM, aerialKm, withinLocalRadius } from '@/lib/use-local-radius';

const mancherial = { latitude: 18.8762, longitude: 79.445 };
const srirampur = { latitude: 18.8573, longitude: 79.493 };
const karimnagar = { latitude: 18.4386, longitude: 79.1288 };
const hyderabad = { latitude: 17.385, longitude: 78.4867 };

describe('Local vehicles 20 km rule', () => {
  it('keeps Srirampur and drops Karimnagar and Hyderabad from Mancherial', () => {
    expect(aerialKm(mancherial, srirampur)).toBeLessThan(LOCAL_RADIUS_KM);
    expect(aerialKm(mancherial, karimnagar)).toBeGreaterThan(LOCAL_RADIUS_KM);
    expect(aerialKm(mancherial, hyderabad)).toBeGreaterThan(150);
  });

  it('shows only near towns, and only the searched town before the check finishes', () => {
    const rows = [{ from_place: 'Mancherial' }, { from_place: 'Srirampur' }, { from_place: 'Hyderabad' }];
    expect(withinLocalRadius(rows, 'Mancherial', new Set(['mancherial', 'srirampur'])).map(r => r.from_place)).toEqual(['Mancherial', 'Srirampur']);
    expect(withinLocalRadius(rows, 'Mancherial', undefined).map(r => r.from_place)).toEqual(['Mancherial']);
  });
});

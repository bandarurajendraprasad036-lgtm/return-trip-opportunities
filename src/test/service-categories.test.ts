import { describe, expect, it } from 'vitest';
import { filterServiceListings } from '@/lib/service-directory';
describe('Service category eligibility', () => {
  it('does not infer nearby providers from another named area', () => {
    expect(filterServiceListings([{ user_id: 'a', service: 'Plumber', category: 'Plumber', town: 'Hyderabad' }], 'Mancherial', 'Plumber')).toEqual([]);
  });
});

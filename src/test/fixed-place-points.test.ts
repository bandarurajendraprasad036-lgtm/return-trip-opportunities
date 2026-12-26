import { describe, expect, it } from 'vitest';
import { fixedPlacePoint } from '@/lib/fixed-place-points';
import { LOCAL_RADIUS_KM, aerialKm } from '@/lib/use-local-radius';

const mancherial = { latitude: 18.8644, longitude: 79.4674 };

describe('Srirampur is the Mancherial (Naspur mandal) town', () => {
  it.each(['Srirampur', 'srirampur', 'Shrirampur', 'శ్రీరాంపూర్', 'Srirampur, Mancherial', 'శ్రీరాంపూర్ మంచిర్యాల', 'Naspur', 'CCC Naspur'])('%s is within 20 km of Mancherial', name => {
    const point = fixedPlacePoint(name);
    expect(point).not.toBeNull();
    expect(aerialKm(mancherial, point!)).toBeLessThan(LOCAL_RADIUS_KM);
  });

  it('leaves other towns to the normal lookup', () => {
    expect(fixedPlacePoint('Karimnagar')).toBeNull();
    expect(fixedPlacePoint('Srirampur (Peddapalli)')).toBeNull();
  });
});

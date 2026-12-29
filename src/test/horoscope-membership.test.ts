import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Astronomy } from '../../api/_astronomy';
import { ashtakoota, chartOf, lagnaIndex } from '../../api/_matching';
import { lahiriAyanamsa } from '../../api/_panchang';
import { DEFAULT_OFFER, parseOffer } from '@/lib/horoscope-offer';

const HYDERABAD = { latitude: 17.385, longitude: 78.4867 };

describe('Lagna (Drik, Lahiri)', () => {
  it.each(['1990-01-15', '1995-04-20', '2000-07-10', '2012-12-25'])('at sunrise on %s it is the Sun\'s sign, at sunset the 7th', day => {
    const observer = new Astronomy.Observer(HYDERABAD.latitude, HYDERABAD.longitude, 0);
    const start = new Date(`${day}T00:00:00+05:30`);
    for (const [direction, offset] of [[1, 0], [-1, 6]] as const) {
      const at = new Date(Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, direction, start, 1)!.date.getTime() + 4 * 60_000);
      const sun = Math.floor((((Astronomy.SunPosition(at).elon - lahiriAyanamsa(at)) % 360) + 360) % 360 / 30);
      expect(lagnaIndex(at, HYDERABAD)).toBe((sun + offset) % 12);
    }
  });
  it('gives lagna, rashi, nakshatra and pada 1-4', () => {
    const chart = chartOf({ date: '1995-04-20', time: '10:30', place: HYDERABAD });
    expect(chart.rashiName).toBe('ధనుస్సు');
    expect(chart.nakshatraName).toBe('మూల');
    expect(chart.pada).toBeGreaterThanOrEqual(1);
    expect(chart.pada).toBeLessThanOrEqual(4);
  });
});

describe('Ashtakoota 36 gunas', () => {
  it('the 8 kootas add up and never pass their maximum', () => {
    for (let b = 0; b < 27; b += 4) for (let g = 0; g < 27; g += 5) {
      const result = ashtakoota({ nakshatra: b, rashi: Math.floor(b * 4 / 9) }, { nakshatra: g, rashi: Math.floor(g * 4 / 9) });
      expect(result.kootas.map(k => k.max)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      for (const koota of result.kootas) expect(koota.score).toBeLessThanOrEqual(koota.max);
      expect(result.total).toBe(result.kootas.reduce((sum, k) => sum + k.score, 0));
      expect(result.total).toBeLessThanOrEqual(36);
    }
  });
  it('same nakshatra is Nadi dosha; 6-8 rashis is Bhakoot dosha', () => {
    expect(ashtakoota({ rashi: 0, nakshatra: 0 }, { rashi: 0, nakshatra: 0 }).kootas[7]!.score).toBe(0);
    const sixEight = ashtakoota({ rashi: 5, nakshatra: 12 }, { rashi: 0, nakshatra: 1 });
    expect(sixEight.kootas[6]!.score).toBe(0);
    expect(sixEight.doshas.join()).toContain('భకూట');
  });
  it('Rakshasa boy with a Deva girl gets 0 Gana; same lord gets 5 Graha Maitri', () => {
    const result = ashtakoota({ rashi: 8, nakshatra: 18 }, { rashi: 11, nakshatra: 26 });
    expect(result.kootas[5]!.score).toBe(0);
    expect(result.kootas[4]!.score).toBe(5);
  });
});

describe('Yearly membership', () => {
  it('price is admin-set, ₹30 by default, and parses from older saved settings', () => {
    expect(DEFAULT_OFFER.yearly).toBe(30);
    expect(parseOffer('{"report":30}').yearly).toBe(30);
    expect(parseOffer('{"yearly":50}').yearly).toBe(50);
  });
  it('remedies and questions open with a running membership; the membership table stays server-only', () => {
    const fn = readFileSync('src/lib/horoscope.functions.ts', 'utf8');
    expect(fn).toContain("if (!data.screenshot && !until) throw new Error(NOT_PAID)");
    const sql = readFileSync('drizzle/migrations/0246_horoscope_yearly_membership.sql', 'utf8');
    expect(sql).toContain('enable row level security');
    expect(sql).toContain('revoke all on public.horoscope_memberships from anon, authenticated');
    const member = readFileSync('src/lib/horoscope-membership.functions.ts', 'utf8');
    expect(member).toContain('await requireMember(');
    expect(member.match(/await requireAdmin\(/g)).toHaveLength(2);
  });
});

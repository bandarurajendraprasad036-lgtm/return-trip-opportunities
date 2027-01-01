import { describe, expect, it } from 'vitest';
import { istMoment, lahiriAyanamsa, nakshatraIndex, nakshatraPada, rashiIndex, siderealMoon } from '../../api/_panchang';
import { birthMoment } from '../../api/_matching';

const dms = (degrees: number) => degrees * 3600;
const at = (date: string, time: string) => istMoment(date, time)!;

describe('IST birth time parsing', () => {
  it('reads the clock as UTC+05:30, not UTC', () => {
    expect(at('1974-10-22', '14:45').toISOString()).toBe('1974-10-22T09:15:00.000Z');
    expect(at('2000-01-01', '00:10').toISOString()).toBe('1999-12-31T18:40:00.000Z');
    expect(birthMoment({ date: '1974-10-22', time: '14:45' }).toISOString()).toBe('1974-10-22T09:15:00.000Z');
  });
  it('uses noon IST without a time and rejects impossible values', () => {
    expect(istMoment('1974-10-22')!.toISOString()).toBe('1974-10-22T06:30:00.000Z');
    expect(istMoment('1974-02-30', '10:00')).toBeNull();
    expect(istMoment('1974-10-22', '24:00')).toBeNull();
    expect(istMoment('22-10-1974', '10:00')).toBeNull();
  });
});

describe('Lahiri (Chitrapaksha) ayanamsa', () => {
  it('matches the 1956 ICRC definition and its precession', () => {
    expect(Math.abs(dms(lahiriAyanamsa(new Date('1956-03-21T00:00:00Z'))) - dms(23 + 15 / 60 + 0.658 / 3600))).toBeLessThan(1.5);
    expect(Math.abs(dms(lahiriAyanamsa(at('1974-10-22', '14:45'))) - dms(23 + 30 / 60 + 35 / 3600))).toBeLessThan(2);
    expect(Math.abs(dms(lahiriAyanamsa(new Date('2000-01-01T12:00:00Z'))) - dms(23 + 51 / 60 + 42 / 3600))).toBeLessThan(2);
  });
});

describe('Moon nakshatra and pada near a boundary (22 Oct 1974, Dhanu)', () => {
  // The sidereal Moon crosses 266°40' (Purvashadha 4 → Uttarashadha 1) at about 13:05:13 IST that day.
  it('is Purvashadha pada 4 before 13:05 IST', () => {
    const moment = at('1974-10-22', '13:00');
    expect(nakshatraIndex(moment)).toBe(19);
    expect(nakshatraPada(moment)).toBe(4);
    expect(rashiIndex(moment)).toBe(8);
  });
  it('is Uttarashadha pada 1, still Dhanu, at 14:45 IST', () => {
    const moment = at('1974-10-22', '14:45');
    expect(Math.abs(dms(siderealMoon(moment)) - dms(267 + 29 / 60 + 49 / 3600))).toBeLessThan(10);
    expect(nakshatraIndex(moment)).toBe(20);
    expect(nakshatraPada(moment)).toBe(1);
    expect(rashiIndex(moment)).toBe(8);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { grahaSigns, istClock, panchangFor, panchangNotice } from '@/lib/panchang';
import { chartFacts, horoscopeInstructions, whatsappChunks } from '../../api/_horoscope';
import { panchangWindowOpen } from '@/lib/panchang-notices.server';
import { isFreeCode } from '@/lib/horoscope-code.server';
import { indianMobile, parseOffer } from '@/lib/horoscope-offer';
import { BIODATA_STORAGE_KEY, displayValue, hasDetails, loadBiodata, saveBiodata } from '@/lib/biodata';

describe('panchang', () => {
  it('matches the published panchang for Diwali 2024 (Amavasya till ~6:16 PM, Swati till ~3:31 AM)', () => {
    const p = panchangFor('2024-11-01');
    expect(p.tithi.name).toBe('అమావాస్య');
    expect(p.tithi.paksha).toBe('కృష్ణ పక్షం');
    expect(p.nakshatra.en).toBe('Swati');
    expect(istClock(p.tithi.ends!, p.day)).toMatch(/^6:1[5-8] PM$/);
    expect(istClock(p.nakshatra.ends!, p.day)).toMatch(/^రేపు 3:(29|3[0-3]) AM$/);
  });

  it('builds the 5 AM notice in Telugu with tithi, nakshatra and Moon sign', () => {
    const text = panchangNotice(panchangFor('2024-11-01'));
    expect(text).toContain('అమావాస్య');
    expect(text).toContain('నక్షత్రం: స్వాతి');
    expect(text).toContain('చంద్ర రాశి: తుల');
  });

  it('gives nine grahas with Rahu and Ketu opposite', () => {
    const signs = grahaSigns(new Date('2024-11-01T06:00:00+05:30'));
    expect(signs).toHaveLength(9);
    const rahu = signs.find(s => s.en === 'Rahu')!;
    const ketu = signs.find(s => s.en === 'Ketu')!;
    expect(rahu.rashiEn).toBe('Meena (Pisces)');
    expect(ketu.rashiEn).toBe('Kanya (Virgo)');
  });

  it('sends only between 5:00 and 6:59 IST', () => {
    expect(panchangWindowOpen(new Date('2026-12-28T04:59:00+05:30'))).toBe(false);
    expect(panchangWindowOpen(new Date('2026-12-28T05:00:00+05:30'))).toBe(true);
    expect(panchangWindowOpen(new Date('2026-12-28T06:59:00+05:30'))).toBe(true);
    expect(panchangWindowOpen(new Date('2026-12-28T07:00:00+05:30'))).toBe(false);
  });
});

describe('AI horoscope', () => {
  it('accepts GAYATRI1 / gayatri1 / GAYATRIONE only', () => {
    expect(isFreeCode('GAYATRI1')).toBe(true);
    expect(isFreeCode(' gayatri1 ')).toBe(true);
    expect(isFreeCode('GayatriOne')).toBe(true);
    expect(isFreeCode('GAYATRI2')).toBe(false);
    expect(isFreeCode('')).toBe(false);
  });

  it('normalises Indian mobiles and rejects others', () => {
    expect(indianMobile('+91 70324 36036')).toBe('7032436036');
    expect(indianMobile('07032436036')).toBe('7032436036');
    expect(indianMobile('5032436036')).toBeNull();
    expect(indianMobile('12345')).toBeNull();
  });

  it('falls back to ₹50 / ₹20 when the admin setting is missing or broken', () => {
    expect(parseOffer(null)).toEqual({ local: 50, outside: 20, qr: '' });
    expect(parseOffer('not json')).toEqual({ local: 50, outside: 20, qr: '' });
    expect(parseOffer('{"local":"60","outside":25}')).toEqual({ local: 60, outside: 25, qr: '' });
  });

  it('writes in the chosen language with the three requested parts and gentle, free remedies', () => {
    const te = horoscopeInstructions('te');
    expect(te).toContain('simple, everyday Telugu');
    expect(te).toMatch(/Today's and this week's Rashi phalalu/);
    expect(te).toMatch(/Graha doshas, only if/);
    expect(te).toMatch(/Abhishekam to Lord Shiva, Navagraha pradakshina/);
    expect(te).toMatch(/Never suggest expensive rituals, gemstones, paid poojas/);
    expect(horoscopeInstructions('hi')).toContain('simple, everyday Hindi');
    expect(horoscopeInstructions('xx')).toContain('simple, everyday Telugu');
  });

  it('gives the AI computed chart facts, preferring the rashi the member gave', () => {
    const facts = chartFacts({ id: 'x', full_name: 'రాము', birth_date: '1990-05-15', birth_time: '06:30', birth_place: 'మంచిర్యాల', rashi: 'మేషం', language: 'te' }, '2024-11-01');
    expect(facts).toContain('Name: రాము');
    expect(facts).toContain('Rashi the member says they have: మేషం');
    expect(facts).toMatch(/Computed Janma Nakshatra: \w+/);
    expect(facts).toContain('Today (2024-11-01): Krishna Paksha Amavasya, nakshatra Swati');
  });

  it('splits long reports under the WhatsApp limit at line breaks', () => {
    const report = Array.from({ length: 120 }, (_, i) => `• వరుస ${i} ${'అ'.repeat(40)}`).join('\n');
    const chunks = whatsappChunks(report);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every(c => c.length <= 3500)).toBe(true);
    expect(chunks.join('\n')).toBe(report);
  });
});

describe('biodata storage', () => {
  beforeEach(() => window.localStorage.clear());

  it('keeps each tab on this phone and reads it back for editing', () => {
    saveBiodata({ marriage: { fullName: 'సీత', birthDate: '1998-02-03' }, job: { skills: 'Excel' } });
    const back = loadBiodata();
    expect(back.marriage['fullName']).toBe('సీత');
    expect(back.job['skills']).toBe('Excel');
  });

  it('ignores damaged saved data instead of crashing', () => {
    window.localStorage.setItem(BIODATA_STORAGE_KEY, '{"marriage":{"fullName":5,"height":"5.6"},"job":"x"}');
    expect(loadBiodata()).toEqual({ marriage: { height: '5.6' }, job: {} });
    window.localStorage.setItem(BIODATA_STORAGE_KEY, 'broken');
    expect(loadBiodata()).toEqual({ marriage: {}, job: {} });
  });

  it('shows dates as DD-MM-YYYY and times on a 12-hour clock; a photo alone is not details', () => {
    expect(displayValue('date', '1998-02-03')).toBe('03-02-1998');
    expect(displayValue('time', '18:05')).toBe('6:05 PM');
    expect(hasDetails({ photo: 'data:image/jpeg;base64,x' })).toBe(false);
    expect(hasDetails({ fullName: 'సీత' })).toBe(true);
  });
});

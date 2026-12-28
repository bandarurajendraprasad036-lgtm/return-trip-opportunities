import { createRequire } from 'node:module';
import type * as AstronomyEngine from 'astronomy-engine';

// The package's ESM file (`esm/astronomy.js`) has no "type": "module" of its own, so Vercel's Node loads it as
// CommonJS and every function importing it crashed (FUNCTION_INVOCATION_FAILED). Its CommonJS build loads cleanly.
const Astronomy = createRequire(import.meta.url)('astronomy-engine') as typeof AstronomyEngine;

/** Mancherial, Telangana: the reference town for sunrise (tithi and nakshatra are read at local sunrise). */
export const MANCHERIAL = { latitude: 18.8679, longitude: 79.4639 } as const;

export const TITHI_NAMES = ['పాడ్యమి', 'విదియ', 'తదియ', 'చవితి', 'పంచమి', 'షష్ఠి', 'సప్తమి', 'అష్టమి', 'నవమి', 'దశమి', 'ఏకాదశి', 'ద్వాదశి', 'త్రయోదశి', 'చతుర్దశి'] as const;
export const TITHI_NAMES_EN = ['Pratipada', 'Dvitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami', 'Ashtami', 'Navami', 'Dashami', 'Ekadashi', 'Dvadashi', 'Trayodashi', 'Chaturdashi'] as const;
export const NAKSHATRA_NAMES = ['అశ్విని', 'భరణి', 'కృత్తిక', 'రోహిణి', 'మృగశిర', 'ఆర్ద్ర', 'పునర్వసు', 'పుష్యమి', 'ఆశ్లేష', 'మఖ', 'పుబ్బ', 'ఉత్తర', 'హస్త', 'చిత్త', 'స్వాతి', 'విశాఖ', 'అనూరాధ', 'జ్యేష్ఠ', 'మూల', 'పూర్వాషాఢ', 'ఉత్తరాషాఢ', 'శ్రవణం', 'ధనిష్ఠ', 'శతభిషం', 'పూర్వాభాద్ర', 'ఉత్తరాభాద్ర', 'రేవతి'] as const;
export const NAKSHATRA_NAMES_EN = ['Ashwini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra', 'Punarvasu', 'Pushya', 'Ashlesha', 'Magha', 'Purva Phalguni', 'Uttara Phalguni', 'Hasta', 'Chitra', 'Swati', 'Vishakha', 'Anuradha', 'Jyeshtha', 'Mula', 'Purva Ashadha', 'Uttara Ashadha', 'Shravana', 'Dhanishta', 'Shatabhisha', 'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati'] as const;
export const RASHI_NAMES = ['మేషం', 'వృషభం', 'మిథునం', 'కర్కాటకం', 'సింహం', 'కన్య', 'తుల', 'వృశ్చికం', 'ధనుస్సు', 'మకరం', 'కుంభం', 'మీనం'] as const;
export const RASHI_NAMES_EN = ['Mesha (Aries)', 'Vrishabha (Taurus)', 'Mithuna (Gemini)', 'Karkataka (Cancer)', 'Simha (Leo)', 'Kanya (Virgo)', 'Tula (Libra)', 'Vrishchika (Scorpio)', 'Dhanu (Sagittarius)', 'Makara (Capricorn)', 'Kumbha (Aquarius)', 'Meena (Pisces)'] as const;

const NAKSHATRA_SPAN = 360 / 27;
const IST_OFFSET_MS = 5.5 * 3_600_000;

const julianCenturies = (date: Date) => (date.getTime() / 86_400_000 + 2440587.5 - 2451545.0) / 36525;

/** Lahiri (Chitrapaksha) ayanamsa in degrees; linear form, accurate to well under a minute of arc this century. */
export function lahiriAyanamsa(date: Date) {
  return 23.85306 + 1.39722 * julianCenturies(date);
}

const wrap = (degrees: number) => ((degrees % 360) + 360) % 360;

/** Moon minus Sun ecliptic longitude: one tithi per 12 degrees (ayanamsa cancels out). */
export const elongation = (date: Date) => Astronomy.MoonPhase(date);

export function siderealMoon(date: Date) {
  return wrap(Astronomy.EclipticGeoMoon(date).lon - lahiriAyanamsa(date));
}

export const tithiIndex = (date: Date) => Math.min(29, Math.floor(elongation(date) / 12));
export const nakshatraIndex = (date: Date) => Math.min(26, Math.floor(siderealMoon(date) / NAKSHATRA_SPAN));
export const rashiIndex = (date: Date) => Math.min(11, Math.floor(siderealMoon(date) / 30));

export function tithiLabel(index: number) {
  const shukla = index < 15;
  const day = index % 15;
  const name = day === 14 ? (shukla ? 'పౌర్ణమి' : 'అమావాస్య') : TITHI_NAMES[day]!;
  const en = day === 14 ? (shukla ? 'Purnima' : 'Amavasya') : TITHI_NAMES_EN[day]!;
  return { paksha: shukla ? 'శుక్ల పక్షం' : 'కృష్ణ పక్షం', pakshaEn: shukla ? 'Shukla Paksha' : 'Krishna Paksha', name, en };
}

/** Sunrise for an Indian calendar day (YYYY-MM-DD, IST) at the given place; 06:00 IST if the search fails. */
export function sunriseOn(day: string, place: { latitude: number; longitude: number } = MANCHERIAL) {
  const midnight = new Date(Date.parse(`${day}T00:00:00+05:30`));
  const observer = new Astronomy.Observer(place.latitude, place.longitude, 0);
  const rise = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, +1, midnight, 1);
  return rise ? rise.date : new Date(midnight.getTime() + 6 * 3_600_000);
}

/** First minute after `from` when `index(from)` changes, searched up to `hours` ahead. */
function nextChange(from: Date, index: (date: Date) => number, hours: number) {
  const start = index(from);
  let low = from.getTime();
  let high = low;
  const step = 30 * 60_000;
  for (let t = low + step; t <= low + hours * 3_600_000; t += step) {
    if (index(new Date(t)) !== start) { high = t; break; }
    low = t;
  }
  if (high === from.getTime()) return null;
  while (high - low > 60_000) {
    const mid = Math.floor((low + high) / 2);
    if (index(new Date(mid)) === start) low = mid; else high = mid;
  }
  return new Date(high);
}

export type Panchang = {
  day: string;
  sunrise: Date;
  tithi: { index: number; paksha: string; pakshaEn: string; name: string; en: string; ends: Date | null };
  nakshatra: { index: number; name: string; en: string; ends: Date | null };
  rashi: { index: number; name: string; en: string };
};

/** Tithi, nakshatra and Moon sign at sunrise of an Indian day, with the time each one ends. */
export function panchangFor(day: string, place: { latitude: number; longitude: number } = MANCHERIAL): Panchang {
  const sunrise = sunriseOn(day, place);
  const t = tithiIndex(sunrise);
  const n = nakshatraIndex(sunrise);
  const r = rashiIndex(sunrise);
  const tithiEnd = Astronomy.SearchMoonPhase(((t + 1) * 12) % 360, sunrise, 3);
  return {
    day,
    sunrise,
    tithi: { index: t, ...tithiLabel(t), ends: tithiEnd ? tithiEnd.date : null },
    nakshatra: { index: n, name: NAKSHATRA_NAMES[n]!, en: NAKSHATRA_NAMES_EN[n]!, ends: nextChange(sunrise, nakshatraIndex, 30) },
    rashi: { index: r, name: RASHI_NAMES[r]!, en: RASHI_NAMES_EN[r]! },
  };
}

const GRAHAS = [
  { body: Astronomy.Body.Sun, name: 'సూర్యుడు', en: 'Sun' },
  { body: Astronomy.Body.Moon, name: 'చంద్రుడు', en: 'Moon' },
  { body: Astronomy.Body.Mars, name: 'కుజుడు', en: 'Mars' },
  { body: Astronomy.Body.Mercury, name: 'బుధుడు', en: 'Mercury' },
  { body: Astronomy.Body.Jupiter, name: 'గురువు', en: 'Jupiter' },
  { body: Astronomy.Body.Venus, name: 'శుక్రుడు', en: 'Venus' },
  { body: Astronomy.Body.Saturn, name: 'శని', en: 'Saturn' },
] as const;

/** Sidereal (Lahiri) sign of each graha, Rahu and Ketu (mean node) at a moment. */
export function grahaSigns(date: Date) {
  const ayanamsa = lahiriAyanamsa(date);
  const sign = (name: string, en: string, index: number) => ({ name, en, rashi: RASHI_NAMES[index]!, rashiEn: RASHI_NAMES_EN[index]! });
  const signs = GRAHAS.map(g => {
    const tropical = g.body === Astronomy.Body.Moon ? Astronomy.EclipticGeoMoon(date).lon : Astronomy.Ecliptic(Astronomy.GeoVector(g.body, date, true)).elon;
    return sign(g.name, g.en, Math.floor(wrap(tropical - ayanamsa) / 30));
  });
  const rahu = Math.floor(wrap(125.04452 - 1934.136261 * julianCenturies(date) - ayanamsa) / 30);
  signs.push(sign('రాహువు', 'Rahu', rahu), sign('కేతువు', 'Ketu', (rahu + 6) % 12));
  return signs;
}

/** "11:42 PM" style IST clock text; "రేపు" (tomorrow) when it falls on a later Indian day. */
export function istClock(date: Date, day: string) {
  const local = new Date(date.getTime() + IST_OFFSET_MS);
  const hours = local.getUTCHours();
  const minutes = String(local.getUTCMinutes()).padStart(2, '0');
  const text = `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`;
  return local.toISOString().slice(0, 10) > day ? `రేపు ${text}` : text;
}

/** The 5 AM phone notice text. */
export function panchangNotice(p: Panchang) {
  const tithiEnd = p.tithi.ends ? ` (${istClock(p.tithi.ends, p.day)} వరకు)` : '';
  const starEnd = p.nakshatra.ends ? ` (${istClock(p.nakshatra.ends, p.day)} వరకు)` : '';
  return `శుభోదయం! నేటి పంచాంగం: ${p.tithi.paksha} ${p.tithi.name}${tithiEnd} · నక్షత్రం: ${p.nakshatra.name}${starEnd} · చంద్ర రాశి: ${p.rashi.name}`;
}

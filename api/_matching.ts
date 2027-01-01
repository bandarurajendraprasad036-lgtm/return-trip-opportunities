import { Astronomy } from './_astronomy.js';
import { NAKSHATRA_NAMES, RASHI_NAMES, istMoment, nakshatraIndex, rashiIndex, siderealFromTrue, siderealMoon, tithiIndex, tithiLabel } from './_panchang.js';

/**
 * Lagna, Janma rashi, nakshatra-pada and the Ashtakoota (36 guna) marriage match. Positions are Drik (modern
 * ephemeris, astronomy-engine), sidereal by Lahiri (Chitra Paksha) ayanamsa; the koota tables follow BPHS and the
 * usual Telugu panchangam practice. Count of girl → boy is used for Tara and Bhakoot, as is customary.
 */
export type Place = { latitude: number; longitude: number };
export type BirthInput = { date: string; time: string; place: Place };

const DEG = Math.PI / 180;
const wrap = (degrees: number) => ((degrees % 360) + 360) % 360;
const PADA_SPAN = 360 / 108;

export const VARA_NAMES = ['ఆదివారం', 'సోమవారం', 'మంగళవారం', 'బుధవారం', 'గురువారం', 'శుక్రవారం', 'శనివారం'];

/** Sidereal ascendant sign (0 = Mesha) at a moment and place. */
export function lagnaIndex(date: Date, place: Place) {
  const time = Astronomy.MakeTime(date);
  const localSidereal = wrap(Astronomy.SiderealTime(time) * 15 + place.longitude) * DEG;
  const obliquity = Astronomy.e_tilt(time).tobl * DEG;
  const latitude = place.latitude * DEG;
  const tropical = wrap(Math.atan2(Math.cos(localSidereal), -(Math.sin(localSidereal) * Math.cos(obliquity) + Math.tan(latitude) * Math.sin(obliquity))) / DEG);
  // Apparent sidereal time and true obliquity give the ascendant on the true equinox of date.
  return Math.floor(siderealFromTrue(tropical, date) / 30);
}

/** Birth date and time read strictly as IST (UTC+05:30); an invalid value stays an Invalid Date, never a shifted one. */
export const birthMoment = (birth: Pick<BirthInput, 'date' | 'time'>) => istMoment(birth.date, birth.time) ?? new Date(Number.NaN);

/** The three things a marriage match starts from, for one person. */
export function chartOf(birth: BirthInput) {
  const at = birthMoment(birth);
  const moon = siderealMoon(at);
  const nakshatra = nakshatraIndex(at);
  const rashi = rashiIndex(at);
  const lagna = lagnaIndex(at, birth.place);
  return {
    lagna, lagnaName: RASHI_NAMES[lagna]!, rashi, rashiName: RASHI_NAMES[rashi]!,
    nakshatra, nakshatraName: NAKSHATRA_NAMES[nakshatra]!, pada: (Math.floor(moon / PADA_SPAN) % 4) + 1,
    tithi: tithiLabel(tithiIndex(at)),
  };
}
export type Chart = ReturnType<typeof chartOf>;

// Varna by rashi: 3 Brahmana, 2 Kshatriya, 1 Vaishya, 0 Shudra.
const VARNA = [2, 1, 0, 3, 2, 1, 0, 3, 2, 1, 0, 3];
// Vashya (BPHS): the signs each sign holds in vashya.
const VASHYA: number[][] = [[4, 7], [3, 6], [5], [7, 8], [6], [11, 2], [9, 5], [3], [11], [0, 10], [0], [9]];
// Yoni animal of each nakshatra and the 14×14 yoni score table.
const YONI = [0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1];
const YONI_SCORE = [
  [4, 2, 2, 3, 2, 2, 2, 1, 0, 1, 3, 3, 2, 1],
  [2, 4, 3, 3, 2, 2, 2, 2, 3, 1, 2, 3, 2, 0],
  [2, 3, 4, 2, 1, 2, 1, 3, 3, 1, 2, 0, 3, 1],
  [3, 3, 2, 4, 2, 1, 1, 1, 1, 2, 2, 2, 0, 2],
  [2, 2, 1, 2, 4, 2, 1, 2, 2, 1, 0, 2, 1, 1],
  [2, 2, 2, 1, 2, 4, 0, 2, 2, 1, 3, 3, 2, 1],
  [2, 2, 1, 1, 1, 0, 4, 2, 2, 2, 2, 2, 1, 2],
  [1, 2, 3, 1, 2, 2, 2, 4, 3, 0, 3, 2, 2, 1],
  [0, 3, 3, 1, 2, 2, 2, 3, 4, 1, 2, 2, 2, 1],
  [1, 1, 1, 2, 1, 1, 2, 0, 1, 4, 1, 1, 2, 1],
  [3, 2, 2, 2, 0, 3, 2, 3, 2, 1, 4, 2, 2, 1],
  [3, 3, 0, 2, 2, 3, 2, 2, 2, 1, 2, 4, 3, 2],
  [2, 2, 3, 0, 1, 2, 1, 2, 2, 2, 2, 3, 4, 2],
  [1, 0, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 2, 4],
];
// Rashi lords: 0 Sun, 1 Moon, 2 Mars, 3 Mercury, 4 Jupiter, 5 Venus, 6 Saturn.
const LORD = [2, 5, 3, 1, 0, 3, 5, 2, 4, 6, 6, 4];
// Natural friendship (BPHS): 1 friend, 0 neutral, -1 enemy; FRIENDSHIP[a][b] is how a sees b.
const FRIENDSHIP = [
  [1, 1, 1, 0, 1, -1, -1],
  [1, 1, 0, 1, 0, 0, 0],
  [1, 1, 1, -1, 1, 0, 0],
  [1, -1, 0, 1, 0, 1, 0],
  [1, 1, 1, -1, 1, -1, 0],
  [-1, -1, 0, 1, 0, 1, 1],
  [-1, -1, -1, 1, 0, 1, 1],
];
// Gana: 0 Deva, 1 Manushya, 2 Rakshasa. GANA_SCORE[boy][girl].
const GANA = [0, 1, 2, 1, 0, 1, 0, 0, 2, 2, 1, 1, 0, 2, 0, 2, 0, 2, 2, 1, 1, 0, 2, 2, 1, 1, 0];
const GANA_SCORE = [[6, 5, 1], [6, 6, 0], [0, 0, 6]];
// Nadi: 0 Adi, 1 Madhya, 2 Antya.
const NADI = [0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 0, 0, 1, 2];

const count = (from: number, to: number, size: number) => ((to - from + size) % size) + 1;

function grahaMaitri(boyRashi: number, girlRashi: number) {
  const a = LORD[boyRashi]!, b = LORD[girlRashi]!;
  if (a === b) return 5;
  const pair = [FRIENDSHIP[a]![b]!, FRIENDSHIP[b]![a]!].sort().join(',');
  return ({ '1,1': 5, '0,1': 4, '0,0': 3, '-1,1': 1, '-1,0': 0.5, '-1,-1': 0 } as Record<string, number>)[pair] ?? 0;
}

function vashya(boyRashi: number, girlRashi: number) {
  if (boyRashi === girlRashi) return 2;
  const boyHolds = VASHYA[boyRashi]!.includes(girlRashi), girlHolds = VASHYA[girlRashi]!.includes(boyRashi);
  return boyHolds && girlHolds ? 2 : boyHolds || girlHolds ? 1 : 0;
}

/** Good taras are every count except the 3rd, 5th and 7th (Vipat, Pratyak, Naidhana). */
const goodTara = (from: number, to: number) => ![3, 5, 7].includes(((count(from, to, 27) - 1) % 9) + 1);

export const KOOTA_NAMES = [
  { name: 'వర్ణ', max: 1 }, { name: 'వశ్య', max: 2 }, { name: 'తారా', max: 3 }, { name: 'యోని', max: 4 },
  { name: 'గ్రహ మైత్రి', max: 5 }, { name: 'గణ', max: 6 }, { name: 'భకూట (రాశి)', max: 7 }, { name: 'నాడి', max: 8 },
] as const;

/** All 8 kootas, the total out of 36 and the doshas worth naming. */
export function ashtakoota(boy: Pick<Chart, 'rashi' | 'nakshatra'>, girl: Pick<Chart, 'rashi' | 'nakshatra'>) {
  const bhakootCount = count(girl.rashi, boy.rashi, 12);
  const scores = [
    VARNA[boy.rashi]! >= VARNA[girl.rashi]! ? 1 : 0,
    vashya(boy.rashi, girl.rashi),
    (goodTara(girl.nakshatra, boy.nakshatra) ? 1.5 : 0) + (goodTara(boy.nakshatra, girl.nakshatra) ? 1.5 : 0),
    YONI_SCORE[YONI[boy.nakshatra]!]![YONI[girl.nakshatra]!]!,
    grahaMaitri(boy.rashi, girl.rashi),
    GANA_SCORE[GANA[boy.nakshatra]!]![GANA[girl.nakshatra]!]!,
    [1, 7, 3, 11, 4, 10].includes(bhakootCount) ? 7 : 0,
    NADI[boy.nakshatra] === NADI[girl.nakshatra] ? 0 : 8,
  ];
  const kootas = KOOTA_NAMES.map((koota, index) => ({ ...koota, score: scores[index]! }));
  const total = scores.reduce((sum, score) => sum + score, 0);
  const doshas = [
    scores[7] === 0 ? 'నాడి దోషం (ఇద్దరిదీ ఒకే నాడి)' : '',
    scores[6] === 0 ? 'భకూట దోషం (రాశుల మధ్య 2-12 / 5-9 / 6-8 స్థానం)' : '',
    scores[5] === 0 ? 'గణ దోషం' : '',
  ].filter(Boolean);
  const verdict = total >= 28 ? 'చాలా మంచి పొంతన' : total >= 18 ? 'మంచి పొంతన (వివాహానికి అంగీకారయోగ్యం)' : 'పొంతన తక్కువ: పెద్దలు / పురోహితుల సలహా తీసుకోండి';
  return { kootas, total, doshas, verdict };
}

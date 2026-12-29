// No imports: the website's browser code uses these too.
export const RASHI_YEAR = 2027;
/** The 12 rashis in order (Mesha = 0), with the spellings people actually type. */
export const RASHI_LABELS = ['మేష', 'వృషభ', 'మిథున', 'కర్కాటక', 'సింహ', 'కన్య', 'తుల', 'వృశ్చిక', 'ధనస్సు', 'మకర', 'కుంభ', 'మీన'] as const;

const ALIASES: string[][] = [
  ['మేష', 'మేషం', 'mesha', 'mesham', 'mesh', 'aries'],
  ['వృషభ', 'వృషభం', 'vrishabha', 'vrushabha', 'vrushabham', 'vrishabham', 'taurus'],
  ['మిథున', 'మిథునం', 'మిధున', 'మిధునం', 'mithuna', 'mithunam', 'midhunam', 'gemini'],
  ['కర్కాటక', 'కర్కాటకం', 'కర్కటక', 'karkataka', 'karkatakam', 'karka', 'kataka', 'cancer'],
  ['సింహ', 'సింహం', 'simha', 'simham', 'singh', 'leo'],
  ['కన్య', 'కన్యా', 'kanya', 'virgo'],
  ['తుల', 'తులా', 'tula', 'thula', 'libra'],
  ['వృశ్చిక', 'వృశ్చికం', 'vrischika', 'vruschika', 'vrischikam', 'vruschikam', 'scorpio'],
  ['ధనస్సు', 'ధనుస్సు', 'ధనుస్', 'ధను', 'ధనుర్', 'dhanu', 'dhanus', 'dhanussu', 'dhanassu', 'sagittarius'],
  ['మకర', 'మకరం', 'makara', 'makaram', 'capricorn'],
  ['కుంభ', 'కుంభం', 'kumbha', 'kumbham', 'aquarius'],
  ['మీన', 'మీనం', 'meena', 'meenam', 'mina', 'pisces'],
];

/** "ధనస్సు రాశి", "dhanu rasi", "Sagittarius" → 8. Null when no rashi is named. */
export function findRashi(text: string): number | null {
  const words = text.normalize('NFC').toLowerCase().replace(/[\u200c\u200d]/g, '').replace(/రాశి|రాశీ|rasi|raasi|rashi|raashi/g, ' ')
    .split(/[^\p{L}\p{M}]+/u).filter(Boolean);
  for (const word of words) {
    const index = ALIASES.findIndex(names => names.includes(word));
    if (index >= 0) return index;
  }
  // Longer typed forms such as "ధనస్సురాశి" or "makararasi".
  const joined = words.join('');
  const index = ALIASES.findIndex(names => names.some(name => name.length >= 3 && joined.startsWith(name)));
  return index >= 0 ? index : null;
}

export const rashiLabel = (index: number) => `${RASHI_LABELS[index] ?? ''} రాశి`;

/** The message the site's WhatsApp button types: "2027 ధనస్సు రాశి ఫలాలు కావాలి". */
export const rashiRequestText = (index: number) => `${RASHI_YEAR} ${rashiLabel(index)} ఫలాలు కావాలి`;

/**
 * A WhatsApp message asking for one rashi's phalalu: "2027 తులా రాశి ఫలాలు కావాలి", "తుల రాశి ఫలాలు", "2027 dhanu
 * rasi phalalu". It must name a rashi and ask for ఫలాలు; the year is optional (the answer is always the 2027 one).
 */
export function parseRashiRequest(text: string): number | null {
  if (text.length > 120 || !/ఫలాల|ఫలితాల|ఫలం|phalalu|palalu|phalitalu|rasi\s*phal|rashi\s*phal|horoscope/i.test(text)) return null;
  return findRashi(text.replace(/\d+/g, ' '));
}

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

export const SAMVATSARA = 'శ్రీ పరాభవ నామ సంవత్సరం';

/** The Telugu panchangam's ఆదాయం-వ్యయం and రాజపూజ్యం-అవమానం for each rashi this year (Mesha = 0), as given by the admin. */
export const RASHI_PANCHANGAM: ReadonlyArray<{ aadayam: number; vyayam: number; rajapujyam: number; avamanam: number }> = [
  { aadayam: 5, vyayam: 5, rajapujyam: 3, avamanam: 1 },
  { aadayam: 14, vyayam: 11, rajapujyam: 6, avamanam: 1 },
  { aadayam: 2, vyayam: 11, rajapujyam: 2, avamanam: 4 },
  { aadayam: 11, vyayam: 8, rajapujyam: 5, avamanam: 4 },
  { aadayam: 14, vyayam: 2, rajapujyam: 1, avamanam: 7 },
  { aadayam: 2, vyayam: 11, rajapujyam: 4, avamanam: 7 },
  { aadayam: 14, vyayam: 11, rajapujyam: 7, avamanam: 7 },
  { aadayam: 5, vyayam: 5, rajapujyam: 3, avamanam: 3 },
  { aadayam: 8, vyayam: 11, rajapujyam: 6, avamanam: 3 },
  { aadayam: 11, vyayam: 5, rajapujyam: 2, avamanam: 6 },
  { aadayam: 11, vyayam: 5, rajapujyam: 5, avamanam: 6 },
  { aadayam: 8, vyayam: 11, rajapujyam: 1, avamanam: 2 },
];

export const panchangamLine = (index: number) => {
  const p = RASHI_PANCHANGAM[index];
  return p ? `💰 ఆదాయం - ${p.aadayam}, వ్యయం - ${p.vyayam} | 👑 రాజపూజ్యం - ${p.rajapujyam}, అవమానం - ${p.avamanam}` : '';
};

/** Opens every message shared from the visitor's own WhatsApp (rashi phalalu, AI jathakam); the owner's exact text. */
export const GAYATRI_PROMO = `🚗💥 Up to 70% డిస్కౌంట్‌తో గూడ్స్ రిటర్న్ వెహికల్స్ — 
రిటర్న్ వెహికల్స్‌ను నేరుగా ముందే బుక్ చేసుకోండి. Upto 70% వరకు ఆదా చేసుకోండి!.
10,000 కిరాయి ఉన్న వెహికల్ 3000/- నుండి 5000/- లకే 💸

🌟 గాయత్రి వన్ (Gayatri One) లో మీకు లభించే A-to-Z సేవలు:
✅ రిటర్న్ వెహికల్స్ (Up to 70% Discount - 24/7 Updates) — వెహికల్ ఓనర్స్‌కు లక్షల రూపాయల విలువైన రిటర్న్ వెహికల్ కిరాయిలు!

✅ పెళ్లి / జాబ్ బయోడేటా పూర్తిగా ఉచితంగా (PDF తో సహా)

✅ సర్వీస్ ప్రొవైడర్స్ (ప్లంబర్, ఎలక్ట్రీషియన్, డ్రైవర్స్ లాంటి 15 సేవలు — మీరు ఒక్కసారి గంట కొడితే 10 మందికి మీ నోటిఫికేషన్(మెసేజ్) వెళ్తుంది 🔧

✅ ఉచిత జాబ్ పోస్టింగ్ & జాబ్ అప్లై — షాపు, కంపెనీ యజమానులు మరియు జాబ్ ఇవ్వాలనుకునే వారికి 6 నెలల్లో ₹6,000 విలువచేసే 3 జాబ్ యాడ్స్ ఉచితం! మీరు జాబ్ ఇవ్వాలన్నా, జాబ్ తీసుకోవాలన్నా ఒక్కసారి ఎంటర్ చేస్తే ఆటోమేటిక్‌గా నోటిఫికేషన్ వెళ్తుంది 💼

✅ నిత్య తిథి-వారం-నక్షత్రం & AI జాతకం 

🌐 పూర్తి వివరాల కోసం ఇక్కడ క్లిక్ చేయండి: https://gayatrione.com

సైట్ ఓపెన్ అయిన తర్వాత మీకు ఏ డౌట్ ఉన్నా కూడా గంట క్రింద ఉన్న 'మా సంస్థతో చాట్ చేయండి' ఆప్షన్ టచ్ చేస్తే మొత్తం అర్థమవుతుంది.

-----------------------------------`;

/** Gayatri One services first, then the rashi phalalu or jathakam below the line. */
export const withPromo = (body: string) => `${GAYATRI_PROMO}\n${body.trim()}`;

/** The visitor's own WhatsApp (they pick the contact): free, unlimited, nothing to do with Authkey. */
export const ownWhatsappLink = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

export const GAYATRI_WHATSAPP_NUMBER = '917995799088';
/**
 * Gayatri One's own WhatsApp chat with the text typed. When the member presses Send, the Authkey webhook
 * (/api/whatsapp/webhook) keeps their number and name and replies automatically, opening the free 24-hour window.
 */
export const gayatriWhatsappLink = (text: string) => `https://wa.me/${GAYATRI_WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;

export const jathakamShareText = (name: string, report: string) => withPromo(`🔔 ${name} గారి 2027 AI జాతకం\n\n${report}`);

/** Closes every free rashi phalalu and free jathakam message. */
export const JATHAKAM_OFFER = `---
🔮 ప్రత్యేక గమనిక:
ఈ సంవత్సరంలో మీ జాతక చక్రంలోని గ్రహ దోషాలు, సమస్యలు మరియు వాటి నివారణలు (పరిహారాలు), అలాగే మీ వివాహ లగ్న-గణ పొంతనలు మరియు నిత్య తిథి-వారం-నక్షత్ర వివరాల గురించి పూర్తిగా తెలుసుకోవాలంటే — మా AI జాతకం లో కేవలం ₹30 చెల్లించి ఈ సంవత్సరం అంతా మీకు ఎప్పటికప్పుడు అప్‌డేట్ పొందుతూనే ఉండవచ్చు!

👉 ఇప్పుడే పూర్తి వివరాల కోసం ఇక్కడ క్లిక్ చేయండి: https://gayatrione.com`;

/** The message the site's WhatsApp button types: "2027 ధనస్సు రాశి ఫలాలు కావాలి". */
export const rashiRequestText = (index: number) => `${RASHI_YEAR} ${rashiLabel(index)} ఫలాలు కావాలి`;

const ASKS_PHALALU = /ఫలాల|ఫలితాల|ఫలం|phalalu|palalu|phalitalu|rasi\s*phal|rashi\s*phal|horoscope/i;
const SAYS_RASHI = /రాశి|రాశీ|\brasi\b|\braasi\b|\brashi\b|\braashi\b/i;

/**
 * A WhatsApp message asking for one rashi's phalalu, in any form: "2027 ధనస్సు రాశి ఫలాలు కావాలి", "ధనస్సు రాశి",
 * "dhanu rasi", "Leo", "మకరం". The year is optional (the answer is always the 2027 one). Without ఫలాలు or రాశి, only
 * a short message that is exactly a rashi name counts, so a town such as "సింహాచలం" typed while registering is not
 * taken for Simha.
 */
export function parseRashiRequest(text: string): number | null {
  if (text.length > 120) return null;
  const cleaned = text.replace(/\d+/g, ' ');
  if (ASKS_PHALALU.test(cleaned) || SAYS_RASHI.test(cleaned)) return findRashi(cleaned);
  const words = cleaned.normalize('NFC').toLowerCase().replace(/[\u200c\u200d]/g, '').split(/[^\p{L}\p{M}]+/u).filter(Boolean);
  if (!words.length || words.length > 3) return null;
  const index = ALIASES.findIndex(names => words.some(word => names.includes(word)));
  return index >= 0 ? index : null;
}

/**
 * "మా సంస్థతో చాట్ చేయండి": ready answers for the most common doubts. Tapping a button shows the full answer right
 * away from this file, so it costs no AI credits and needs no typing.
 */
export const QUICK_HELP = [
  {
    question: 'ఎలా లాగిన్ కావాలి? (వివరాలు నింపడం ఎలా?)',
    answer: 'సైట్‌లో "మీ వివరాలు నింపండి" లేదా గంట (🔔) నొక్కి, మీరు ఎవరో (వినియోగదారుడు / సర్వీస్ ప్రొవైడర్ / వెహికల్ ఓనర్) ఎంచుకుని, మీ 10 అంకెల మొబైల్ నంబర్ ఇచ్చి చివరన బెల్ నొక్కి Allow ఇస్తే చాలు, మీ ప్రొఫైల్ 10 సెకన్లలో సేవ్ అవుతుంది.',
  },
  {
    question: 'పోస్ట్ చేయడం ఎలా? ఎలా పనిచేస్తుంది?',
    answer: 'హోమ్ స్క్రీన్‌లో మీకు కావాల్సిన విభాగం (వాహనాలు, ఉద్యోగాలు, లేదా సర్వీస్ ప్రొవైడర్స్) ఎంచుకుని వివరాలు ఎంటర్ చేసి పోస్ట్ చేయగానే, మీ సమీపంలోని సంబంధిత వ్యక్తులకు వెంటనే ఆటోమేటిక్ నోటిఫికేషన్ (బెల్) వెళ్తుంది.',
  },
  {
    question: '20% రేడియస్ & డిస్ప్లే ఎలా పనిచేస్తుంది?',
    answer: 'మీరు ఎంచుకున్న ఊరు లేదా లొకేషన్ చుట్టూ 20% రేడియస్ పరిధిలో ఉన్న వాహనాలు, సర్వీస్ ప్రొవైడర్లు మరియు ఉద్యోగాల వివరాలు మీ స్క్రీన్‌పై నేరుగా కనిపిస్తాయి. ఇతర ప్రాంతాల వివరాలు కావాలంటే పైన ఉన్న సెర్చ్ బాక్స్‌లో ఆ ఊరి పేరు టైప్ చేసి చూడవచ్చు.',
  },
  {
    question: 'రిటర్న్ వెహికల్స్ ఎలా పనిచేస్తాయి? లాభం ఏమిటి?',
    answer: 'ఒక ఊరి నుండి మరో ఊరికి సరుకు దించి ఖాళీగా తిరిగి వచ్చే గూడ్స్ వాహనాలను ముందుగానే బుక్ చేసుకోవడం వల్ల కస్టమర్లకు కిరాయిలో Up to 70% వరకు ఆదా అవుతుంది (ఉదాహరణకు ₹10,000 కిరాయి వాహనం ₹3,000 - ₹5,000 లకే దొరుకుతుంది). అలాగే వెహికల్ ఓనర్లకు ఖాళీగా రాకుండా అదనపు ఆదాయం లభిస్తుంది.',
  },
] as const;

export const QUICK_HELP_NOTE = 'ఇవి కాకుండా మీకు ఇంకేమైనా సందేహాలు ఉంటే లేదా అడ్మిన్‌తో నేరుగా మాట్లాడాలంటే కింద మీ మెసేజ్ టైప్ చేసి పంపండి.';

export const ORG_CHAT_CLOSING = 'మీకు ఎలాంటి ప్రాబ్లం వచ్చినా కూడా మళ్లీ నన్ను అడగండి. నేను సమాధానం చెప్తాను.';

/** Shown when the AI cannot answer (no credits / busy) but the message is saved for the admin. */
export const ADMIN_RECEIVED = 'మీ మెసేజ్ మా అడ్మిన్‌కు చేరింది, త్వరలోనే రిప్లై ఇస్తారు.';

/** A guest's message cannot reach the admin (there is no account to reply to). */
export const LOGIN_FOR_ADMIN = 'అడ్మిన్ నేరుగా రిప్లై ఇవ్వాలంటే ముందుగా లాగిన్ అవ్వండి (గంట నొక్కి మీ మొబైల్ నంబర్ ఇవ్వండి), తర్వాత ఇక్కడే మళ్ళీ మెసేజ్ పంపండి.';

/** Admin Bell ON / OFF for new chat messages (app_settings). Anything but "off" keeps the bell on. */
export const ORG_CHAT_BELL_KEY = 'org_chat_bell';
export const orgChatBellOn = (value: string | null | undefined) => value?.trim().toLowerCase() !== 'off';

/** Money / payment / refund or urgent words: such a member chat is pinned on top in the admin panel with a MONEY badge. */
const IMPORTANT = /(money|payment|paid|pay\b|refund|upi|phonepe|gpay|google ?pay|paytm|₹|rs\.?\s?\d|\b(749|29|30) ?(rs|rupees|రూ)|డబ్బు|డబ్బులు|పేమెంట్|చెల్లింపు|చెల్లించ|రీఫండ్|రిఫండ్|రూపాయ|urgent|important|emergency|అత్యవసర|ముఖ్యమైన|అర్జెంట్)/i;
export const isImportantMessage = (body: string) => IMPORTANT.test(body);

/** Added to the admin's in-app message for a member who has not rung the bell yet. */
export const RING_BELL_REMINDER = '🔔 గుర్తు: గంట కొట్టి మీ నంబర్ జత చేయండి, అప్పుడు మీ ప్రాంతంలోని పనులు & వాహనాల బెల్ మీకు వెంటనే వస్తుంది.';

/** Where a chat bell opens: the admin goes straight to that member's chat, the member back to their chat window. */
export const adminChatPath = (memberId: string) => `/admin?chat=${memberId}`;
export const MEMBER_CHAT_PATH = '/?orgchat=1';

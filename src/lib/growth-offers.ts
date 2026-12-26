import { z } from 'zod';
import { useJsonSetting, useSaveJsonSetting } from '@/lib/app-setting';

export const GROWTH_OFFERS_KEY = 'growth_offers';
export const REFERRAL_MINIMUM = 200;

export const DEFAULT_REFERRAL_TITLE = '🏆 గాయత్రి వన్ మెగా రిఫరల్ ధమాకా — మొత్తం ₹22,500 ప్రైజ్ మనీ!';
export const DEFAULT_REFERRAL_PRIZES = ['🥇 1st Prize: ₹10,000', '🥈 2nd Prize: ₹7,500', '🥉 3rd Prize: ₹5,000'];
export const DEFAULT_REFERRAL_RULE = 'కనీసం 200 మందిని నిజంగా రిఫర్ చేసిన వారిలో టాప్ 3 లో నిలిచిన విజేతలకు త్వరలోనే ఈ ప్రైజ్ మనీ అందించబడుతుంది! (200 దాటి ఎవరు ఎక్కువ మందిని రిఫర్ చేస్తే వారే విజేతలు!)';
export const DEFAULT_VOTER_OFFER = '🎁 ఓటు వేసిన ప్రతి ఒక్కరికీ ₹750 విలువైన LIFETIME మెంబర్‌షిప్ FREE! ⏳ LIMITED TIME OFFER — త్వరలోనే ముగుస్తుంది, ఇప్పుడే జాయిన్ అవ్వండి!';
export const VOTER_OFFER_NOTE = 'సాధారణ యూజర్లకు మాత్రమే — సర్వీస్ ప్రొవైడర్లు (ప్లంబర్, ఎలక్ట్రీషియన్, ఏసీ మెకానిక్, మేస్త్రి మొదలైనవి) & వెహికల్ ఓనర్లకు వర్తించదు.';
export const DEFAULT_JOBS_OFFER = `📢 షాపు & కంపెనీ యజమానులకు సువర్ణావకాశం! జిల్లావ్యాప్తంగా మీ షాపులో లేదా కంపెనీలో పనిచేయడానికి వర్కర్స్ / స్టాఫ్ కావాలని ఒక్కసారి యాడ్ ఇస్తే బయట కనీసం ₹2,000 ఖర్చవుతుంది — అలాంటిది మా గాయత్రి వన్ (gayatrione.com) లో జాయిన్ అయిన యజమానులకు 6 నెలల్లో 3 సార్లు (₹6,000 విలువైన) జాబ్ ప్రకటనలు ఇవ్వడం పూర్తిగా ఉచితం! అలాగే ఉద్యోగం కోసం వెతికే అభ్యర్థులు 'నాకు జాబ్ కావాలి' అని పోస్ట్ చేసుకోవడం & అప్లై చేయడం 100% ఫ్రీ!`;

const part = <T extends z.ZodRawShape>(shape: T) => z.object({ enabled: z.boolean(), ...shape });

export const growthSchema = z.object({
  referral: part({ title: z.string().max(200), prizes: z.array(z.string().max(80)).max(5), rule: z.string().max(600) }),
  voterLifetime: part({ text: z.string().max(400) }),
  jobs: part({ text: z.string().max(1200) }),
  // Saved settings from before the ticker had its own switch have no entry; that means ON.
  ticker: z.object({ enabled: z.boolean() }).optional(),
  // The 31 December banner shows only once the admin switches it ON (no entry = OFF).
  dec31: part({ title: z.string().max(120), lines: z.array(z.string().max(400)).max(5), button: z.string().max(60) }).optional(),
});
export type GrowthOffers = z.infer<typeof growthSchema>;

export const DEFAULT_DEC31 = {
  enabled: false,
  title: 'డిసెంబర్ 31 ప్రత్యేక ఆఫర్',
  lines: [
    'డిసెంబర్ 31 లోపు జాయిన్ అయిన వారికి ₹6,000/- విలువ చేసే జాబ్ యాడ్ (Job Ad) పూర్తిగా ఉచితం!',
    'డిసెంబర్ 31 లోపు జాయిన్ అయ్యే ప్లంబర్లు, ఎలక్ట్రీషియన్లు మరియు ఇతర సర్వీస్ ప్రొవైడర్లకు ఉచితంగా బెల్ నోటిఫికేషన్ సౌకర్యం మరియు యాప్‌లో ముందు వరుసలో (Top Priority) ఉండే అవకాశం!',
  ],
  button: 'ఇప్పుడే జాయిన్ అవ్వండి',
};

export const DEFAULT_GROWTH: GrowthOffers = {
  referral: { enabled: true, title: DEFAULT_REFERRAL_TITLE, prizes: DEFAULT_REFERRAL_PRIZES, rule: DEFAULT_REFERRAL_RULE },
  voterLifetime: { enabled: true, text: DEFAULT_VOTER_OFFER },
  jobs: { enabled: true, text: DEFAULT_JOBS_OFFER },
  ticker: { enabled: true },
  dec31: DEFAULT_DEC31,
};

export const useGrowthOffers = () => useJsonSetting(GROWTH_OFFERS_KEY, growthSchema, DEFAULT_GROWTH);
export const useSaveGrowthOffers = () => useSaveJsonSetting(GROWTH_OFFERS_KEY, growthSchema);

export type BoardRow = { rank: number; count: number; name: string; place: string; mobile_last4: string; photo: string };
export type ReferralBoard = { enabled: boolean; participants: number; rows: BoardRow[] };

const medal = (rank: number) => (rank === 1 ? '🥇' : rank === 2 ? '🥈' : '🥉');

/** Top-3 message for the admin's WhatsApp broadcast (and the home ticker). */
export function top3Message(rows: BoardRow[], title = DEFAULT_REFERRAL_TITLE) {
  const top = rows.slice(0, 3);
  if (!top.length) return '';
  const lines = top.map(row => `${medal(row.rank)} ${row.name}${row.place ? ` (${row.place})` : ''} — ${row.count} రిఫరల్స్`);
  return `${title}\n\nఈరోజు ముందంజలో ఉన్నవారు:\n${lines.join('\n')}\n\nమీరూ మీ లింక్ షేర్ చేసి టాప్ 3 లోకి రండి! 👉 https://www.gayatrione.com`;
}

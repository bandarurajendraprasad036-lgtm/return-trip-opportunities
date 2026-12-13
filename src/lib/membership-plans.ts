import { z } from 'zod';

export const MEMBERSHIP_PLANS_KEY = 'membership_plans';
export const PLAN_IDS = ['free', 'p349', 'p749'] as const;
export type PlanId = (typeof PLAN_IDS)[number];

/** Prices are fixed by the payment rules in the database; the admin edits only the words. */
export const PLAN_PRICES: Record<PlanId, number> = { free: 0, p349: 349, p749: 749 };

export const planSchema = z.object({
  id: z.enum(PLAN_IDS),
  title: z.string().trim().min(1).max(60),
  subtitle: z.string().trim().max(80),
  points: z.array(z.string().trim().min(1).max(400)).max(20),
});
export const plansSchema = z.array(planSchema).length(3)
  .refine(plans => PLAN_IDS.every(id => plans.some(plan => plan.id === id)), 'all three plans are required');
export type MembershipPlan = z.infer<typeof planSchema>;

export const DEFAULT_PLANS: MembershipPlan[] = [
  {
    id: 'free', title: 'ఫ్రీ ప్లాన్ (₹0/-)', subtitle: 'ఉచిత రిజిస్ట్రేషన్',
    points: [
      'మీ వాహనం / సర్వీస్ ఉచితంగా లిస్ట్ చేయవచ్చు.',
      'లోకల్ సెర్చ్‌లో బేసిక్‌గా కనిపిస్తారు.',
      'రిటర్న్ ట్రిప్స్ & లైవ్ రూట్ మ్యాప్ అలర్ట్స్ కోసం ₹349/- లేదా ₹749/- ప్లాన్ కావాలి.',
    ],
  },
  {
    id: 'p349', title: '₹349/- ప్యాకేజీ', subtitle: '3 నెలలు · బేసిక్ ప్రైమ్',
    points: [
      'పోస్ట్ చేస్తే అప్పటికప్పుడు లైవ్ అవుతుంది (డిలే లేదు).',
      'పేరు, ఫోటో, మొబైల్ నంబర్ డిస్ప్లే + Voice & Video Call.',
      'Swiggy Bell నోటిఫికేషన్ + Live Location.',
    ],
  },
  {
    id: 'p749', title: '₹749/- ప్యాకేజీ ⭐', subtitle: '3 నెలలు · రిటర్న్ ట్రిప్స్ + మ్యాప్',
    points: [
      'రిటర్న్ ట్రిప్స్ ఎక్కువగా ₹749/- ప్యాకేజీ వాళ్లకే వస్తాయి!',
      'Live Route Map & మధ్యలో ఊర్ల నోటిఫికేషన్: బండి వైజాగ్ నుండి మంచిర్యాల వస్తుంటే, దారిలో ఉండే అనకాపల్లి, రాజమండ్రి, ఖమ్మం, వరంగల్, కరీంనగర్ లేదా ఏ చిన్న ఊరి నుండి బండి కావాలన్నా మీకు వెంటనే నోటిఫికేషన్ వస్తుంది.',
      '₹749/- లో జాయిన్ అయిన కొందరు యాక్టివ్ మెంబర్స్‌కు మా పబ్లిక్ యాడ్స్‌లో కనబడే అవకాశం ఉంటుంది!',
    ],
  },
];

export const planById = (plans: MembershipPlan[], id: PlanId) => plans.find(plan => plan.id === id) ?? DEFAULT_PLANS.find(plan => plan.id === id)!;
export const planPillLabel = (id: PlanId) => (id === 'free' ? 'మెంబర్‌షిప్ ప్లాన్స్ - గాయత్రి వన్ (ఫ్రీ ప్లాన్)' : `మెంబర్‌షిప్ ప్లాన్స్ - గాయత్రి వన్ (₹${PLAN_PRICES[id]} ప్లాన్ - 3 నెలలు)`);

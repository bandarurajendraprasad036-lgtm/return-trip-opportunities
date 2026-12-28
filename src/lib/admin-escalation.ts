/** Only money matters and urgent matters reach the Admin dashboard; the AI bot answers everything else alone. */
const MONEY = /డబ్బు|పేమెంట్|పే చేశా|పే చేసా|చెల్లించ|రీఫండ్|రిఫండ్|తిరిగి ఇవ్వ|ఛార్జ్|కట్ అయ్యా|కట్ అయింది|upi|యూపీఐ|₹|రూపాయ|payment|paid|refund|money|charged|transaction|debited|amount/i;
const URGENT = /అత్యవసర|అర్జెంట్|ప్రమాదం|యాక్సిడెంట్|మోసం|మోసపో|ఫ్రాడ్|బెదిరి|పోలీస్|వేధి|urgent|emergency|accident|fraud|cheat|scam|threat|police|danger|harass/i;

export type Escalation = 'payment' | 'safety' | null;

export function escalationFor(text: string): Escalation {
  if (URGENT.test(text)) return 'safety';
  if (MONEY.test(text)) return 'payment';
  return null;
}

export const ESCALATED_LINE = '🔔 ఇది డబ్బులు / అత్యవసర విషయం కాబట్టి మీ మెసేజ్‌ను అడ్మిన్ డ్యాష్‌బోర్డ్‌కు పంపాం. త్వరలోనే ఇక్కడే (యాప్ నోటిఫికేషన్‌లో) సమాధానం వస్తుంది.';
export const LOGIN_TO_ESCALATE = '🔔 ఇది డబ్బులు / అత్యవసర విషయం. అడ్మిన్‌కు పంపడానికి ముందుగా లాగిన్ అవ్వండి, తర్వాత మళ్ళీ ఇక్కడే రాయండి.';

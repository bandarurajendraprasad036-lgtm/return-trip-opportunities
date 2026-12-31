/**
 * Admin "Custom AI Answers (ప్రశ్నలు - సమాధానాలు)" and the company address, both kept in app_settings.
 * A chat question that matches an entry gets the admin's exact answer without calling the AI; the same entries are
 * also given to the AI as fixed facts so differently worded questions get the same answer.
 */
export const CUSTOM_ANSWERS_KEY = 'custom_ai_answers';
export const COMPANY_ADDRESS_KEY = 'company_address';
export const DEFAULT_COMPANY_ADDRESS = 'Gayatri One\nGFC complex, Near Fly over, Mancherial 7995799088';

export type CustomAnswer = { id: string; question: string; answer: string };

export function parseCustomAnswers(value: string | null | undefined): CustomAnswer[] {
  try {
    const list: unknown = JSON.parse(value ?? '[]');
    if (!Array.isArray(list)) return [];
    return list.flatMap(item => {
      const { id, question, answer } = (item ?? {}) as Record<string, unknown>;
      return typeof id === 'string' && typeof question === 'string' && typeof answer === 'string' && question.trim() && answer.trim()
        ? [{ id, question: question.trim().slice(0, 500), answer: answer.trim().slice(0, 2000) }] : [];
    }).slice(0, 200);
  } catch { return []; }
}

/** The address for chat replies: phone numbers are always removed (the chat never gives a number). */
export const addressWithoutPhone = (address: string) => address
  .replace(/(\+?91[\s-]?)?[6-9](?:[\s-]?\d){9}/g, '')
  .split('\n').map(line => line.replace(/\s{2,}/g, ' ').replace(/[\s,;:-]+$/, '').trim()).filter(Boolean).join(', ');

const normalize = (text: string) => text.toLowerCase().replace(/[\s?？!.,।|"'“”‘’()-]+/g, '');

const FOUNDER = /(ఎవరు\s*నిర్మించ|ఎవరు\s*తయారు|ఎవరు\s*స్థాపించ|ఎవరు\s*క్రియేట్|ఎవరిది|ఓనర్|యజమాని|ఫౌండర్|వ్యవస్థాపకుడు|ఫౌండర్|\bowner\b|\bfounder\b|who\s+(made|built|created|owns|started|developed|founded)|\bceo\b)/i;
const ADDRESS = /(address|అడ్రస్|అడ్రెస్|చిరునామా|ఆఫీస్|ఆఫీసు|కార్యాలయం|\boffice\b|where\s+is\s+(your|the)\s+(company|office)|company\s+location)/i;

/** The admin's exact answer for this chat question, or null when the AI should answer. */
export function matchCustomAnswer(question: string, entries: CustomAnswer[], address: string): string | null {
  const asked = normalize(question);
  if (!asked) return null;
  for (const entry of entries) {
    const variants = entry.question.split(/[/\n]|\s+or\s+|\s+లేదా\s+/i).map(normalize).filter(variant => variant.length >= 3);
    if (variants.some(variant => asked.includes(variant) || (asked.length >= 6 && variant.includes(asked)))) return entry.answer;
  }
  const founder = entries.find(entry => entry.id === 'founder');
  if (founder && FOUNDER.test(question)) return founder.answer;
  if (ADDRESS.test(question)) {
    const clean = addressWithoutPhone(address);
    if (clean) return `మా కంపెనీ అడ్రస్ · Address: ${clean}`;
  }
  return null;
}

/** Fixed facts appended to the AI instructions (never containing a phone number). */
export function customAnswerFacts(entries: CustomAnswer[], address: string) {
  const lines = entries.map(entry => `- Q: ${entry.question}\n  A (reply with exactly this): ${entry.answer}`);
  const clean = addressWithoutPhone(address);
  if (clean) lines.push(`- Q: Company / office address? A: ${clean} (never add any phone number)`);
  return lines.length ? `\n\nAdmin's fixed answers. When a question means the same as one of these, reply with that answer exactly, without changing names:\n${lines.join('\n')}` : '';
}

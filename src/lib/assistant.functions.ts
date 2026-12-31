import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

/** Gemini 2.5 Flash with our own free GEMINI_API_KEY (no AI Gateway credits); loaded on the server only. */
const assistantModel = async () => {
  const { GEMINI_NO_THINKING, geminiModel } = await import('../../api/_gemini');
  return { model: geminiModel(), providerOptions: GEMINI_NO_THINKING };
};

const INSTRUCTIONS = `You are the Gayatri One AI Assistant (గాయత్రి వన్ AI సహాయకుడు), the in-app helper of the Gayatri One app.
Answer only questions about Gayatri One and how to use it. Reply in the user's language: Telugu (తెలుగు script) if they write Telugu or Telugu in English letters, otherwise English. Keep answers short (2-6 lines), friendly and step by step. Never invent prices, features, phone numbers or promises that are not listed here. You are the "Chat with Admin" auto-reply: never give the Admin's personal phone number and never offer audio or video calls. If the question needs a person (payments, refunds, money, account problems, complaints, anything urgent), help as far as you can and say their message is being passed to the Admin, who will reply in the app.
For anything unrelated to Gayatri One, politely say you can only help with Gayatri One.

Facts:
- Ring the bell (గంట కొట్టండి): tap the golden bell on the home page. First time, log in with Google or mobile number + SMS code. Ringing turns on notifications and counts you in; ringing also leads to voting.
- Login: "Continue with Google" or mobile number + SMS OTP ("కోడ్ పంపండి · Send code"). After Google login a 10-digit mobile number must be saved for Admin verification.
- Membership plans: Free ₹0, ₹349 and ₹749. Details and payment are on the plans / membership section of the app.
- Return Trips & Live Route Map: vehicle owners going back empty post a return trip (From, To, date, vehicle). People needing goods or travel on that route find it and contact them. The live route map shows trips along the route.
- Local Cars: 4+1, 6+1, 11+1 and 20+1 seaters for local hire.
- Post a vehicle or service: tap "Post" (పోస్ట్), choose the type, fill the details (route/area, vehicle, date, contact) and submit. Abusive words are blocked. Manage or close posts from "My posts".
- Voting (awards): one vote per category, after confirming your mobile number with the SMS code. Leaderboards show top 20; referrals add points.
- Contact: this in-app chat (button "మా సంస్థతో చాట్ చేయండి" under the home bell); money or urgent matters typed here reach the Admin. 2027 rashi phalalu and the AI jathakam are shown on screen in the app. Never give any phone number.`;

/** Admin's Custom AI Answers + company address (server read; 60 s cache per instance). */
let customCache: { at: number; value: { entries: import('./custom-answers').CustomAnswer[]; address: string } } | undefined;
async function customAnswers() {
  if (customCache && Date.now() - customCache.at < 60_000) return customCache.value;
  const { COMPANY_ADDRESS_KEY, CUSTOM_ANSWERS_KEY, DEFAULT_COMPANY_ADDRESS, parseCustomAnswers } = await import('./custom-answers');
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin.from('app_settings').select('key,value').in('key', [CUSTOM_ANSWERS_KEY, COMPANY_ADDRESS_KEY]);
  if (error) throw error;
  const read = (key: string) => data?.find(row => row.key === key)?.value;
  const value = { entries: parseCustomAnswers(read(CUSTOM_ANSWERS_KEY)), address: read(COMPANY_ADDRESS_KEY)?.trim() || DEFAULT_COMPANY_ADDRESS };
  customCache = { at: Date.now(), value };
  return value;
}

/** The admin's exact answer when the question matches, and the AI instructions with those answers as fixed facts. */
async function withCustomAnswers(question: string) {
  const { customAnswerFacts, matchCustomAnswer } = await import('./custom-answers');
  try {
    const { entries, address } = await customAnswers();
    return { fixed: matchCustomAnswer(question, entries, address), instructions: INSTRUCTIONS + customAnswerFacts(entries, address) };
  } catch (error) {
    console.error('[assistant] custom answers unavailable', error instanceof Error ? error.message : error);
    return { fixed: null, instructions: INSTRUCTIONS };
  }
}

const input = z.object({
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(1000) }).strict()).min(1).max(12),
}).strict();

const WINDOW_MS = 10 * 60_000;
const PER_VISITOR = 25;
const OVERALL = 1500;
const hits = new Map<string, number[]>();

/** In-memory limit per visitor and overall per server instance, so the public assistant cannot be used to run up AI costs. */
function allow(key: string) {
  const now = Date.now();
  const recent = (list: number[] | undefined) => (list ?? []).filter(time => now - time < WINDOW_MS);
  const mine = recent(hits.get(key));
  const all = recent(hits.get('*'));
  if (mine.length >= PER_VISITOR || all.length >= OVERALL) return false;
  hits.set(key, [...mine, now]);
  hits.set('*', [...all, now]);
  if (hits.size > 5000) for (const [entry, times] of hits) if (entry !== '*' && !recent(times).length) hits.delete(entry);
  return true;
}

const orgInput = z.object({
  messages: input.shape.messages,
  /** true when the app already answered (e.g. a service number), so only the save + admin bell are needed. */
  answered: z.boolean().optional(),
}).strict();

/**
 * "మా సంస్థతో చాట్" for a signed-in member: the message is saved and rings the admin (Bell ON) before the AI answers,
 * and the AI answer is saved by the server too. Without AI (no credits / busy) the reply is null: the message
 * has still reached the admin, who can answer from the admin panel.
 */
export const askOrgChat = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => orgInput.parse(data))
  .handler(async ({ data, context }) => {
    const question = data.messages.at(-1);
    if (question?.role !== 'user') throw new Error('QUESTION_REQUIRED');
    if (!allow(`member:${context.userId}`)) throw new Error('ASSISTANT_BUSY');
    const { saveAiReply, saveMemberMessage } = await import('./org-chat.server');
    await saveMemberMessage(context.userId, question.content);
    if (data.answered) return { reply: null as string | null };
    const custom = await withCustomAnswers(question.content);
    if (custom.fixed) {
      await saveAiReply(context.userId, custom.fixed).catch(error => console.error('[org-chat] AI reply not saved', error instanceof Error ? error.message : error));
      return { reply: custom.fixed as string | null };
    }
    try {
      const { generateText } = await import('ai');
      const result = await generateText({ ...(await assistantModel()), instructions: custom.instructions, messages: data.messages, maxOutputTokens: 700 });
      const reply = result.text.trim().slice(0, 2500);
      if (!reply) return { reply: null };
      await saveAiReply(context.userId, reply).catch(error => console.error('[org-chat] AI reply not saved', error instanceof Error ? error.message : error));
      return { reply };
    } catch (error) {
      console.error('org chat assistant failed', error);
      return { reply: null };
    }
  });

/** Gayatri One AI Assistant behind "నిర్వాహకుడితో మాట్లాడండి": answers app questions for everyone, signed in or not. */
export const askAssistant = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => input.parse(data))
  .handler(async ({ data }) => {
    if (data.messages.at(-1)?.role !== 'user') throw new Error('QUESTION_REQUIRED');
    const { getRequestHeader } = await import('@tanstack/react-start/server');
    const visitor = (getRequestHeader('x-real-ip') ?? getRequestHeader('x-forwarded-for')?.split(',')[0] ?? 'unknown').trim().slice(0, 64);
    if (!allow(visitor)) throw new Error('ASSISTANT_BUSY');
    const custom = await withCustomAnswers(data.messages.at(-1)?.content ?? '');
    if (custom.fixed) return { reply: custom.fixed };
    const { generateText } = await import('ai');
    try {
      const result = await generateText({ ...(await assistantModel()), instructions: custom.instructions, messages: data.messages, maxOutputTokens: 700 });
      const reply = result.text.trim().slice(0, 2500);
      if (!reply) throw new Error('EMPTY_REPLY');
      return { reply };
    } catch (error) {
      console.error('assistant failed', error);
      throw new Error('ASSISTANT_UNAVAILABLE');
    }
  });

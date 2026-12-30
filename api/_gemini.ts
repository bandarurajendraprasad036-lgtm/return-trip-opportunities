import { createGoogleGenerativeAI } from '@ai-sdk/google';

/**
 * AI జాతకం and the AI chats call Google Gemini directly with our own free GEMINI_API_KEY
 * (or GOOGLE_GENERATIVE_AI_API_KEY), so they use no Vercel AI Gateway credits.
 *
 * gemini-2.5-flash is no longer offered to new API keys (Google answers 404 "no longer available to new users"),
 * so the default is gemini-3.5-flash. Set GEMINI_MODEL in Vercel to switch models without a code change.
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash';

/**
 * Thinking tokens count toward maxOutputTokens, so a short chat reply could be cut off: chats keep thinking to a
 * minimum. The జాతకం and రాశి ఫలాలు think a little ("low"); full thinking took ~50 s even for 3 lines, too close to
 * the server time limit for a whole report.
 */
export const GEMINI_NO_THINKING = { google: { thinkingConfig: { thinkingLevel: 'minimal' as const } } };
export const GEMINI_HOROSCOPE = { google: { thinkingConfig: { thinkingLevel: 'low' as const } } };

let cached: { key: string; provider: ReturnType<typeof createGoogleGenerativeAI> } | undefined;

export function geminiModelId() {
  return process.env['GEMINI_MODEL']?.trim().replace(/^(google\/|models\/)/, '') || DEFAULT_GEMINI_MODEL;
}

export function geminiModel() {
  const apiKey = process.env['GEMINI_API_KEY']?.trim() || process.env['GOOGLE_GENERATIVE_AI_API_KEY']?.trim();
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set');
  if (cached?.key !== apiKey) cached = { key: apiKey, provider: createGoogleGenerativeAI({ apiKey }) };
  return cached.provider(geminiModelId());
}

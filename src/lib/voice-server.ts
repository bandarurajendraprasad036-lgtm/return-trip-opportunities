import { generateSpeech, transcribe } from 'ai';
import { LANG_VOICE, type FamilyLang } from '@/lib/family-languages';

/** Server only: speech-to-text for the avatar mic and the AI Gateway voice used when Google / Azure are not set up. */

export const TRANSCRIBE_MODEL = 'openai/gpt-4o-mini-transcribe';
export const SPEECH_MODEL = 'openai/tts-1';
/** About 30 seconds of compressed phone audio; longer uploads are refused before any AI call. */
export const MAX_AUDIO_BYTES = 3_000_000;

const WINDOW_MS = 10 * 60_000;
const PER_VISITOR = 40;
const PER_DAY = 4000;
let day = '';
let usedToday = 0;
const visits = new Map<string, number[]>();

/** Per-visitor and daily limits so the public mic cannot run up AI costs. */
export function allowVoiceCall(visitor: string) {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; usedToday = 0; visits.clear(); }
  if (usedToday >= PER_DAY) return false;
  const now = Date.now();
  const recent = (visits.get(visitor) ?? []).filter(time => now - time < WINDOW_MS);
  if (recent.length >= PER_VISITOR) return false;
  visits.set(visitor, [...recent, now]);
  usedToday += 1;
  return true;
}

export function visitorOf(request: Request) {
  return (request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0] ?? 'unknown').trim().slice(0, 64);
}

/** Two-letter language code for the transcriber, e.g. te for te-IN. */
export const isoLang = (lang: FamilyLang) => LANG_VOICE[lang].locale.slice(0, 2).toLowerCase();

/** Sarvam Saarika (made for Indian languages) when SARVAM_API_KEY is set. */
async function sarvamText(audio: Uint8Array, mediaType: string, lang: FamilyLang, key: string) {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(audio)], { type: mediaType }), mediaType.includes('mp4') ? 'speech.m4a' : 'speech.webm');
  form.append('model', 'saarika:v2.5');
  form.append('language_code', LANG_VOICE[lang].locale);
  const response = await fetch('https://api.sarvam.ai/speech-to-text', {
    method: 'POST', headers: { 'api-subscription-key': key }, body: form, signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`sarvam ${response.status}`);
  const body = await response.json() as { transcript?: string };
  return body.transcript ?? '';
}

/** What the member said, as text in their language (Telugu by default). */
export async function speechToText(audio: Uint8Array, mediaType: string, lang: FamilyLang) {
  const sarvam = process.env['SARVAM_API_KEY']?.trim();
  if (sarvam) {
    try { return (await sarvamText(audio, mediaType, lang, sarvam)).trim(); }
    catch (error) { console.error('sarvam transcribe failed', error instanceof Error ? error.message : error); }
  }
  const result = await transcribe({
    model: TRANSCRIBE_MODEL,
    audio,
    providerOptions: { openai: { language: isoLang(lang) } },
    abortSignal: AbortSignal.timeout(25_000),
  });
  return result.text.trim();
}

/** The avatar's answer as an MP3 data URL through the AI Gateway (any phone can play it). */
export async function gatewaySpeech(text: string, lang: FamilyLang, voice: 'female' | 'male') {
  const result = await generateSpeech({
    model: SPEECH_MODEL,
    text,
    voice: voice === 'male' ? 'onyx' : 'nova',
    outputFormat: 'mp3',
    language: isoLang(lang),
    speed: 0.95,
    abortSignal: AbortSignal.timeout(20_000),
  });
  return `data:${result.audio.mediaType || 'audio/mpeg'};base64,${result.audio.base64}`;
}

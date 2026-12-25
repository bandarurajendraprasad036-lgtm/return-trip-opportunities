import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { FAMILY_LANGS, googleVoice, LANG_VOICE, neuralVoice } from '@/lib/family-languages';

const input = z.object({
  text: z.string().trim().min(1).max(1000),
  lang: z.enum(FAMILY_LANGS),
  voice: z.enum(['female', 'male']),
}).strict();

/**
 * Google's free tier covers 1,000,000 Chirp 3 HD characters a month and Azure F0 500,000 Neural characters;
 * this daily cap (cached repeats excluded) keeps either one free.
 */
const DAILY_CHARS = 15_000;
const PER_VISITOR = 60;
const WINDOW_MS = 10 * 60_000;
let day = '';
let usedToday = 0;
const visits = new Map<string, number[]>();

function allow(visitor: string, chars: number) {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; usedToday = 0; visits.clear(); }
  if (usedToday + chars > DAILY_CHARS) return false;
  const now = Date.now();
  const recent = (visits.get(visitor) ?? []).filter(time => now - time < WINDOW_MS);
  if (recent.length >= PER_VISITOR) return false;
  visits.set(visitor, [...recent, now]);
  usedToday += chars;
  return true;
}

/**
 * Greetings, the share line and other frequent answers repeat word for word: the same text + voice is spoken
 * from memory instantly and does not use the free Azure characters again. Oldest entries leave first.
 */
const CACHE_LIMIT = 300;
const audioCache = new Map<string, string>();

export const cacheKey = (text: string, lang: string, voice: string) => `${lang}|${voice}|${text.trim().replace(/\s+/g, ' ')}`;

export function cachedAudio(key: string) {
  const audio = audioCache.get(key);
  if (audio) { audioCache.delete(key); audioCache.set(key, audio); }
  return audio ?? null;
}

export function keepAudio(key: string, audio: string) {
  audioCache.set(key, audio);
  while (audioCache.size > CACHE_LIMIT) audioCache.delete(audioCache.keys().next().value!);
}

const xml = (text: string) => text.replace(/[<>&'"]/g, char => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[char]!);

/** SSML with the calm 0.92 pace (-8%) and a short breath after each sentence. */
export function neuralSsml(text: string, locale: string, voice: string) {
  const sentences = text.split(/(?<=[.!?।؟])\s+/u).filter(Boolean).map(xml).join('<break time="250ms"/>');
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${locale}"><voice name="${voice}"><prosody rate="-8%">${sentences}</prosody></voice></speak>`;
}

type Speech = z.infer<typeof input>;

/** Google Cloud Text-to-Speech (official REST API), Chirp 3: HD voice, MP3. */
async function googleSpeech(data: Speech, key: string, voiceName: string) {
  const response = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key },
    body: JSON.stringify({
      input: { text: data.text },
      voice: { languageCode: LANG_VOICE[data.lang].locale, name: voiceName },
      audioConfig: { audioEncoding: 'MP3', speakingRate: 0.95 },
    }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) { console.error('google voice failed', response.status); return null; }
  const body = await response.json() as { audioContent?: string };
  return body.audioContent ? `data:audio/mpeg;base64,${body.audioContent}` : null;
}

/**
 * Natural voice as an MP3 data URL: Google Chirp 3 HD when GOOGLE_TTS_API_KEY is set, else Microsoft Neural
 * (te-IN-ShrutiNeural…) through the official Azure Speech API. Returns null when neither is set, the daily cap
 * is reached or the service fails; the browser voice then speaks instead.
 */
export const speakNeural = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => input.parse(data))
  .handler(async ({ data }) => {
    const { getRequestHeader } = await import('@tanstack/react-start/server');
    const visitor = (getRequestHeader('x-real-ip') ?? getRequestHeader('x-forwarded-for')?.split(',')[0] ?? 'unknown').trim().slice(0, 64);
    return synthesizeVoice(data, visitor);
  });

export const parseSpeech = (data: unknown) => input.parse(data);

/** AI Gateway voice when neither Google nor Azure is set up, so every phone (iPhone too) hears the avatar. */
async function gatewayVoice(data: Speech, visitor: string) {
  const cache = cacheKey(data.text, data.lang, `gateway-${data.voice}`);
  const remembered = cachedAudio(cache);
  if (remembered) return { audio: remembered, configured: true };
  if (!allow(visitor, data.text.length)) return { audio: null, configured: true };
  try {
    const { gatewaySpeech } = await import('@/lib/voice-server');
    const audio = await gatewaySpeech(data.text, data.lang, data.voice);
    keepAudio(cache, audio);
    return { audio, configured: true };
  } catch (error) {
    console.error('gateway voice unavailable', error instanceof Error ? error.message : error);
    return { audio: null, configured: true };
  }
}

/** Server only (used by speakNeural and /api/tts). */
export async function synthesizeVoice(data: Speech, visitor: string): Promise<{ audio: string | null; configured: boolean }> {
    const googleKey = process.env['GOOGLE_TTS_API_KEY']?.trim();
    const googleName = googleKey ? googleVoice(data.lang, data.voice) : null;
    const key = process.env['AZURE_SPEECH_KEY'];
    const region = process.env['AZURE_SPEECH_REGION']?.trim();
    const azure = !!key && !!region && /^[a-z0-9]+$/i.test(region);
    if (!googleName && !azure) return gatewayVoice(data, visitor);
    const voiceName = googleName ?? neuralVoice(data.lang, data.voice);
    const cache = cacheKey(data.text, data.lang, voiceName);
    const remembered = cachedAudio(cache);
    if (remembered) return { audio: remembered, configured: true };
    if (!allow(visitor, data.text.length)) return { audio: null, configured: true };
    if (googleName && googleKey) {
      try {
        const audio = await googleSpeech(data, googleKey, googleName);
        if (audio) { keepAudio(cache, audio); return { audio, configured: true }; }
      } catch (error) { console.error('google voice unavailable', error instanceof Error ? error.message : error); }
      if (!azure) return { audio: null, configured: true };
    }
    if (!key || !region) return { audio: null, configured: true };
    const azureName = neuralVoice(data.lang, data.voice);
    try {
      const response = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': key,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
          'User-Agent': 'gayatri-one',
        },
        body: neuralSsml(data.text, LANG_VOICE[data.lang].locale, azureName),
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) { console.error('neural voice failed', response.status); return { audio: null, configured: true }; }
      const bytes = Buffer.from(await response.arrayBuffer());
      const audio = `data:audio/mpeg;base64,${bytes.toString('base64')}`;
      keepAudio(cache, audio);
      return { audio, configured: true };
    } catch (error) {
      console.error('neural voice unavailable', error instanceof Error ? error.message : error);
      return { audio: null, configured: true };
    }
}

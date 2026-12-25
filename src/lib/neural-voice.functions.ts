import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { FAMILY_LANGS, LANG_VOICE, neuralVoice } from '@/lib/family-languages';

const input = z.object({
  text: z.string().trim().min(1).max(1000),
  lang: z.enum(FAMILY_LANGS),
  voice: z.enum(['female', 'male']),
}).strict();

/** Azure's free F0 tier allows 500,000 Neural characters a month; this stays well below it. */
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

/**
 * Microsoft Neural voice (te-IN-ShrutiNeural, or-IN-SukantNeural…) as an MP3 data URL, through the official Azure
 * Speech REST API. Returns null when no key is set, the free limit is reached or Azure fails; the browser voice
 * then speaks instead.
 */
export const speakNeural = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => input.parse(data))
  .handler(async ({ data }): Promise<{ audio: string | null; configured: boolean }> => {
    const key = process.env['AZURE_SPEECH_KEY'];
    const region = process.env['AZURE_SPEECH_REGION']?.trim();
    if (!key || !region || !/^[a-z0-9]+$/i.test(region)) return { audio: null, configured: false };
    const voiceName = neuralVoice(data.lang, data.voice);
    const cache = cacheKey(data.text, data.lang, voiceName);
    const remembered = cachedAudio(cache);
    if (remembered) return { audio: remembered, configured: true };
    const { getRequestHeader } = await import('@tanstack/react-start/server');
    const visitor = (getRequestHeader('x-real-ip') ?? getRequestHeader('x-forwarded-for')?.split(',')[0] ?? 'unknown').trim().slice(0, 64);
    if (!allow(visitor, data.text.length)) return { audio: null, configured: true };
    try {
      const response = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': key,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
          'User-Agent': 'gayatri-one',
        },
        body: neuralSsml(data.text, LANG_VOICE[data.lang].locale, voiceName),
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
  });

import { createFileRoute } from '@tanstack/react-router';
import { FAMILY_LANGS, type FamilyLang } from '@/lib/family-languages';

/** POST multipart { audio, lang } from the avatar mic → { text } in the member's language. */
async function run(request: Request) {
  const { allowVoiceCall, MAX_AUDIO_BYTES, speechToText, visitorOf } = await import('@/lib/voice-server');
  const size = Number(request.headers.get('content-length') ?? 0);
  if (size > MAX_AUDIO_BYTES + 10_000) return Response.json({ error: 'too_long' }, { status: 413 });
  const form = await request.formData().catch(() => null);
  const audio = form?.get('audio');
  if (!(audio instanceof Blob) || !audio.size) return Response.json({ error: 'no_audio' }, { status: 400 });
  if (audio.size > MAX_AUDIO_BYTES) return Response.json({ error: 'too_long' }, { status: 413 });
  const mediaType = audio.type.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!/^(audio|video)\/(webm|ogg|mp4|mpeg|m4a|x-m4a|aac|wav|x-wav)$/.test(mediaType)) return Response.json({ error: 'bad_audio' }, { status: 415 });
  const langValue = String(form?.get('lang') ?? 'te');
  const lang: FamilyLang = (FAMILY_LANGS as readonly string[]).includes(langValue) ? langValue as FamilyLang : 'te';
  if (!allowVoiceCall(visitorOf(request))) return Response.json({ error: 'busy' }, { status: 429 });
  try {
    const text = await speechToText(new Uint8Array(await audio.arrayBuffer()), mediaType.replace(/^video\//, 'audio/'), lang);
    return Response.json({ text: text.slice(0, 500) });
  } catch (error) {
    console.error('transcribe failed', error instanceof Error ? error.message : error);
    return Response.json({ error: 'failed' }, { status: 502 });
  }
}

export const Route = createFileRoute('/api/transcribe')({ server: { handlers: {
  POST: ({ request }) => run(request),
} } });

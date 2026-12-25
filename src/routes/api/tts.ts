import { createFileRoute } from '@tanstack/react-router';

/** POST { text, lang, voice } → { audio: MP3 data URL | null } for the avatar's answer. */
async function run(request: Request) {
  const [{ parseSpeech, synthesizeVoice }, { visitorOf }] = await Promise.all([import('@/lib/neural-voice.functions'), import('@/lib/voice-server')]);
  let data;
  try { data = parseSpeech(await request.json()); } catch { return Response.json({ error: 'bad_request' }, { status: 400 }); }
  return Response.json(await synthesizeVoice(data, visitorOf(request)));
}

export const Route = createFileRoute('/api/tts')({ server: { handlers: {
  POST: ({ request }) => run(request),
} } });

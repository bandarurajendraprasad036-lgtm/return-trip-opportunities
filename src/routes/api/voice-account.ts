import { createFileRoute } from '@tanstack/react-router';

/**
 * POST { name, town } → { access_token, refresh_token } for a brand-new account, used by the avatar's voice
 * registration when Supabase anonymous sign-in is switched off. It never opens an existing account: each call
 * creates a fresh user with an internal address and a random password nobody knows. The mobile is added later
 * by the member's own session through record_my_bell, which refuses a number another account already has.
 */
const WINDOW_MS = 60 * 60 * 1000;
const PER_VISITOR = 3;
const PER_DAY = 500;
const recent = new Map<string, number[]>();
let day = '';
let createdToday = 0;

function allowAccount(visitor: string) {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; createdToday = 0; recent.clear(); }
  if (createdToday >= PER_DAY) return false;
  const now = Date.now();
  const times = (recent.get(visitor) ?? []).filter(time => now - time < WINDOW_MS);
  if (times.length >= PER_VISITOR) return false;
  recent.set(visitor, [...times, now]);
  createdToday += 1;
  return true;
}

const clean = (value: unknown, max: number) => (typeof value === 'string' ? value : '')
  .replace(/[^\p{L}\p{M}\p{N} .'/-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

async function run(request: Request) {
  if (!(request.headers.get('content-type') ?? '').includes('application/json')) return Response.json({ error: 'bad_request' }, { status: 415 });
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) return Response.json({ error: 'forbidden' }, { status: 403 });
  const body = await request.json().catch(() => null) as { name?: unknown; town?: unknown } | null;
  const name = clean(body?.name, 60);
  const town = clean(body?.town, 80);
  if (Array.from(name).length < 2 || Array.from(town).length < 2) return Response.json({ error: 'details_required' }, { status: 400 });

  const { visitorOf } = await import('@/lib/voice-server');
  if (!allowAccount(visitorOf(request))) return Response.json({ error: 'busy' }, { status: 429 });

  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { createClient } = await import('@supabase/supabase-js');
  const url = process.env['NEXT_PUBLIC_SUPABASE_URL'] || process.env['SUPABASE_URL'] || process.env['VITE_SUPABASE_URL'];
  const anonKey = process.env['NEXT_PUBLIC_SUPABASE_ANON_KEY'] || process.env['SUPABASE_ANON_KEY'] || process.env['VITE_SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !anonKey) return Response.json({ error: 'unavailable' }, { status: 503 });

  const email = `voice-${crypto.randomUUID()}@members.gayatrione.invalid`;
  const password = `${crypto.randomUUID()}${crypto.randomUUID()}`;
  const created = await supabaseAdmin.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { full_name: name, location: town, voice_signup: true },
  });
  if (created.error || !created.data.user) {
    console.error('voice account not created', created.error?.message);
    return Response.json({ error: 'failed' }, { status: 502 });
  }
  const signIn = await createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
    .auth.signInWithPassword({ email, password });
  if (signIn.error || !signIn.data.session) {
    await supabaseAdmin.auth.admin.deleteUser(created.data.user.id).catch(() => {});
    console.error('voice account sign-in failed', signIn.error?.message);
    return Response.json({ error: 'failed' }, { status: 502 });
  }
  return Response.json(
    { access_token: signIn.data.session.access_token, refresh_token: signIn.data.session.refresh_token },
    { headers: { 'cache-control': 'no-store' } },
  );
}

export const Route = createFileRoute('/api/voice-account')({ server: { handlers: {
  POST: ({ request }) => run(request),
} } });

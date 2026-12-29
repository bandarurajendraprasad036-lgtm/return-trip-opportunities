import { createFileRoute } from '@tanstack/react-router';

/**
 * Same handler as the Vercel function in /api/keep-alive.ts, served by the app server too so it also works in the
 * v0 preview and local dev (Vercel serves its own function first in production).
 */
async function run() {
  const { keepAlive } = await import('../../../api/keep-alive');
  const { code, body } = await keepAlive();
  return Response.json(body, { status: code, headers: { 'Cache-Control': 'no-store' } });
}

export const Route = createFileRoute('/api/keep-alive')({ server: { handlers: {
  GET: () => run(),
} } });

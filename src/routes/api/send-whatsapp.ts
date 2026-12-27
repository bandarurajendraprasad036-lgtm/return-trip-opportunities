import { createFileRoute } from '@tanstack/react-router';

/**
 * Same Authkey WhatsApp handler as the Vercel function in /api/send-whatsapp.ts, served by the app server too so the
 * WhatsApp OTP login also works in the v0 preview and local dev (Vercel serves its own function first in production).
 */
async function run(request: Request) {
  const { default: handler } = await import('../../../api/send-whatsapp');
  const body = await request.json().catch(() => ({}));
  const headers = Object.fromEntries([...request.headers.entries()].map(([key, value]) => [key.toLowerCase(), value]));
  let status = 200;
  let payload: unknown = null;
  const res = {
    status(code: number) { status = code; return res; },
    json(value: unknown) { payload = value; return res; },
    setHeader() { return res; },
    end() { return res; },
  };
  await handler({ method: request.method, body, headers }, res);
  return Response.json(payload, { status });
}

export const Route = createFileRoute('/api/send-whatsapp')({ server: { handlers: {
  POST: ({ request }) => run(request),
} } });

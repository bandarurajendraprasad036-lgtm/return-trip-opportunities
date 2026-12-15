import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

const input = z.object({ phone: z.string().regex(/^[6-9]\d{9}$/) }).strict();
const perAddress = new Map<string, { start: number; count: number }>();

const STATUS: Record<string, number> = { SENT: 200, WAIT: 429, LIMIT: 429, DISABLED: 403, NOT_CONFIGURED: 503, SEND_FAILED: 502 };

/**
 * WhatsApp login code: sends only a server-generated one-time code to the mobile typed on the login screen.
 * It accepts no message text, so it cannot be used to send anything else.
 */
async function send(request: Request) {
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ result: 'INVALID_MOBILE' }, { status: 400 });

  const address = (request.headers.get('x-forwarded-for') ?? '').split(',')[0]?.trim() || 'unknown';
  const now = Date.now();
  const used = perAddress.get(address);
  if (used && now - used.start < 3_600_000) {
    if (used.count >= 10) return Response.json({ result: 'LIMIT' }, { status: 429 });
    used.count += 1;
  } else perAddress.set(address, { start: now, count: 1 });

  const { sendWhatsappLoginCode } = await import('@/lib/whatsapp-otp.server');
  const result = await sendWhatsappLoginCode(parsed.data.phone);
  return Response.json({ result }, { status: STATUS[result] ?? 500 });
}

export const Route = createFileRoute('/api/send-whatsapp')({ server: { handlers: {
  POST: ({ request }) => send(request),
} } });

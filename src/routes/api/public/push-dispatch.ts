import { createFileRoute } from '@tanstack/react-router';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';

async function run(request: Request) {
  const denied = await authenticateCronRequest(request);
  if (denied) return denied;
  const { dispatchPush } = await import('@/lib/push-dispatch.server');
  return Response.json(await dispatchPush());
}

// Vercel Cron calls with GET; other schedulers may POST.
export const Route = createFileRoute('/api/public/push-dispatch')({ server: { handlers: {
  GET: ({ request }) => run(request),
  POST: ({ request }) => run(request),
} } });

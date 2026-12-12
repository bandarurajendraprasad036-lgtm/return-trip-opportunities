import { createFileRoute } from '@tanstack/react-router';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';

async function run(request: Request) {
  const denied = await authenticateCronRequest(request);
  if (denied) return denied;
  const { dispatchPush } = await import('@/lib/push-dispatch.server');
  try {
    return Response.json(await dispatchPush());
  } catch (error) {
    const [{ supabaseAdmin }, { raiseAdminAlert, errorText }] = await Promise.all([
      import('@/integrations/supabase/client.server'), import('@/lib/admin-alerts.server'),
    ]);
    await raiseAdminAlert(supabaseAdmin, 'database', 'dispatch', 'నోటిఫికేషన్ పంపే జాబ్ విఫలమైంది (డేటాబేస్ లోపం)', 'Notification job failed (database/service error)', errorText(error));
    throw error;
  }
}

// Vercel Cron calls with GET; other schedulers may POST.
export const Route = createFileRoute('/api/public/push-dispatch')({ server: { handlers: {
  GET: ({ request }) => run(request),
  POST: ({ request }) => run(request),
} } });

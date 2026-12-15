import { createFileRoute } from '@tanstack/react-router';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';

/**
 * The notification dispatcher, at a path the app server actually serves on Vercel. Every `/api/*` path is
 * answered only by the files in the root `api/` folder, so `/api/public/push-dispatch` returned 404 there and
 * no timed notices or phone pushes went out. The database scheduler (every minute) and Vercel Cron call this.
 */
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
    await raiseAdminAlert(supabaseAdmin, 'database', 'dispatch', 'నోటిఫికేషన్ పంపే జాబ్ విఫలమైంది (డేటాబేస్ లోపం)', 'Notification dispatch failed (database error)', errorText(error));
    throw error;
  }
}

export const Route = createFileRoute('/cron/push-dispatch')({ server: { handlers: {
  GET: ({ request }) => run(request),
  POST: ({ request }) => run(request),
} } });

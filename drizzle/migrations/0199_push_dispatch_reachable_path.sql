-- On Vercel every /api/* path is answered only by the root api/ folder, so /api/public/push-dispatch returned
-- 404 and no timed notices or phone pushes went out. The app serves the same dispatcher at /cron/push-dispatch;
-- the every-minute job keeps its existing authorization header and only its path changes.
DO $$
DECLARE job record;
BEGIN
  SELECT jobid, command INTO job FROM cron.job WHERE jobname = 'gayatri-push-dispatch';
  IF job.jobid IS NULL THEN RAISE EXCEPTION 'gayatri-push-dispatch job not found'; END IF;
  IF position('/api/public/push-dispatch' in job.command) = 0 AND position('/cron/push-dispatch' in job.command) = 0 THEN
    RAISE EXCEPTION 'push dispatch path not found in job';
  END IF;
  PERFORM cron.alter_job(job.jobid, command := replace(job.command, '/api/public/push-dispatch', '/cron/push-dispatch'));
END $$;

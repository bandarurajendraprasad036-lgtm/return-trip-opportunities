-- Daily 8 AM (IST) WhatsApp work alert through WaSender: when new work was posted in the last 24 hours
-- (పని ఇస్తాను / నాకు సర్వీస్ ప్రొవైడర్ కావాలి), people in the same town doing the same work get ONE message
-- that day: members who listed that work, and numbers the admin added (village listings). Subscribed members
-- get the "this work is yours" text, others the friendly invite. Numbers that replied NO are skipped.
CREATE TABLE IF NOT EXISTS public.daily_work_alert_log (
  day date NOT NULL,
  phone text NOT NULL,
  subscribed boolean NOT NULL,
  sent boolean,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, phone)
);
ALTER TABLE public.daily_work_alert_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS daily_work_alert_log_admin_read ON public.daily_work_alert_log;
CREATE POLICY daily_work_alert_log_admin_read ON public.daily_work_alert_log FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.work_area_key(_area text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(regexp_replace(trim(coalesce(_area, '')), '[\s/]+$', ''));
$$;

-- Claims up to _size numbers still due today (only between 08:00 and 09:00 IST). Server-only.
CREATE OR REPLACE FUNCTION public.claim_daily_work_alerts(_size integer DEFAULT 10)
 RETURNS TABLE(phone text, subscribed boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE local_now timestamp := now() AT TIME ZONE 'Asia/Kolkata'; today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  since timestamptz; until_ts timestamptz;
BEGIN
  IF local_now::time < time '08:00' OR local_now::time >= time '09:00' THEN RETURN; END IF;
  until_ts := (today + time '08:00') AT TIME ZONE 'Asia/Kolkata';
  since := until_ts - interval '24 hours';
  RETURN QUERY
  WITH works AS (
    SELECT w.user_id, public.free_work_category(w.category) cat, public.work_area_key(w.area) area,
           CASE w.section WHEN 'work-offered' THEN 'work-wanted' ELSE 'service-providers' END wanted_section
      FROM public.free_work_entries w
     WHERE w.section IN ('work-offered', 'service-wanted') AND w.created_at >= since AND w.created_at < until_ts
  ), member_hits AS (
    SELECT public.mobile10(p.phone) mobile, coalesce(public.has_work_membership(r.user_id), false) paid
      FROM works w
      JOIN public.free_work_entries r ON r.section = w.wanted_section AND public.free_work_category(r.category) = w.cat
       AND (public.work_area_key(r.area) = w.area OR w.area IN ('anywhere', 'ఎక్కడైనా') OR public.work_area_key(r.area) IN ('anywhere', 'ఎక్కడైనా'))
       AND r.user_id <> w.user_id
      JOIN public.profiles p ON p.id = r.user_id
  ), listed_hits AS (
    SELECT public.mobile10(v.phone) mobile, coalesce(public.has_work_membership(p.id), false) paid
      FROM works w
      JOIN public.village_listings v ON v.active AND public.free_work_category(v.category) = w.cat
       AND (public.work_area_key(v.town) = w.area OR w.area IN ('anywhere', 'ఎక్కడైనా'))
      LEFT JOIN public.profiles p ON public.mobile10(p.phone) = public.mobile10(v.phone) AND length(public.mobile10(v.phone)) = 10
     WHERE p.id IS NULL OR p.id NOT IN (SELECT user_id FROM works)
  ), due AS (
    SELECT h.mobile, bool_or(h.paid) paid FROM (SELECT * FROM member_hits UNION ALL SELECT * FROM listed_hits) h
     WHERE length(h.mobile) = 10
       AND NOT EXISTS (SELECT 1 FROM public.whatsapp_opt_outs o WHERE public.mobile10(o.phone) = h.mobile)
       AND NOT EXISTS (SELECT 1 FROM public.daily_work_alert_log l WHERE l.day = today AND l.phone = h.mobile)
     GROUP BY h.mobile LIMIT greatest(1, least(_size, 50))
  )
  INSERT INTO public.daily_work_alert_log AS l (day, phone, subscribed)
  SELECT today, d.mobile, coalesce(d.paid, false) FROM due d
  ON CONFLICT DO NOTHING
  RETURNING l.phone, l.subscribed;
END $function$;
REVOKE ALL ON FUNCTION public.claim_daily_work_alerts(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_daily_work_alerts(integer) TO service_role;

-- Every minute from 02:00 to 03:59 UTC (07:30-09:29 IST); the claim itself only works between 08:00 and 09:00 IST.
-- Reuses the WhatsApp campaign job's authorization header, so no secret is stored here.
DO $$
DECLARE cmd text;
BEGIN
  SELECT command INTO cmd FROM cron.job WHERE jobname = 'gayatri-whatsapp-campaigns';
  IF cmd IS NULL OR position('/api/cron-send-whatsapp' in cmd) = 0 THEN RAISE EXCEPTION 'whatsapp campaign job not found'; END IF;
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'gayatri-daily-work-8am';
  PERFORM cron.schedule('gayatri-daily-work-8am', '* 2,3 * * *', replace(cmd, '/api/cron-send-whatsapp', '/api/cron-daily-work'));
END $$;

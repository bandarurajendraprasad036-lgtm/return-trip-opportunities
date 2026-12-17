-- Smart notification routing + WhatsApp "Hi" onboarding + 5-day conversion sequence.
-- Nothing existing is removed; claim_daily_work_alerts is replaced with the same behaviour plus routing.

-- 1. One answer to "is this person on a paid / activated plan right now?" (scanner payment, admin grant,
--    approved request, founding free plan …). When every end date has passed it turns false again, so the
--    subscription reminders restart by themselves after the 3 months.
CREATE OR REPLACE FUNCTION public.subscription_active(_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT _user IS NOT NULL AND (
       EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _user AND p.prime_until > now())
    OR EXISTS (SELECT 1 FROM public.admin_plan_grants g WHERE g.user_id = _user AND g.revoked_at IS NULL AND g.starts_at <= now() AND g.ends_at > now())
    OR EXISTS (SELECT 1 FROM public.membership_access a WHERE a.user_id = _user AND a.revoked_at IS NULL AND a.starts_at <= now() AND a.ends_at > now())
    OR EXISTS (SELECT 1 FROM public.prime99_payments x WHERE x.user_id = _user AND x.status = 'approved' AND x.ends_at > now())
    OR EXISTS (SELECT 1 FROM public.membership_requests r WHERE r.user_id = _user AND r.status = 'approved' AND r.reviewed_at IS NOT NULL
                 AND r.reviewed_at + make_interval(months => coalesce(nullif(r.vehicle_plan_months, 0), 3)) > now())
    OR EXISTS (SELECT 1 FROM public.membership_payments m WHERE m.user_id = _user AND m.status = 'approved' AND m.reviewed_at + interval '3 months' > now())
    OR EXISTS (SELECT 1 FROM public.founding_members f WHERE f.user_id = _user AND f.free_until > now())
    OR EXISTS (SELECT 1 FROM public.free_membership_months f WHERE f.user_id = _user AND f.starts_on <= current_date AND f.ends_on >= current_date)
  ) $$;
REVOKE ALL ON FUNCTION public.subscription_active(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.subscription_active(uuid) TO service_role;

-- 2. App notification is "live" while the phone has a registered device. The push dispatcher deletes the
--    device when Firebase reports the token dead (app removed / permission withdrawn), which flips this to false.
CREATE OR REPLACE FUNCTION public.push_active(_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT _user IS NOT NULL AND EXISTS (SELECT 1 FROM public.push_devices d WHERE d.user_id = _user) $$;
REVOKE ALL ON FUNCTION public.push_active(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.push_active(uuid) TO service_role;

-- 3. WhatsApp "Hi" registrations and their conversion sequence.
CREATE TABLE IF NOT EXISTS public.whatsapp_onboarding (
  phone text PRIMARY KEY CHECK (phone ~ '^[6-9][0-9]{9}$'),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  stage text NOT NULL DEFAULT 'ask_town' CHECK (stage IN ('ask_town', 'ask_work', 'registered')),
  town text CHECK (char_length(town) BETWEEN 2 AND 80),
  work text CHECK (char_length(work) BETWEEN 2 AND 80),
  started_at timestamptz NOT NULL DEFAULT now(),
  registered_at timestamptz,
  step integer NOT NULL DEFAULT 0 CHECK (step BETWEEN 0 AND 5),
  last_sent_day date,
  last_kind text,
  last_channel text,
  last_notification_id uuid,
  last_message text,
  fallback_checked boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.whatsapp_onboarding ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin reads whatsapp onboarding" ON public.whatsapp_onboarding;
CREATE POLICY "admin reads whatsapp onboarding" ON public.whatsapp_onboarding FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));
CREATE INDEX IF NOT EXISTS whatsapp_onboarding_due ON public.whatsapp_onboarding (stage, last_sent_day);
CREATE INDEX IF NOT EXISTS whatsapp_onboarding_user ON public.whatsapp_onboarding (user_id);

-- Daily work alerts remember how they went out, so a failed app push can still go by WhatsApp the same morning.
ALTER TABLE public.daily_work_alert_log
  ADD COLUMN IF NOT EXISTS user_id uuid,
  ADD COLUMN IF NOT EXISTS channel text,
  ADD COLUMN IF NOT EXISTS notification_id uuid,
  ADD COLUMN IF NOT EXISTS message text,
  ADD COLUMN IF NOT EXISTS fallback_checked boolean NOT NULL DEFAULT true;

-- 4. 8 AM work alert: same matching as before, plus WhatsApp-registered people (town + work), real paid status
--    (subscription_active) for the wording, the user for app routing, and never two messages on one morning.
DROP FUNCTION IF EXISTS public.claim_daily_work_alerts(integer);
CREATE FUNCTION public.claim_daily_work_alerts(_size integer DEFAULT 10)
RETURNS TABLE(phone text, subscribed boolean, user_id uuid, push boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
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
    SELECT public.mobile10(p.phone) mobile, r.user_id uid
      FROM works w
      JOIN public.free_work_entries r ON r.section = w.wanted_section AND public.free_work_category(r.category) = w.cat
       AND (public.work_area_key(r.area) = w.area OR w.area IN ('anywhere', 'ఎక్కడైనా') OR public.work_area_key(r.area) IN ('anywhere', 'ఎక్కడైనా'))
       AND r.user_id <> w.user_id
      JOIN public.profiles p ON p.id = r.user_id
  ), listed_hits AS (
    SELECT public.mobile10(v.phone) mobile, p.id uid
      FROM works w
      JOIN public.village_listings v ON v.active AND public.free_work_category(v.category) = w.cat
       AND (public.work_area_key(v.town) = w.area OR w.area IN ('anywhere', 'ఎక్కడైనా'))
      LEFT JOIN public.profiles p ON public.mobile10(p.phone) = public.mobile10(v.phone) AND length(public.mobile10(v.phone)) = 10
     WHERE p.id IS NULL OR p.id NOT IN (SELECT works.user_id FROM works)
  ), onboarded_hits AS (
    SELECT o.phone mobile, o.user_id uid
      FROM works w
      JOIN public.whatsapp_onboarding o ON o.stage = 'registered' AND public.free_work_category(o.work) = w.cat
       AND (public.work_area_key(o.town) = w.area OR w.area IN ('anywhere', 'ఎక్కడైనా'))
     WHERE o.user_id IS NULL OR o.user_id NOT IN (SELECT works.user_id FROM works)
  ), due AS (
    SELECT h.mobile, (array_agg(h.uid) FILTER (WHERE h.uid IS NOT NULL))[1] uid
      FROM (SELECT * FROM member_hits UNION ALL SELECT * FROM listed_hits UNION ALL SELECT * FROM onboarded_hits) h
     WHERE length(h.mobile) = 10
       AND NOT EXISTS (SELECT 1 FROM public.whatsapp_opt_outs o WHERE public.mobile10(o.phone) = h.mobile)
       AND NOT EXISTS (SELECT 1 FROM public.daily_work_alert_log l WHERE l.day = today AND l.phone = h.mobile)
       AND NOT EXISTS (SELECT 1 FROM public.whatsapp_onboarding ob WHERE ob.phone = h.mobile AND ob.last_sent_day = today)
     GROUP BY h.mobile LIMIT greatest(1, least(_size, 50))
  )
  INSERT INTO public.daily_work_alert_log AS l (day, phone, subscribed, user_id)
  SELECT today, d.mobile, public.subscription_active(d.uid), d.uid FROM due d
  ON CONFLICT DO NOTHING
  RETURNING l.phone, l.subscribed, l.user_id, public.push_active(l.user_id);
END $function$;
REVOKE ALL ON FUNCTION public.claim_daily_work_alerts(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_daily_work_alerts(integer) TO service_role;

-- 5. One onboarding message per person per morning (08:10-09:00 IST), only from the morning after they registered.
--    kind: day1 setup link · day2 reminder (only while the bell is not allowed) · day3 trust · day4 benefit ·
--    day5 polite subscription request · sunday_setup / sunday_subscribe (after day 5, Sundays only).
--    Paid members never get day3-5 or subscription reminders. A day with nothing to send still uses that day.
CREATE OR REPLACE FUNCTION public.claim_onboarding_messages(_size integer DEFAULT 10)
RETURNS TABLE(phone text, user_id uuid, kind text, business boolean, push boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE local_now timestamp := now() AT TIME ZONE 'Asia/Kolkata'; today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  row_ record; paid boolean; has_push boolean; next_step integer; chosen text;
BEGIN
  IF local_now::time < time '08:10' OR local_now::time >= time '09:00' THEN RETURN; END IF;
  FOR row_ IN
    SELECT o.* FROM public.whatsapp_onboarding o
     WHERE o.stage = 'registered'
       AND o.registered_at < (today + time '08:00') AT TIME ZONE 'Asia/Kolkata'
       AND (o.last_sent_day IS NULL OR o.last_sent_day < today)
       AND (o.step < 5 OR extract(isodow FROM today) = 7)
       AND NOT EXISTS (SELECT 1 FROM public.whatsapp_opt_outs x WHERE public.mobile10(x.phone) = o.phone)
       AND NOT EXISTS (SELECT 1 FROM public.daily_work_alert_log l WHERE l.day = today AND l.phone = o.phone)
     ORDER BY o.registered_at
     LIMIT greatest(1, least(_size, 50))
     FOR UPDATE SKIP LOCKED
  LOOP
    paid := public.subscription_active(row_.user_id);
    has_push := public.push_active(row_.user_id);
    next_step := least(row_.step + 1, 5);
    chosen := CASE
      WHEN row_.step >= 5 THEN CASE WHEN NOT has_push THEN 'sunday_setup' WHEN NOT paid THEN 'sunday_subscribe' END
      WHEN next_step = 1 THEN CASE WHEN has_push THEN NULL ELSE 'day1' END
      WHEN next_step = 2 THEN CASE WHEN has_push THEN NULL ELSE 'day2' END
      WHEN paid THEN NULL
      ELSE 'day' || next_step END;
    UPDATE public.whatsapp_onboarding o
       SET step = next_step, last_sent_day = today, last_kind = chosen,
           last_channel = CASE WHEN chosen IS NULL THEN NULL WHEN has_push THEN 'app' ELSE 'whatsapp' END,
           last_notification_id = NULL, last_message = NULL, fallback_checked = true, updated_at = now()
     WHERE o.phone = row_.phone;
    IF chosen IS NOT NULL THEN
      phone := row_.phone; user_id := row_.user_id; kind := chosen; push := has_push AND row_.user_id IS NOT NULL;
      business := coalesce(row_.work, '') ~* '(business|బిజినెస్|వ్యాపార|shop|షాప్|lorry|లారీ|transport|ట్రాన్స్‌పోర్ట్|vehicle|వెహికల్|owner|ఓనర్)'
        OR EXISTS (SELECT 1 FROM public.saved_contacts s WHERE s.phone = row_.phone AND s.category IN ('businesses', 'lorry_owners', 'car_auto_owners', 'vehicle_drivers'));
      RETURN NEXT;
    END IF;
  END LOOP;
END $function$;
REVOKE ALL ON FUNCTION public.claim_onboarding_messages(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_onboarding_messages(integer) TO service_role;

-- 6. App pushes sent this morning that Firebase did not accept within 15 minutes go out again by WhatsApp.
CREATE OR REPLACE FUNCTION public.claim_push_fallbacks(_size integer DEFAULT 20)
RETURNS TABLE(phone text, message text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE today date := (now() AT TIME ZONE 'Asia/Kolkata')::date; lim integer := greatest(1, least(_size, 50));
BEGIN
  RETURN QUERY
  WITH due AS (
    SELECT o.phone FROM public.whatsapp_onboarding o
     WHERE o.last_sent_day = today AND o.last_channel = 'app' AND NOT o.fallback_checked AND o.updated_at < now() - interval '15 minutes'
     LIMIT lim FOR UPDATE SKIP LOCKED
  ), done AS (
    UPDATE public.whatsapp_onboarding o
       SET fallback_checked = true, updated_at = now(),
           last_channel = CASE WHEN EXISTS (SELECT 1 FROM public.push_deliveries d WHERE d.notification_id = o.last_notification_id AND d.status = 'accepted') THEN 'app' ELSE 'whatsapp_fallback' END
      FROM due WHERE o.phone = due.phone
    RETURNING o.phone, o.last_message, o.last_channel
  )
  SELECT done.phone, done.last_message FROM done WHERE done.last_channel = 'whatsapp_fallback' AND done.last_message IS NOT NULL;

  RETURN QUERY
  WITH due AS (
    SELECT l.day, l.phone FROM public.daily_work_alert_log l
     WHERE l.day = today AND l.channel = 'app' AND NOT l.fallback_checked AND l.created_at < now() - interval '15 minutes'
     LIMIT lim FOR UPDATE SKIP LOCKED
  ), done AS (
    UPDATE public.daily_work_alert_log l
       SET fallback_checked = true,
           channel = CASE WHEN EXISTS (SELECT 1 FROM public.push_deliveries d WHERE d.notification_id = l.notification_id AND d.status = 'accepted') THEN 'app' ELSE 'whatsapp_fallback' END
      FROM due WHERE l.day = due.day AND l.phone = due.phone
    RETURNING l.phone, l.message, l.channel
  )
  SELECT done.phone, done.message FROM done WHERE done.channel = 'whatsapp_fallback' AND done.message IS NOT NULL;
END $function$;
REVOKE ALL ON FUNCTION public.claim_push_fallbacks(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_push_fallbacks(integer) TO service_role;

-- The scheduler window must reach past 09:15 IST for the last fallbacks; it already runs 07:30-09:29 IST.

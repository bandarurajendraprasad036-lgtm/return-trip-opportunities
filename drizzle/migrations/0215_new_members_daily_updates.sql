-- Daily morning updates for everyone, every day (one message per person per morning, NO replies skipped):
--   * not set up yet (no app bell): "download the app, ring the bell, give your mobile" (daily_setup) until done;
--   * members (bell on): "post today / ring the bell today" (daily_post), as an app push with WhatsApp fallback.
-- Days 1-5 and the Sunday subscription reminder stay as they were. App sign-ups (Gmail / mobile OTP) with a
-- mobile number are enrolled here too, and WhatsApp "Hi" senders who never finished get the setup reminder.

CREATE OR REPLACE FUNCTION public.claim_onboarding_messages(_size integer DEFAULT 10)
 RETURNS TABLE(phone text, user_id uuid, kind text, business boolean, push boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE local_now timestamp := now() AT TIME ZONE 'Asia/Kolkata'; today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  cutoff timestamptz := ((now() AT TIME ZONE 'Asia/Kolkata')::date + time '08:00') AT TIME ZONE 'Asia/Kolkata';
  row_ record; paid boolean; setup_done boolean; next_step integer; chosen text;
BEGIN
  IF local_now::time < time '08:10' OR local_now::time >= time '09:00' THEN RETURN; END IF;

  -- App members (Gmail / mobile OTP) with a mobile number join the daily updates.
  INSERT INTO public.whatsapp_onboarding AS o (phone, user_id, stage, registered_at, step)
  SELECT DISTINCT ON (public.mobile10(p.phone)) public.mobile10(p.phone), p.id, 'registered', p.created_at, 0
    FROM public.profiles p
   WHERE public.mobile10(p.phone) ~ '^[6-9][0-9]{9}$'
   ORDER BY public.mobile10(p.phone), p.created_at
  ON CONFLICT ON CONSTRAINT whatsapp_onboarding_pkey DO UPDATE SET user_id = EXCLUDED.user_id, updated_at = now()
   WHERE o.user_id IS NULL;

  FOR row_ IN
    SELECT o.* FROM public.whatsapp_onboarding o
     WHERE (o.stage = 'registered' AND o.registered_at < cutoff
            OR o.stage IN ('ask_town', 'ask_work') AND o.started_at < cutoff)
       AND (o.last_sent_day IS NULL OR o.last_sent_day < today)
       AND NOT EXISTS (SELECT 1 FROM public.whatsapp_opt_outs x WHERE public.mobile10(x.phone) = o.phone)
       AND NOT EXISTS (SELECT 1 FROM public.daily_work_alert_log l WHERE l.day = today AND l.phone = o.phone)
     ORDER BY coalesce(o.registered_at, o.started_at)
     LIMIT greatest(1, least(_size, 50))
     FOR UPDATE SKIP LOCKED
  LOOP
    paid := public.subscription_active(row_.user_id);
    -- Set up = has the app with the bell allowed (a push device) on an account that has this mobile number.
    setup_done := row_.user_id IS NOT NULL AND public.push_active(row_.user_id);
    next_step := CASE WHEN row_.stage = 'registered' THEN least(row_.step + 1, 5) ELSE row_.step END;
    chosen := CASE
      WHEN row_.stage <> 'registered' THEN 'daily_setup'
      WHEN row_.step < 5 THEN CASE
        WHEN next_step IN (1, 2) THEN CASE WHEN setup_done THEN 'daily_post' ELSE 'day' || next_step END
        WHEN paid THEN CASE WHEN setup_done THEN 'daily_post' ELSE 'daily_setup' END
        ELSE 'day' || next_step END
      WHEN extract(isodow FROM today) = 7 THEN CASE WHEN NOT setup_done THEN 'sunday_setup' WHEN NOT paid THEN 'sunday_subscribe' ELSE 'daily_post' END
      WHEN NOT setup_done THEN 'daily_setup'
      ELSE 'daily_post' END;
    UPDATE public.whatsapp_onboarding o
       SET step = next_step, last_sent_day = today, last_kind = chosen,
           last_channel = CASE WHEN setup_done THEN 'app' ELSE 'whatsapp' END,
           last_notification_id = NULL, last_message = NULL, fallback_checked = true, updated_at = now()
     WHERE o.phone = row_.phone;
    phone := row_.phone; user_id := row_.user_id; kind := chosen; push := setup_done;
    business := coalesce(row_.work, '') ~* '(business|బిజినెస్|వ్యాపార|shop|షాప్|lorry|లారీ|transport|ట్రాన్స్‌పోర్ట్|vehicle|వెహికల్|owner|ఓనర్)'
      OR EXISTS (SELECT 1 FROM public.saved_contacts s WHERE s.phone = row_.phone AND s.category IN ('businesses', 'lorry_owners', 'car_auto_owners', 'vehicle_drivers'));
    RETURN NEXT;
  END LOOP;
END $function$;

REVOKE ALL ON FUNCTION public.claim_onboarding_messages(integer) FROM PUBLIC, anon, authenticated;

-- Admin "New members": app sign-ups (Gmail / mobile OTP / WhatsApp) and WhatsApp "Hi" senders not finished yet.
CREATE OR REPLACE FUNCTION public.admin_new_members(_days integer DEFAULT 30)
 RETURNS TABLE(user_id uuid, full_name text, email text, phone text, town text, joined_at timestamptz,
               method text, bell boolean, stage text, last_update_day date, last_update_kind text, opted_out boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(_days, 30), 365)));
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN RAISE EXCEPTION 'ADMIN_ONLY' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  WITH members AS (
    SELECT p.id, p.full_name, p.email, public.mobile10(p.phone) mobile, p.location, p.created_at
      FROM public.profiles p WHERE p.created_at >= since
  )
  SELECT m.id, coalesce(m.full_name, ''), m.email, coalesce(m.mobile, ''), coalesce(nullif(m.location, ''), o.town, ''), m.created_at,
         CASE WHEN m.email IS NOT NULL THEN 'gmail' WHEN o.started_at IS NOT NULL AND o.started_at <= m.created_at + interval '5 minutes' THEN 'whatsapp' ELSE 'mobile' END,
         public.push_active(m.id), coalesce(o.stage, 'registered'), o.last_sent_day, o.last_kind,
         EXISTS (SELECT 1 FROM public.whatsapp_opt_outs x WHERE public.mobile10(x.phone) = m.mobile)
    FROM members m
    LEFT JOIN public.whatsapp_onboarding o ON o.phone = m.mobile
  UNION ALL
  SELECT NULL::uuid, '', NULL::text, o.phone, coalesce(o.town, ''), o.started_at, 'whatsapp', false, o.stage, o.last_sent_day, o.last_kind,
         EXISTS (SELECT 1 FROM public.whatsapp_opt_outs x WHERE public.mobile10(x.phone) = o.phone)
    FROM public.whatsapp_onboarding o
   WHERE o.started_at >= since
     AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE public.mobile10(p.phone) = o.phone OR p.id = o.user_id)
  ORDER BY 6 DESC
  LIMIT 500;
END $function$;

REVOKE ALL ON FUNCTION public.admin_new_members(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_new_members(integer) TO authenticated;

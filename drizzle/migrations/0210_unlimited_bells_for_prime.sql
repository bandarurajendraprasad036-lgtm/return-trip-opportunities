-- No daily bell limit for admins, the main admin number (7032436036, verified), and ₹749 / Permanent Prime members.
-- plan_tier() = 'p749' already covers admins, admin-granted 749 (Permanent Prime) and approved ₹749 memberships.
CREATE OR REPLACE FUNCTION public.unlimited_bells(_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT _user IS NOT NULL AND (
    public.has_role(_user, 'admin')
    OR public.plan_tier(_user) = 'p749'
    OR EXISTS (SELECT 1 FROM public.phone_verifications v WHERE v.user_id = _user AND v.verified_at IS NOT NULL AND right(v.phone, 10) = '7032436036')
  )
$function$;
REVOKE EXECUTE ON FUNCTION public.unlimited_bells(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unlimited_bells(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.consume_daily_bell()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  caller uuid := auth.uid();
  today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  used integer;
BEGIN
  IF caller IS NULL OR public.unlimited_bells(caller) THEN RETURN; END IF;
  IF coalesce(current_setting('app.daily_bell_counted', true), '') = '1' THEN RETURN; END IF;
  INSERT INTO public.bell_daily_usage AS u (user_id, day, rings) VALUES (caller, today, 1)
  ON CONFLICT (user_id, day) DO UPDATE SET rings = u.rings + 1
  RETURNING rings INTO used;
  IF used > 3 THEN RAISE EXCEPTION 'DAILY_BELL_LIMIT'; END IF;
  PERFORM set_config('app.daily_bell_counted', '1', true);
END $function$;

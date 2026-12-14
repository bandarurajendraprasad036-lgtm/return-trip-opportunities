-- 24-hour bell (vehicle owners), 3 bells per day, plan tiers (Free / ₹349 / ₹749),
-- area-wise first 10 free ₹749 for non vehicle owners, and admin free plan activation.

-- 1. 24-hour bell: alerts and sound at any hour; only a phone without internet misses them.
ALTER TABLE public.notification_preferences ADD COLUMN IF NOT EXISTS always_on boolean NOT NULL DEFAULT false;

-- 2. At most 3 bells per user per India day (admins exempt). One ring counts once even when
--    one bell function calls another inside the same transaction.
CREATE TABLE IF NOT EXISTS public.bell_daily_usage (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day date NOT NULL,
  rings integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);
ALTER TABLE public.bell_daily_usage ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS bell_daily_usage_own_read ON public.bell_daily_usage;
CREATE POLICY bell_daily_usage_own_read ON public.bell_daily_usage FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.consume_daily_bell() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  caller uuid := auth.uid();
  today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  used integer;
BEGIN
  IF caller IS NULL OR public.has_role(caller, 'admin') THEN RETURN; END IF;
  IF coalesce(current_setting('app.daily_bell_counted', true), '') = '1' THEN RETURN; END IF;
  INSERT INTO public.bell_daily_usage AS u (user_id, day, rings) VALUES (caller, today, 1)
  ON CONFLICT (user_id, day) DO UPDATE SET rings = u.rings + 1
  RETURNING rings INTO used;
  IF used > 3 THEN RAISE EXCEPTION 'DAILY_BELL_LIMIT'; END IF;
  PERFORM set_config('app.daily_bell_counted', '1', true);
END $$;
REVOKE ALL ON FUNCTION public.consume_daily_bell() FROM public, anon;

CREATE OR REPLACE FUNCTION public.my_bells_left_today() RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT CASE WHEN auth.uid() IS NULL THEN 0 WHEN public.has_role(auth.uid(), 'admin') THEN 99
    ELSE greatest(0, 3 - coalesce((SELECT rings FROM public.bell_daily_usage WHERE user_id = auth.uid() AND day = (now() AT TIME ZONE 'Asia/Kolkata')::date), 0)) END
$$;
GRANT EXECUTE ON FUNCTION public.my_bells_left_today() TO authenticated;

DO $$
DECLARE fn text; def text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['ring_post', 'ring_vehicle_demand', 'ring_vehicle_board', 'ring_service', 'ring_free_work', 'ring_chat'] LOOP
    FOR def IN SELECT pg_get_functiondef(p.oid) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = fn LOOP
      IF position('consume_daily_bell' IN def) = 0 THEN
        EXECUTE regexp_replace(def, '\mBEGIN\M', 'BEGIN PERFORM public.consume_daily_bell();', 'i');
      END IF;
    END LOOP;
  END LOOP;
END $$;

-- 3. Admin free plan activation (no payment): ₹349 or ₹749 for 3 months, revocable.
CREATE TABLE IF NOT EXISTS public.admin_plan_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount integer NOT NULL CHECK (amount IN (349, 749)),
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL DEFAULT now() + interval '90 days',
  granted_by uuid REFERENCES auth.users(id),
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS admin_plan_grants_user_idx ON public.admin_plan_grants (user_id) WHERE revoked_at IS NULL;
ALTER TABLE public.admin_plan_grants ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS admin_plan_grants_read ON public.admin_plan_grants;
CREATE POLICY admin_plan_grants_read ON public.admin_plan_grants FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.active_admin_plan(_user uuid) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT max(amount) FROM public.admin_plan_grants
  WHERE user_id = _user AND revoked_at IS NULL AND starts_at <= now() AND ends_at > now()
$$;

CREATE OR REPLACE FUNCTION public.has_paid_bell(_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT _user IS NOT NULL AND public.account_allowed(_user) AND (
    public.has_role(_user, 'admin')
    OR coalesce(public.free_offer_until(_user) > now(), false)
    OR public.active_admin_plan(_user) IS NOT NULL
    OR EXISTS (SELECT 1 FROM public.membership_access a JOIN public.membership_requests r ON r.id = a.request_id AND r.user_id = a.user_id
      WHERE a.user_id = _user AND a.revoked_at IS NULL AND a.starts_at <= now() AND a.ends_at > now()
        AND r.amount IN (349, 749) AND r.vehicle_plan_months = 3 AND r.status = 'approved')
    OR EXISTS (SELECT 1 FROM public.prime99_payments WHERE user_id = _user AND payment_purpose = 'membership'
      AND payable_amount = 349 AND plan_months = 3 AND status = 'approved' AND received_at <= now() AND ends_at > now()))
$$;

-- 4. Plan tier: 'p749' (incl. admin, free offers and admin ₹749 grants), 'p349', or 'free'.
CREATE OR REPLACE FUNCTION public.plan_tier(_user uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT CASE
    WHEN _user IS NULL OR NOT public.account_allowed(_user) THEN 'free'
    WHEN public.has_role(_user, 'admin')
      OR coalesce(public.free_offer_until(_user) > now(), false)
      OR public.active_admin_plan(_user) = 749
      OR EXISTS (SELECT 1 FROM public.membership_access a JOIN public.membership_requests r ON r.id = a.request_id AND r.user_id = a.user_id
        WHERE a.user_id = _user AND a.revoked_at IS NULL AND a.starts_at <= now() AND a.ends_at > now() AND r.amount = 749 AND r.status = 'approved')
      THEN 'p749'
    WHEN public.has_paid_bell(_user) THEN 'p349'
    ELSE 'free' END
$$;

CREATE OR REPLACE FUNCTION public.my_plan_tier() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$ SELECT public.plan_tier(auth.uid()) $$;
GRANT EXECUTE ON FUNCTION public.my_plan_tier() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_grant_plan(_user uuid, _amount integer, _enable boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  IF _amount NOT IN (349, 749) THEN RAISE EXCEPTION 'INVALID_PLAN'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user) THEN RAISE EXCEPTION 'PROFILE_REQUIRED'; END IF;
  UPDATE public.admin_plan_grants SET revoked_at = now() WHERE user_id = _user AND revoked_at IS NULL;
  IF _enable THEN
    INSERT INTO public.admin_plan_grants (user_id, amount, granted_by) VALUES (_user, _amount, auth.uid());
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.admin_grant_plan(uuid, integer, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_grant_plan(uuid, integer, boolean) TO authenticated;

-- 5. ₹749: number, photo and name show even when hidden (the owner is told on their privacy switches);
--    voice/video calls are a ₹749 feature (₹349 has no calls); live route alerts follow ₹749.
CREATE OR REPLACE FUNCTION public.contact_field_allowed(_owner uuid, _field text, _vehicle boolean DEFAULT false) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(public.has_role(auth.uid(), 'admin'), false)
    OR (auth.uid() IS NOT NULL AND _field IN ('name', 'phone', 'photo') AND public.plan_tier(auth.uid()) = 'p749' AND public.account_allowed(_owner))
    OR (auth.uid() IS NOT NULL AND NOT public.chat_only_viewer() AND (NOT _vehicle OR public.has_paid_bell(auth.uid()))
      AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _owner AND public.account_allowed(p.id) AND p.public_bell_consent
        AND CASE _field WHEN 'name' THEN NOT coalesce(p.hide_name, true) WHEN 'phone' THEN NOT coalesce(p.hide_phone, true)
          WHEN 'photo' THEN NOT coalesce(p.hide_photo, true) ELSE false END))
$$;

CREATE OR REPLACE FUNCTION public.can_call_member(_other uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT auth.uid() IS NOT NULL AND _other IS NOT NULL AND auth.uid() <> _other
    AND public.account_allowed(auth.uid()) AND public.account_allowed(_other)
    AND (public.has_role(auth.uid(), 'admin') OR public.has_role(_other, 'admin') OR public.plan_tier(auth.uid()) = 'p749'
      OR EXISTS (SELECT 1 FROM public.app_calls c WHERE c.caller_id = _other AND c.callee_id = auth.uid() AND c.ended_at IS NULL
        AND c.created_at > now() - interval '2 hours' AND public.plan_tier(c.caller_id) = 'p749'))
    AND (public.can_post_chat(NULL, _other) OR EXISTS (SELECT 1 FROM public.messages
      WHERE (sender_id = auth.uid() AND receiver_id = _other) OR (sender_id = _other AND receiver_id = auth.uid())))
$$;

CREATE OR REPLACE FUNCTION public.route_alert_access(_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.plan_tier(_user) = 'p749'
    OR (public.account_allowed(_user) AND EXISTS (SELECT 1 FROM public.profiles WHERE id = _user AND created_at > now() - interval '1 month'))
$$;

-- 6. Area-wise first 10 free ₹749 for everyone except vehicle owners (vehicle owners pay).
DROP TRIGGER IF EXISTS posts_vehicle_pioneer ON public.posts;

CREATE OR REPLACE FUNCTION public.member_area_pioneer() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE kind text; town text;
BEGIN
  IF TG_TABLE_NAME = 'account_programs' THEN
    kind := NEW.member_kind;
    SELECT location INTO town FROM public.profiles WHERE id = NEW.user_id;
    IF coalesce(kind, '') NOT IN ('', 'owner') THEN PERFORM public.claim_area_pioneer(NEW.user_id, town, kind); END IF;
  ELSE
    SELECT member_kind INTO kind FROM public.account_programs WHERE user_id = NEW.id;
    IF coalesce(kind, '') NOT IN ('', 'owner') THEN PERFORM public.claim_area_pioneer(NEW.id, NEW.location, kind); END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS account_programs_area_pioneer ON public.account_programs;
CREATE TRIGGER account_programs_area_pioneer AFTER INSERT OR UPDATE OF member_kind ON public.account_programs
  FOR EACH ROW EXECUTE FUNCTION public.member_area_pioneer();
DROP TRIGGER IF EXISTS profiles_area_pioneer ON public.profiles;
CREATE TRIGGER profiles_area_pioneer AFTER UPDATE OF location ON public.profiles
  FOR EACH ROW WHEN (coalesce(NEW.location, '') <> coalesce(OLD.location, '')) EXECUTE FUNCTION public.member_area_pioneer();

CREATE OR REPLACE FUNCTION public.area_free_slots_left(_town text) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$ SELECT public.area_pioneer_slots(_town) $$;
GRANT EXECUTE ON FUNCTION public.area_free_slots_left(text) TO anon, authenticated;

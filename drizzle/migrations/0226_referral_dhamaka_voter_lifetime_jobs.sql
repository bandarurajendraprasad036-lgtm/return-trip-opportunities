-- 1. Referral Dhamaka: referrals from a ?ref= link are recorded automatically once the new member has a mobile
--    (previously only an unmounted form recorded them, so nothing counted). Public live top 10 with photo, name,
--    college/shop/village, last 4 mobile digits and count. Members set their place in the profile.
-- 2. Daily bell notice with the top 3 for everyone (via the every-minute push dispatch, once per person per day).
-- 3. Everyone who votes in any competition gets the lifetime membership, except service providers and vehicle
--    owners (checked whenever the plan is read, so becoming a provider/owner later ends it).
-- 4. Jobs: employers get 3 free job posts in their first 6 months; job seekers post freely for 365 days, after which
--    the admin is alerted and decides per person whether to keep them free or charge.
-- All offers are switched by the public setting `growth_offers` (admin panel).

-- ---------- settings ----------
DROP POLICY IF EXISTS "settings readable" ON public.app_settings;
CREATE POLICY "settings readable" ON public.app_settings FOR SELECT
  USING (key = ANY (ARRAY['home_controls', 'payment_scanner_image', 'youtube_url', 'home_announcements', 'membership_plans',
                          'user_dashboard_script', 'competition_promo', 'growth_offers']) OR public.has_role(auth.uid(), 'admin'::app_role));

CREATE OR REPLACE FUNCTION public.growth_offer_on(_part text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT coalesce((SELECT (value::jsonb -> _part ->> 'enabled')::boolean FROM public.app_settings WHERE key = 'growth_offers'), true)
$function$;

-- ---------- 1. referrals ----------
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS public_place text;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_public_place_length;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_public_place_length CHECK (public_place IS NULL OR char_length(public_place) <= 60);

CREATE OR REPLACE FUNCTION public.set_my_public_place(_place text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE clean text := nullif(left(trim(regexp_replace(coalesce(_place, ''), '\s+', ' ', 'g')), 60), '');
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  UPDATE public.profiles SET public_place = clean WHERE id = auth.uid();
  RETURN clean;
END $function$;

-- A referral counts once per new account and once per mobile number; never self, never in a loop.
CREATE OR REPLACE FUNCTION public.claim_my_referral(_code text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE me public.profiles; ref public.profiles; ph text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RETURN 'SIGN_IN_REQUIRED'; END IF;
  PERFORM pg_advisory_xact_lock(781105);
  SELECT * INTO me FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF me.id IS NULL THEN RETURN 'SIGN_IN_REQUIRED'; END IF;
  IF EXISTS (SELECT 1 FROM public.referral_vip_joins WHERE joined_user = me.id) THEN RETURN 'ALREADY_JOINED'; END IF;
  ph := public.mobile10(coalesce(me.phone, ''));
  IF ph IS NULL OR ph !~ '^[6-9][0-9]{9}$' THEN RETURN 'MOBILE_REQUIRED'; END IF;
  IF me.created_at < now() - interval '7 days' THEN RETURN 'NOT_NEW'; END IF;
  SELECT * INTO ref FROM public.profiles WHERE referral_code = upper(trim(coalesce(_code, '')));
  IF ref.id IS NULL OR ref.id = me.id OR NOT public.account_allowed(ref.id) THEN RETURN 'INVALID_CODE'; END IF;
  IF public.mobile10(coalesce(ref.phone, '')) = ph THEN RETURN 'INVALID_CODE'; END IF;
  IF EXISTS (SELECT 1 FROM public.referral_vip_joins j JOIN public.profiles p ON p.id = j.joined_user WHERE public.mobile10(p.phone) = ph) THEN RETURN 'MOBILE_USED'; END IF;
  IF EXISTS (WITH RECURSIVE ancestors(id) AS (SELECT ref.id UNION SELECT j.referrer_id FROM public.referral_vip_joins j JOIN ancestors a ON j.joined_user = a.id)
             SELECT 1 FROM ancestors WHERE id = me.id) THEN RETURN 'INVALID_CODE'; END IF;
  INSERT INTO public.referral_vip_campaign(id) VALUES (true) ON CONFLICT DO NOTHING;
  INSERT INTO public.referral_vip_joins(joined_user, referrer_id) VALUES (me.id, ref.id);
  PERFORM set_config('app.trusted', '1', true);
  UPDATE public.profiles SET referred_by = ref.id, referred_at = now() WHERE id = me.id;
  PERFORM set_config('app.trusted', '', true);
  PERFORM public.refresh_referral_vip_notices();
  RETURN 'JOINED';
END $function$;

CREATE OR REPLACE FUNCTION public.referral_dhamaka_ranks()
 RETURNS TABLE(user_id uuid, joins bigint, rank_no bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT j.referrer_id, count(*), row_number() OVER (ORDER BY count(*) DESC, max(j.joined_at), j.referrer_id)
    FROM public.referral_vip_joins j
   WHERE public.account_allowed(j.referrer_id) AND public.account_allowed(j.joined_user)
   GROUP BY j.referrer_id
$function$;

-- Public live board: top 10 (photo path only for a member's own uploaded photo unless hidden; signed on the server).
CREATE OR REPLACE FUNCTION public.referral_dhamaka_board()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN NOT public.growth_offer_on('referral') THEN jsonb_build_object('enabled', false, 'rows', '[]'::jsonb, 'participants', 0)
  ELSE jsonb_build_object('enabled', true,
    'participants', (SELECT count(*) FROM public.referral_dhamaka_ranks()),
    'rows', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'rank', r.rank_no, 'count', r.joins,
        'name', CASE WHEN coalesce(p.hide_name, false) OR nullif(trim(p.full_name), '') IS NULL THEN 'సభ్యుడు' ELSE left(trim(p.full_name), 40) END,
        'place', coalesce(p.public_place, nullif(trim(p.location), ''), ''),
        'mobile_last4', CASE WHEN coalesce(p.hide_phone, false) THEN '' ELSE right(coalesce(public.mobile10(p.phone), ''), 4) END,
        'photo_path', CASE WHEN NOT coalesce(p.hide_photo, false) AND p.photo_path LIKE p.id::text || '/%' THEN p.photo_path ELSE '' END
      ) ORDER BY r.rank_no)
      FROM public.referral_dhamaka_ranks() r JOIN public.profiles p ON p.id = r.user_id WHERE r.rank_no <= 10), '[]'::jsonb)) END
$function$;

CREATE OR REPLACE FUNCTION public.my_referral_standing()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE jsonb_build_object(
    'code', (SELECT referral_code FROM public.profiles WHERE id = auth.uid()),
    'count', coalesce((SELECT joins FROM public.referral_dhamaka_ranks() WHERE user_id = auth.uid()), 0),
    'rank', (SELECT rank_no FROM public.referral_dhamaka_ranks() WHERE user_id = auth.uid())) END
$function$;

-- ---------- 2. daily top-3 bell notice for everyone ----------
CREATE OR REPLACE FUNCTION public.referral_top3_text()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN count(*) = 0 THEN NULL ELSE
    '🏆 రిఫరల్ ధమాకా — ఈరోజు ముందంజలో: ' || string_agg(
      CASE r.rank_no WHEN 1 THEN '🥇 ' WHEN 2 THEN '🥈 ' ELSE '🥉 ' END ||
      CASE WHEN coalesce(p.hide_name, false) OR nullif(trim(p.full_name), '') IS NULL THEN 'సభ్యుడు' ELSE left(trim(p.full_name), 40) END ||
      coalesce(' (' || coalesce(p.public_place, nullif(trim(p.location), '')) || ')', '') || ' — ' || r.joins || ' రిఫరల్స్', ' · ' ORDER BY r.rank_no)
    || '. మీరూ షేర్ చేసి ముందుకు రండి!' END
  FROM public.referral_dhamaka_ranks() r JOIN public.profiles p ON p.id = r.user_id WHERE r.rank_no <= 3
$function$;

CREATE OR REPLACE FUNCTION public.dispatch_daily_referral_board()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE person record; notice uuid; today date := (now() AT TIME ZONE 'Asia/Kolkata')::date; n integer := 0; top3 text; mine text;
BEGIN
  IF NOT public.growth_offer_on('referral') THEN RETURN 0; END IF;
  -- Morning only (from 9 AM IST), so the daily notice is not sent in the night.
  IF extract(hour FROM now() AT TIME ZONE 'Asia/Kolkata') < 9 THEN RETURN 0; END IF;
  top3 := public.referral_top3_text();
  IF top3 IS NULL THEN RETURN 0; END IF;
  FOR person IN
    SELECT p.id, r.joins, r.rank_no FROM public.profiles p LEFT JOIN public.referral_dhamaka_ranks() r ON r.user_id = p.id
     WHERE public.can_notify(p.id) AND NOT EXISTS (SELECT 1 FROM public.daily_referral_board_notices d WHERE d.user_id = p.id AND d.day = today)
     ORDER BY p.id LIMIT 200
  LOOP
    INSERT INTO public.daily_referral_board_notices(user_id, day) VALUES (person.id, today) ON CONFLICT DO NOTHING;
    IF FOUND THEN
      mine := CASE WHEN person.joins IS NULL THEN '' ELSE ' మీ ద్వారా ' || person.joins || ' రిఫరల్స్ · మీ స్థానం: ' || person.rank_no || '.' END;
      INSERT INTO public.notifications(user_id, message) VALUES (person.id, top3 || mine) RETURNING id INTO notice;
      UPDATE public.daily_referral_board_notices SET notification_id = notice WHERE user_id = person.id AND day = today;
      n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END $function$;

-- ---------- 3. lifetime membership for voters ----------
CREATE TABLE IF NOT EXISTS public.voter_lifetime_members (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  granted_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL
);
ALTER TABLE public.voter_lifetime_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.voter_lifetime_members FROM anon, authenticated;

-- Service providers (plumber, electrician, AC mechanic, mason…) and vehicle owners are not covered by the free plan.
CREATE OR REPLACE FUNCTION public.is_provider_or_vehicle_owner(_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.service_profiles s WHERE s.user_id = _user)
      OR EXISTS (SELECT 1 FROM public.posts p WHERE p.user_id = _user AND p.module = 'vehicle' AND p.kind = 'owner')
      OR EXISTS (SELECT 1 FROM public.posts p WHERE p.user_id = _user AND p.module = 'job' AND coalesce(p.service_type, '') = 'service' AND p.kind = 'employer')
      OR EXISTS (SELECT 1 FROM public.village_listings l WHERE l.claimed_by = _user)
$function$;

CREATE OR REPLACE FUNCTION public.voter_lifetime_active(_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.voter_lifetime_members v WHERE v.user_id = _user) AND NOT public.is_provider_or_vehicle_owner(_user)
$function$;

CREATE OR REPLACE FUNCTION public.grant_voter_lifetime()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF public.growth_offer_on('voterLifetime') AND NOT public.is_provider_or_vehicle_owner(NEW.voter_id) THEN
    INSERT INTO public.voter_lifetime_members(user_id, source) VALUES (NEW.voter_id, TG_TABLE_NAME) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $function$;

DROP TRIGGER IF EXISTS voter_lifetime_grant ON public.competition_votes;
CREATE TRIGGER voter_lifetime_grant AFTER INSERT ON public.competition_votes FOR EACH ROW EXECUTE FUNCTION public.grant_voter_lifetime();
DROP TRIGGER IF EXISTS voter_lifetime_grant ON public.award_votes;
CREATE TRIGGER voter_lifetime_grant AFTER INSERT ON public.award_votes FOR EACH ROW EXECUTE FUNCTION public.grant_voter_lifetime();

-- Votes cast before this offer count too.
INSERT INTO public.voter_lifetime_members(user_id, source)
SELECT DISTINCT v.voter_id, 'competition_votes' FROM public.competition_votes v WHERE NOT public.is_provider_or_vehicle_owner(v.voter_id)
UNION
SELECT DISTINCT v.voter_id, 'award_votes' FROM public.award_votes v WHERE NOT public.is_provider_or_vehicle_owner(v.voter_id)
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.plan_tier(_user uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN _user IS NULL OR NOT public.account_allowed(_user) THEN 'free'
    WHEN public.has_role(_user, 'admin')
      OR coalesce(public.free_offer_until(_user) > now(), false)
      OR public.voter_lifetime_active(_user)
      OR public.active_admin_plan(_user) = 749
      OR EXISTS (SELECT 1 FROM public.membership_access a JOIN public.membership_requests r ON r.id = a.request_id AND r.user_id = a.user_id
        WHERE a.user_id = _user AND a.revoked_at IS NULL AND a.starts_at <= now() AND a.ends_at > now() AND r.amount = 749 AND r.status = 'approved')
      THEN 'p749'
    WHEN public.has_paid_bell(_user) THEN 'p349'
    ELSE 'free' END
$function$;

CREATE OR REPLACE FUNCTION public.my_voter_lifetime()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE jsonb_build_object(
    'granted', EXISTS (SELECT 1 FROM public.voter_lifetime_members WHERE user_id = auth.uid()),
    'active', public.voter_lifetime_active(auth.uid()),
    'excluded', public.is_provider_or_vehicle_owner(auth.uid())) END
$function$;

-- ---------- 4. jobs ----------
CREATE TABLE IF NOT EXISTS public.job_seeker_billing (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  charge boolean NOT NULL,
  decided_at timestamptz NOT NULL DEFAULT now(),
  decided_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);
ALTER TABLE public.job_seeker_billing ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.job_seeker_billing FROM anon, authenticated;

-- Employers: 3 free job posts in the first 6 months; after that a paid job plan or bell plan.
-- Seekers: free for 365 days; afterwards free unless the admin chose to charge them (then a paid plan is needed).
CREATE OR REPLACE FUNCTION public.check_job_post_allowance(_user uuid, _kind text, _id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE joined timestamptz; used integer; paid boolean;
BEGIN
  IF public.has_role(_user, 'admin') THEN RETURN; END IF;
  SELECT created_at INTO joined FROM public.profiles WHERE id = _user;
  paid := public.has_paid_bell(_user)
       OR EXISTS (SELECT 1 FROM public.job_post_entitlements e WHERE e.user_id = _user AND e.starts_at <= now() AND e.ends_at > now());
  IF _kind = 'employer' THEN
    SELECT count(*) INTO used FROM public.posts p
     WHERE p.user_id = _user AND p.module = 'job' AND p.kind = 'employer' AND coalesce(p.service_type, '') <> 'service' AND p.id <> _id;
    IF joined > now() - interval '6 months' AND used < 3 THEN RETURN; END IF;
    IF paid THEN RETURN; END IF;
    RAISE EXCEPTION 'EMPLOYER_FREE_JOBS_USED';
  END IF;
  IF joined > now() - interval '365 days' THEN RETURN; END IF;
  IF coalesce((SELECT b.charge FROM public.job_seeker_billing b WHERE b.user_id = _user), false) AND NOT paid AND public.plan_tier(_user) = 'free' THEN
    RAISE EXCEPTION 'SEEKER_PLAN_REQUIRED';
  END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.guard_monthly_three_posts()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Service ads (module job, service_type service) keep their existing slot rules.
  IF NEW.module = 'job' AND coalesce(NEW.service_type, '') <> 'service' THEN
    PERFORM 1 FROM public.profiles WHERE id = NEW.user_id FOR UPDATE;
    PERFORM public.check_job_post_allowance(NEW.user_id, NEW.kind, NEW.id);
    RETURN NEW;
  END IF;
  PERFORM public.consume_post_slot(NEW.user_id, NEW.id);
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.my_job_allowance()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE jsonb_build_object(
    'employer_free_left', CASE WHEN p.created_at > now() - interval '6 months'
        THEN greatest(0, 3 - (SELECT count(*) FROM public.posts x WHERE x.user_id = p.id AND x.module = 'job' AND x.kind = 'employer'
                                AND coalesce(x.service_type, '') <> 'service')) ELSE 0 END,
    'employer_free_until', p.created_at + interval '6 months')
  END FROM public.profiles p WHERE p.id = auth.uid()
$function$;

-- Admin alert: job seekers whose first year is complete and who have no decision yet (plus decided ones for changes).
CREATE OR REPLACE FUNCTION public.admin_job_seeker_anniversaries()
 RETURNS TABLE(user_id uuid, full_name text, phone text, joined_at timestamptz, seeker_posts bigint, charge boolean, decided_at timestamptz)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  SELECT p.id, coalesce(nullif(trim(p.full_name), ''), 'పేరు ఇవ్వలేదు'), coalesce(public.mobile10(p.phone), ''), p.created_at,
         (SELECT count(*) FROM public.posts x WHERE x.user_id = p.id AND x.module = 'job' AND x.kind = 'seeker'), b.charge, b.decided_at
    FROM public.profiles p
    LEFT JOIN public.job_seeker_billing b ON b.user_id = p.id
   WHERE p.created_at <= now() - interval '365 days'
     AND EXISTS (SELECT 1 FROM public.posts x WHERE x.user_id = p.id AND x.module = 'job' AND x.kind = 'seeker')
   ORDER BY (b.user_id IS NULL) DESC, p.created_at
   LIMIT 500;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_set_job_seeker_billing(_user uuid, _charge boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.job_seeker_billing(user_id, charge, decided_by) VALUES (_user, coalesce(_charge, false), auth.uid())
  ON CONFLICT (user_id) DO UPDATE SET charge = excluded.charge, decided_at = now(), decided_by = excluded.decided_by;
END $function$;

-- ---------- grants ----------
REVOKE ALL ON FUNCTION public.growth_offer_on(text), public.referral_dhamaka_ranks(), public.referral_top3_text(), public.is_provider_or_vehicle_owner(uuid),
  public.voter_lifetime_active(uuid), public.grant_voter_lifetime(), public.check_job_post_allowance(uuid, text, uuid), public.dispatch_daily_referral_board()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_daily_referral_board(), public.referral_top3_text(), public.referral_dhamaka_ranks() TO service_role;
REVOKE ALL ON FUNCTION public.referral_dhamaka_board() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.referral_dhamaka_board() TO anon, authenticated;
REVOKE ALL ON FUNCTION public.set_my_public_place(text), public.claim_my_referral(text), public.my_referral_standing(), public.my_voter_lifetime(),
  public.my_job_allowance(), public.admin_job_seeker_anniversaries(), public.admin_set_job_seeker_billing(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_public_place(text), public.claim_my_referral(text), public.my_referral_standing(), public.my_voter_lifetime(),
  public.my_job_allowance(), public.admin_job_seeker_anniversaries(), public.admin_set_job_seeker_billing(uuid, boolean) TO authenticated;

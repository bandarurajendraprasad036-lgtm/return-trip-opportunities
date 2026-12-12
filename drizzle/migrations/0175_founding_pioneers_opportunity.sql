-- First 1,000 members get the ₹749 membership free for 3 months; the first 10 providers/vehicle owners of every
-- area get 3 months free and a Top 10 Pioneer badge; members who have not joined the awards contest are invited
-- when their category has fewer than 20 contestants.

-- 1. First 1,000 members.
CREATE TABLE IF NOT EXISTS public.founding_members (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  member_number integer NOT NULL UNIQUE CHECK (member_number BETWEEN 1 AND 1000),
  registered_at timestamptz NOT NULL,
  free_until timestamptz NOT NULL
);
ALTER TABLE public.founding_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS founding_members_own_read ON public.founding_members;
CREATE POLICY founding_members_own_read ON public.founding_members FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- Members who joined before this offer started get their 3 months from today, so nobody's free time is already over.
INSERT INTO public.founding_members (user_id, member_number, registered_at, free_until)
SELECT id, n, created_at, greatest(created_at, now()) + interval '90 days'
FROM (SELECT id, created_at, row_number() OVER (ORDER BY created_at, id)::int n FROM public.profiles) p
WHERE n <= 1000
ON CONFLICT (user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.assign_founding_member() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE next_number integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('founding_members'));
  SELECT coalesce(max(member_number), 0) + 1 INTO next_number FROM public.founding_members;
  IF next_number <= 1000 THEN
    INSERT INTO public.founding_members (user_id, member_number, registered_at, free_until)
    VALUES (NEW.id, next_number, NEW.created_at, NEW.created_at + interval '90 days') ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS profiles_assign_founding_member ON public.profiles;
CREATE TRIGGER profiles_assign_founding_member AFTER INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.assign_founding_member();

CREATE OR REPLACE FUNCTION public.founding_slots_left() RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT greatest(0, 1000 - (SELECT count(*) FROM public.founding_members))::int
$$;
GRANT EXECUTE ON FUNCTION public.founding_slots_left() TO anon, authenticated;

-- 2. First 10 service providers / vehicle owners per area (both kinds share the 10 places).
CREATE TABLE IF NOT EXISTS public.area_pioneers (
  area_key text NOT NULL,
  town text NOT NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('service', 'vehicle')),
  position integer NOT NULL CHECK (position BETWEEN 1 AND 10),
  joined_at timestamptz NOT NULL DEFAULT now(),
  free_until timestamptz NOT NULL DEFAULT now() + interval '90 days',
  PRIMARY KEY (area_key, user_id),
  UNIQUE (area_key, position)
);
ALTER TABLE public.area_pioneers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS area_pioneers_public_read ON public.area_pioneers;
CREATE POLICY area_pioneers_public_read ON public.area_pioneers FOR SELECT TO anon, authenticated USING (true);

CREATE OR REPLACE FUNCTION public.claim_area_pioneer(_user uuid, _town text, _kind text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k text := public.free_work_area_key(_town); next_position integer;
BEGIN
  IF _user IS NULL OR k IS NULL OR k = '' OR NOT public.account_allowed(_user) THEN RETURN; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('area_pioneers:' || k));
  IF EXISTS (SELECT 1 FROM public.area_pioneers WHERE area_key = k AND user_id = _user) THEN RETURN; END IF;
  SELECT coalesce(max(position), 0) + 1 INTO next_position FROM public.area_pioneers WHERE area_key = k;
  IF next_position > 10 THEN RETURN; END IF;
  INSERT INTO public.area_pioneers (area_key, town, user_id, kind, position) VALUES (k, trim(_town), _user, _kind, next_position)
  ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.claim_area_pioneer(uuid, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.service_profile_pioneer() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.published AND nullif(trim(coalesce(NEW.town, '')), '') IS NOT NULL THEN PERFORM public.claim_area_pioneer(NEW.user_id, NEW.town, 'service'); END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS service_profiles_pioneer ON public.service_profiles;
CREATE TRIGGER service_profiles_pioneer AFTER INSERT OR UPDATE OF published, town ON public.service_profiles FOR EACH ROW EXECUTE FUNCTION public.service_profile_pioneer();

CREATE OR REPLACE FUNCTION public.vehicle_post_pioneer() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.module = 'vehicle' AND nullif(trim(coalesce(NEW.from_place, NEW.location, '')), '') IS NOT NULL THEN
    PERFORM public.claim_area_pioneer(NEW.user_id, coalesce(nullif(trim(NEW.from_place), ''), NEW.location), 'vehicle');
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS posts_vehicle_pioneer ON public.posts;
CREATE TRIGGER posts_vehicle_pioneer AFTER INSERT ON public.posts FOR EACH ROW EXECUTE FUNCTION public.vehicle_post_pioneer();

-- Existing published providers and vehicle owners take the first places, oldest first.
DO $$ DECLARE r record; BEGIN
  FOR r IN
    SELECT user_id, town, kind FROM (
      SELECT user_id, town, 'service' kind, updated_at at FROM public.service_profiles WHERE published AND nullif(trim(coalesce(town, '')), '') IS NOT NULL
      UNION ALL
      SELECT user_id, coalesce(nullif(trim(from_place), ''), location), 'vehicle', min(created_at)
      FROM public.posts WHERE module = 'vehicle' AND nullif(trim(coalesce(from_place, location, '')), '') IS NOT NULL
      GROUP BY 1, 2
    ) x ORDER BY at
  LOOP PERFORM public.claim_area_pioneer(r.user_id, r.town, r.kind); END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.area_pioneer_slots(_town text) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN coalesce(public.free_work_area_key(_town), '') = '' THEN NULL
    ELSE greatest(0, 10 - (SELECT count(*) FROM public.area_pioneers WHERE area_key = public.free_work_area_key(_town)))::int END
$$;
GRANT EXECUTE ON FUNCTION public.area_pioneer_slots(text) TO anon, authenticated;

-- 3. Both offers give full paid membership while they last, then the normal paid rule applies automatically.
CREATE OR REPLACE FUNCTION public.free_offer_until(_user uuid) RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT greatest(
    (SELECT free_until FROM public.founding_members WHERE user_id = _user),
    (SELECT max(free_until) FROM public.area_pioneers WHERE user_id = _user))
$$;

CREATE OR REPLACE FUNCTION public.has_paid_bell(_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT _user IS NOT NULL AND public.account_allowed(_user) AND (
    public.has_role(_user, 'admin')
    OR coalesce(public.free_offer_until(_user) > now(), false)
    OR EXISTS (SELECT 1 FROM public.membership_access a JOIN public.membership_requests r ON r.id = a.request_id AND r.user_id = a.user_id
      WHERE a.user_id = _user AND a.revoked_at IS NULL AND a.starts_at <= now() AND a.ends_at > now() AND r.amount = 349 AND r.vehicle_plan_months = 3 AND r.status = 'approved')
    OR EXISTS (SELECT 1 FROM public.prime99_payments WHERE user_id = _user AND payment_purpose = 'membership' AND payable_amount = 349 AND plan_months = 3
      AND status = 'approved' AND received_at <= now() AND ends_at > now()))
$function$;

CREATE OR REPLACE FUNCTION public.my_free_offers() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'founding', (SELECT jsonb_build_object('member_number', member_number, 'registered_at', registered_at, 'free_until', free_until) FROM public.founding_members WHERE user_id = auth.uid()),
    'pioneer', (SELECT jsonb_build_object('town', town, 'position', position, 'kind', kind, 'free_until', free_until) FROM public.area_pioneers WHERE user_id = auth.uid() ORDER BY joined_at LIMIT 1))
$$;
GRANT EXECUTE ON FUNCTION public.my_free_offers() TO authenticated;

-- Village list: Top 10 Pioneers first, then admin-onboarded people, then other members.
CREATE OR REPLACE FUNCTION public.village_top(_town text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH t AS (SELECT public.free_work_area_key(_town) k),
  pioneer AS (SELECT a.user_id FROM public.area_pioneers a, t WHERE a.area_key = t.k)
  SELECT jsonb_build_object(
    'slots_left', public.area_pioneer_slots(_town),
    'vehicles', coalesce((SELECT jsonb_agg(x ORDER BY o, at) FROM (
      SELECT jsonb_build_object('id', v.id::text, 'source', 'listing', 'name', v.name, 'category', v.category, 'vehicle_type', v.vehicle_type, 'phone', v.phone, 'pioneer', false) x, 1 o, v.created_at at
      FROM public.village_listings v, t WHERE v.active AND v.kind = 'vehicle' AND public.free_work_area_key(v.town) = t.k
      UNION ALL
      SELECT jsonb_build_object('id', ap.user_id::text, 'source', 'member', 'name', coalesce(nullif(trim(pr.full_name), ''), 'వాహన యజమాని'), 'category', coalesce(nullif(po.vehicle_type, ''), 'వాహనం'), 'pioneer', true), 0, ap.joined_at
      FROM public.area_pioneers ap JOIN public.profiles pr ON pr.id = ap.user_id CROSS JOIN t
        LEFT JOIN LATERAL (SELECT vehicle_type FROM public.posts WHERE user_id = ap.user_id AND module = 'vehicle' ORDER BY created_at DESC LIMIT 1) po ON true
      WHERE ap.area_key = t.k AND ap.kind = 'vehicle' AND public.account_allowed(ap.user_id)
      ORDER BY 2, 3
      LIMIT 15) a), '[]'::jsonb),
    'services', coalesce((SELECT jsonb_agg(x ORDER BY o, at) FROM (
      SELECT jsonb_build_object('id', s.user_id::text, 'source', 'member', 'name', coalesce(nullif(trim(s.display_name), ''), 'సర్వీస్ ప్రొవైడర్'), 'category', coalesce(nullif(s.category, ''), s.service),
        'pioneer', EXISTS (SELECT 1 FROM pioneer WHERE pioneer.user_id = s.user_id)) x,
        CASE WHEN EXISTS (SELECT 1 FROM pioneer WHERE pioneer.user_id = s.user_id) THEN 0 ELSE 2 END o, s.updated_at at
      FROM public.service_profiles s, t WHERE s.published AND public.account_allowed(s.user_id) AND public.free_work_area_key(s.town) = t.k
      UNION ALL
      SELECT jsonb_build_object('id', v.id::text, 'source', 'listing', 'name', v.name, 'category', v.category, 'phone', v.phone, 'pioneer', false), 1, v.created_at
      FROM public.village_listings v, t WHERE v.active AND v.kind = 'service' AND public.free_work_area_key(v.town) = t.k
      ORDER BY 2, 3
      LIMIT 15) b), '[]'::jsonb)
  )
$$;

-- 4. "Low competition" invitation for members who have not joined the awards contest.
CREATE OR REPLACE FUNCTION public.award_guess_category(_user uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH t AS (SELECT lower(coalesce((SELECT occupation || ' ' || coalesce(category, '') FROM public.account_programs WHERE user_id = _user), '')
    || ' ' || coalesce((SELECT coalesce(category, '') || ' ' || coalesce(service, '') FROM public.service_profiles WHERE user_id = _user), '')) s)
  SELECT CASE
    WHEN s ~ '(teach|టీచర్|ఉపాధ్యాయ)' THEN 'teacher'
    WHEN s ~ '(lectur|లెక్చరర్|అధ్యాపక)' THEN 'lecturer'
    WHEN s ~ '(farm|రైతు|వ్యవసాయ)' THEN 'farmer'
    WHEN s ~ '(student|విద్యార్థి)' THEN 'student'
    WHEN s ~ '(politic|రాజకీయ|నాయకుడు)' THEN 'politician'
    WHEN s ~ '(influenc|youtube|instagram|యూట్యూబ్)' THEN 'influencer'
    WHEN s ~ '(plumb|electric|mechanic|carpent|ప్లంబ|ఎలక్ట్రి|మెకాని|కార్పెం|వడ్రంగి)' OR EXISTS (SELECT 1 FROM public.service_profiles WHERE user_id = _user AND published) THEN 'service_provider'
    WHEN s ~ '(driver|auto|vehicle|goods|డ్రైవర్|ఆటో|వాహన)' OR EXISTS (SELECT 1 FROM public.posts WHERE user_id = _user AND module = 'vehicle') THEN 'driver_owner'
    WHEN s ~ '(business|shop|వ్యాపార|షాప్)' THEN 'businessman'
    ELSE NULL END
  FROM t
$$;

CREATE OR REPLACE FUNCTION public.award_my_opportunity() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH g AS (SELECT public.award_guess_category(auth.uid()) k)
  SELECT jsonb_build_object('category', c.key, 'label', c.label, 'contestants', (SELECT count(*) FROM public.award_entries e WHERE e.category = c.key))
  FROM g JOIN public.award_categories c ON c.key = g.k AND c.active
  WHERE auth.uid() IS NOT NULL AND now() <= public.award_deadline()
    AND NOT EXISTS (SELECT 1 FROM public.award_entries WHERE user_id = auth.uid())
    AND (SELECT count(*) FROM public.award_entries e WHERE e.category = c.key) < 20
$$;
GRANT EXECUTE ON FUNCTION public.award_my_opportunity() TO authenticated;

-- At most once a week per member, after 10 AM India time.
CREATE OR REPLACE FUNCTION public.dispatch_award_opportunity_notices() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u record; today date := (now() AT TIME ZONE 'Asia/Kolkata')::date; sent integer := 0;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'SERVICE_ONLY'; END IF;
  IF extract(hour FROM now() AT TIME ZONE 'Asia/Kolkata') < 10 OR now() > public.award_deadline() THEN RETURN 0; END IF;
  FOR u IN
    SELECT p.id, c.label FROM public.profiles p
    JOIN LATERAL (SELECT public.award_guess_category(p.id) k) g ON g.k IS NOT NULL
    JOIN public.award_categories c ON c.key = g.k AND c.active
    WHERE (p.bell_activated_at IS NOT NULL OR length(public.mobile10(p.phone)) = 10) AND public.account_allowed(p.id)
      AND NOT EXISTS (SELECT 1 FROM public.award_entries e WHERE e.user_id = p.id)
      AND (SELECT count(*) FROM public.award_entries e WHERE e.category = c.key) < 20
      AND NOT EXISTS (SELECT 1 FROM public.award_notice_log l WHERE l.user_id = p.id AND l.kind = 'opportunity' AND l.day > today - 7)
    LIMIT 300
  LOOP
    IF NOT public.can_notify(u.id) THEN CONTINUE; END IF;
    INSERT INTO public.award_notice_log (user_id, kind, day, detail) VALUES (u.id, 'opportunity', today, u.label) ON CONFLICT DO NOTHING;
    INSERT INTO public.notifications (user_id, message) VALUES (u.id,
      '🏆 సువర్ణావకాశం! ప్రస్తుతం మీ ' || u.label || ' విభాగంలో పోటీదారులు చాలా తక్కువగా ఉన్నారు. మీరు ఇప్పుడే పోటీలో పాల్గొంటే సులభంగా విజేతగా లేదా రన్నర్-అప్ (Runner-up) అవార్డు గెలుచుకునే గొప్ప అవకాశం ఉంది! ఇప్పుడే జాయిన్ అవ్వండి.');
    sent := sent + 1;
  END LOOP;
  RETURN sent;
END $$;
REVOKE ALL ON FUNCTION public.dispatch_award_opportunity_notices() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_award_opportunity_notices() TO service_role;

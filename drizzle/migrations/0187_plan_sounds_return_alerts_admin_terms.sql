-- Part 2: plan sounds, ₹749 overrides, all-India return-route alerts, admin plan lengths.

-- 1. Vehicle bell sound. ₹749 owners always hear the Swiggy bell; everyone else (₹349 included)
--    gets a silent screen notice unless they turn "vehicle bell sound" on themselves.
ALTER TABLE public.notification_preferences ADD COLUMN IF NOT EXISTS vehicle_bell_sound boolean NOT NULL DEFAULT false;

-- Owner notices for a bell rung on the owner's route (outbound or return). Kept off post_id so the
-- post-bell guards (built for bells rung on the post itself) don't apply.
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS return_route_post uuid REFERENCES public.posts(id) ON DELETE CASCADE;

-- 'force' = ring, 'silent' = screen only, 'choice' = follow the person's own sound settings.
-- A ₹749 ringer's bell also rings when the other person turned the bell off.
CREATE OR REPLACE FUNCTION public.notice_sound(_notice uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT CASE
    WHEN n.id IS NULL THEN 'silent'
    WHEN NOT (n.vehicle_bell OR n.return_route_post IS NOT NULL) THEN 'choice'
    WHEN public.plan_tier(n.user_id) = 'p749' THEN 'force'
    WHEN n.bell_actor IS NOT NULL AND public.plan_tier(n.bell_actor) = 'p749' THEN 'force'
    WHEN coalesce((SELECT vehicle_bell_sound FROM public.notification_preferences WHERE user_id = n.user_id), false) THEN 'choice'
    ELSE 'silent'
  END
  FROM (SELECT 1) one
  LEFT JOIN public.notifications n ON n.id = _notice AND (n.user_id = auth.uid() OR auth.role() = 'service_role')
$function$;
REVOKE ALL ON FUNCTION public.notice_sound(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.notice_sound(uuid) TO authenticated, service_role;

-- 2. ₹749 caller: the call rings even when the other person turned voice/video calls off
--    (only no internet stops it). Only the callee can ask, only for a live call.
CREATE OR REPLACE FUNCTION public.call_overrides_choices(_call uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.app_calls c
    WHERE c.id = _call AND c.callee_id = auth.uid() AND c.ended_at IS NULL
      AND c.created_at > now() - interval '2 hours' AND public.plan_tier(c.caller_id) = 'p749')
$function$;
REVOKE ALL ON FUNCTION public.call_overrides_choices(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.call_overrides_choices(uuid) TO authenticated;

-- 3. All-India route alerts for ₹749 owners. A vehicle Mancherial → Vizag covers bells rung from any
--    town on that road in either direction (Anakapalli, Rajahmundry, Khammam, Warangal, Karimnagar…),
--    within 30 km of the road. Coordinates come from the ringer's app, once per bell.
CREATE OR REPLACE FUNCTION public.vehicle_covers_either_way(_post uuid, slat double precision, slng double precision, tlat double precision, tlng double precision)
RETURNS boolean LANGUAGE plpgsql STABLE SET search_path TO 'public' AS $function$
DECLARE g public.vehicle_post_points; path double precision[]; s record; e record;
BEGIN
  IF public.vehicle_covers_segment(_post, slat, slng, tlat, tlng) THEN RETURN true; END IF;
  SELECT * INTO g FROM public.vehicle_post_points WHERE post_id = _post;
  IF g.post_id IS NULL THEN RETURN false; END IF;
  SELECT p.path INTO path FROM public.vehicle_post_paths p WHERE p.post_id = _post;
  IF path IS NOT NULL THEN
    s := public.path_position(path, slat, slng);
    e := public.path_position(path, tlat, tlng);
    RETURN s.off_km <= 30 AND e.off_km <= 30 AND s.along_km > e.along_km + 2;
  END IF;
  RETURN public.route_covers_segment(g.to_lat, g.to_lng, g.from_lat, g.from_lng, slat, slng, tlat, tlng);
END $function$;

CREATE TABLE IF NOT EXISTS public.bell_demand_points (
  demand_id uuid PRIMARY KEY REFERENCES public.vehicle_bell_demands(id) ON DELETE CASCADE,
  from_lat double precision NOT NULL, from_lng double precision NOT NULL,
  to_lat double precision NOT NULL, to_lng double precision NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.bell_demand_points ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.notify_route_owners(_demand uuid, _from_lat double precision, _from_lng double precision, _to_lat double precision, _to_lng double precision)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE d public.vehicle_bell_demands; p record; sent integer := 0; today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
  SELECT * INTO d FROM public.vehicle_bell_demands
  WHERE id = _demand AND user_id = auth.uid() AND post_id IS NULL AND category IN ('returns', 'cars') AND rang_at > now() - interval '15 minutes';
  IF d.id IS NULL THEN RETURN 0; END IF;
  IF _from_lat IS NULL OR _to_lat IS NULL OR _from_lat NOT BETWEEN 6 AND 37 OR _to_lat NOT BETWEEN 6 AND 37
     OR _from_lng NOT BETWEEN 68 AND 98 OR _to_lng NOT BETWEEN 68 AND 98 THEN RETURN 0; END IF;
  INSERT INTO public.bell_demand_points (demand_id, from_lat, from_lng, to_lat, to_lng)
  VALUES (d.id, _from_lat, _from_lng, _to_lat, _to_lng) ON CONFLICT (demand_id) DO NOTHING;
  IF NOT FOUND THEN RETURN 0; END IF;
  FOR p IN
    SELECT po.id, po.user_id, po.from_place, po.to_place
    FROM public.posts po JOIN public.vehicle_post_points g ON g.post_id = po.id
    WHERE po.module = 'vehicle' AND public.post_listing_visible(po) AND po.user_id <> d.user_id
      AND public.account_allowed(po.user_id) AND public.plan_tier(po.user_id) = 'p749'
      AND lower(trim(coalesce(po.from_place, ''))) <> lower(trim(coalesce(po.to_place, '')))
      AND (po.trip_date IS NULL OR po.trip_date >= today)
      AND (d.trip_date IS NULL OR po.trip_date IS NULL OR abs(po.trip_date - d.trip_date) <= 3)
      AND public.vehicle_covers_either_way(po.id, _from_lat, _from_lng, _to_lat, _to_lng)
    LIMIT 50
  LOOP
    INSERT INTO public.notifications (user_id, message, return_route_post, bell_actor)
    VALUES (p.user_id,
      'మీ రూట్‌లో గంట: ' || d.from_place || ' → ' || d.to_place || ' (మీ బండి ' || coalesce(p.from_place, '') || ' → ' || coalesce(p.to_place, '') || ')',
      p.id, d.user_id);
    sent := sent + 1;
  END LOOP;
  RETURN sent;
END $function$;
REVOKE ALL ON FUNCTION public.notify_route_owners(uuid, double precision, double precision, double precision, double precision) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.notify_route_owners(uuid, double precision, double precision, double precision, double precision) TO authenticated;

-- The ringer's app needs the new bell's id to send its coordinates.
CREATE OR REPLACE FUNCTION public.my_latest_vehicle_demand()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT id FROM public.vehicle_bell_demands
  WHERE user_id = auth.uid() AND post_id IS NULL AND rang_at > now() - interval '15 minutes'
  ORDER BY rang_at DESC LIMIT 1
$function$;
REVOKE ALL ON FUNCTION public.my_latest_vehicle_demand() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_latest_vehicle_demand() TO authenticated;

-- 4. Admin free plans: 1, 2 or 3 months, or permanent prime (0 months).
CREATE OR REPLACE FUNCTION public.admin_grant_plan(_user uuid, _amount integer, _enable boolean, _months integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  IF _amount NOT IN (349, 749) THEN RAISE EXCEPTION 'INVALID_PLAN'; END IF;
  IF _months IS NULL OR _months NOT IN (0, 1, 2, 3) THEN RAISE EXCEPTION 'INVALID_TERM'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user) THEN RAISE EXCEPTION 'PROFILE_REQUIRED'; END IF;
  UPDATE public.admin_plan_grants SET revoked_at = now() WHERE user_id = _user AND revoked_at IS NULL;
  IF _enable THEN
    INSERT INTO public.admin_plan_grants (user_id, amount, granted_by, ends_at)
    VALUES (_user, _amount, auth.uid(), CASE WHEN _months = 0 THEN 'infinity'::timestamptz ELSE now() + make_interval(months => _months) END);
  END IF;
END $function$;
REVOKE ALL ON FUNCTION public.admin_grant_plan(uuid, integer, boolean, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_grant_plan(uuid, integer, boolean, integer) TO authenticated;

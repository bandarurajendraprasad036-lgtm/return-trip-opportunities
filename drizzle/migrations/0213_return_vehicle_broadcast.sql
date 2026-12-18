-- Special rule until 2 January 2027 (IST): a "return vehicle wanted" (or car) bell rings every registered vehicle
-- owner whose vehicle fits that load, whatever their plan, with push + in-app bell sound.
-- The notice shows only the route, the load and the asker's name (never a phone number, never the admin's name).
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS return_broadcast uuid;

CREATE OR REPLACE FUNCTION public.return_broadcast_open(_at timestamptz DEFAULT now())
 RETURNS boolean LANGUAGE sql IMMUTABLE AS $function$
  SELECT (_at AT TIME ZONE 'Asia/Kolkata') < timestamp '2027-01-03 00:00'
$function$;

CREATE OR REPLACE FUNCTION public.vehicle_load_kind(_vehicle text)
 RETURNS text LANGUAGE sql IMMUTABLE AS $function$
  SELECT CASE WHEN lower(coalesce(_vehicle, '')) ~ '(car|innova|dzire|ertiga|suv|sedan|hatchback|taxi|కార్|కారు)' THEN 'cars' ELSE 'goods' END
$function$;

-- Registered vehicle owners: anyone with a vehicle post, saved vehicle routes, or a claimed vehicle directory listing.
CREATE OR REPLACE FUNCTION public.registered_vehicle_owners()
 RETURNS TABLE (user_id uuid, vehicle text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT p.user_id, coalesce(nullif(p.vehicle_type, ''), p.vehicle_name) FROM public.posts p WHERE p.module = 'vehicle' AND p.status = 'active'
  UNION SELECT r.user_id, r.vehicle_type FROM public.vehicle_route_preferences r WHERE r.enabled
  UNION SELECT l.claimed_by, coalesce(nullif(l.vehicle_type, ''), l.category) FROM public.village_listings l WHERE l.kind = 'vehicle' AND l.active AND l.claimed_by IS NOT NULL
$function$;
REVOKE EXECUTE ON FUNCTION public.registered_vehicle_owners() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.broadcast_return_demand()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE kind_ text; msg text;
BEGIN
  IF NEW.post_id IS NOT NULL OR NEW.category NOT IN ('returns', 'cars') OR NOT public.return_broadcast_open(NEW.rang_at) THEN RETURN NEW; END IF;
  kind_ := CASE WHEN NEW.category = 'cars' THEN 'cars' ELSE public.vehicle_load_kind(NEW.vehicle_type) END;
  msg := format('రిటర్న్ వెహికల్ కావాలి: %s → %s · లోడు: %s%s · అడిగినవారు: %s గారు',
    left(NEW.from_place, 80), left(NEW.to_place, 80), left(coalesce(nullif(NEW.vehicle_type, ''), 'వాహనం'), 60),
    CASE WHEN NEW.trip_date IS NOT NULL THEN ' · తేదీ: ' || to_char(NEW.trip_date, 'DD-MM-YYYY') ELSE '' END,
    public.community_display_name(NEW.user_id));
  INSERT INTO public.notifications (user_id, message, return_broadcast)
  SELECT DISTINCT o.user_id, msg, NEW.id
  FROM public.registered_vehicle_owners() o
  WHERE o.user_id IS NOT NULL AND o.user_id <> NEW.user_id AND public.account_allowed(o.user_id)
    AND public.vehicle_load_kind(o.vehicle) = kind_
  LIMIT 500;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS broadcast_return_demand ON public.vehicle_bell_demands;
CREATE TRIGGER broadcast_return_demand AFTER INSERT ON public.vehicle_bell_demands FOR EACH ROW EXECUTE FUNCTION public.broadcast_return_demand();

-- Owners already rung by the broadcast are not rung a second time by the route match.
CREATE OR REPLACE FUNCTION public.notify_route_owners(_demand uuid, _from_lat double precision, _from_lng double precision, _to_lat double precision, _to_lng double precision)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      AND NOT EXISTS (SELECT 1 FROM public.notifications b WHERE b.return_broadcast = d.id AND b.user_id = po.user_id)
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

-- Delivery rules: the broadcast passes the plan gates (like community notices) but still respects "notifications off".
CREATE OR REPLACE FUNCTION public.guard_prime99_notice()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE zone text; mode text:=coalesce(current_setting('app.bell_notice',true),''); BEGIN IF NEW.return_broadcast IS NOT NULL THEN IF EXISTS(SELECT 1 FROM public.notification_preferences WHERE user_id=NEW.user_id AND NOT enabled) THEN RETURN NULL; END IF; RETURN NEW; END IF; IF NEW.community_ready IS NOT NULL THEN RETURN NEW; END IF; IF NEW.community_ask IS NOT NULL THEN IF EXISTS(SELECT 1 FROM public.notification_preferences WHERE user_id=NEW.user_id AND NOT enabled) OR EXISTS(SELECT 1 FROM public.community_notice_mutes WHERE user_id=NEW.user_id) THEN RETURN NULL; END IF; RETURN NEW; END IF; IF EXISTS(SELECT 1 FROM public.free_work_notice_queue WHERE notification_id=NEW.id AND user_id=NEW.user_id) THEN IF public.free_work_notice_allowed(NEW.user_id) THEN RETURN NEW;ELSE RETURN NULL;END IF;END IF; IF NOT public.work_access_internal(NEW.user_id) OR EXISTS(SELECT 1 FROM public.notification_preferences WHERE user_id=NEW.user_id AND NOT enabled) THEN RETURN NULL; END IF; SELECT timezone INTO zone FROM public.notification_preferences WHERE user_id=NEW.user_id; zone:=coalesce(zone,'Asia/Kolkata'); IF NOT public.notice_window_open(now(),zone) THEN IF NOT EXISTS(SELECT 1 FROM public.deferred_listing_notices WHERE user_id=NEW.user_id AND post_id IS NOT DISTINCT FROM NEW.post_id AND matched_post_id IS NOT DISTINCT FROM NEW.matched_post_id AND message=NEW.message AND processed_at IS NULL) THEN INSERT INTO public.deferred_listing_notices(user_id,post_id,matched_post_id,message,notice_mode,available_at) VALUES(NEW.user_id,NEW.post_id,NEW.matched_post_id,NEW.message,mode,public.next_notice_open(now(),zone)); END IF; RETURN NULL; END IF; IF NOT public.can_notify(NEW.user_id) THEN RETURN NULL; END IF; RETURN NEW; END $function$;

CREATE OR REPLACE FUNCTION public.guard_community_notice()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.community_ask IS DISTINCT FROM OLD.community_ask OR NEW.community_ready IS DISTINCT FROM OLD.community_ready
     OR NEW.return_broadcast IS DISTINCT FROM OLD.return_broadcast THEN
    RAISE EXCEPTION 'COMMUNITY_NOTICE_PROTECTED' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;

DROP POLICY IF EXISTS prime99_notifications_read ON public.notifications;
CREATE POLICY prime99_notifications_read ON public.notifications AS RESTRICTIVE FOR SELECT USING (
  paid_alert_ready(auth.uid())
  OR ((auth.uid() = user_id) AND EXISTS (SELECT 1 FROM public.free_work_notice_queue q WHERE q.notification_id = notifications.id AND q.user_id = auth.uid()))
  OR ((auth.uid() = user_id) AND (community_ask IS NOT NULL OR community_ready IS NOT NULL OR return_broadcast IS NOT NULL))
);

CREATE OR REPLACE FUNCTION public.notification_delivery_allowed(_user uuid, _notice uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT (auth.uid() = _user OR auth.role() = 'service_role')
    AND (public.paid_alert_ready(_user) OR EXISTS (SELECT 1 FROM public.notifications c WHERE c.id = _notice AND c.user_id = _user AND (c.community_ask IS NOT NULL OR c.community_ready IS NOT NULL OR c.return_broadcast IS NOT NULL)) OR public.route_alert_access(_user) OR EXISTS (SELECT 1 FROM public.free_work_notice_queue WHERE user_id = _user AND notification_id = _notice))
    AND EXISTS (SELECT 1 FROM public.notifications n WHERE n.id = _notice AND n.user_id = _user
      AND (n.chat_message_id IS NULL OR EXISTS (SELECT 1 FROM public.messages m WHERE m.id = n.chat_message_id AND m.receiver_id = _user AND public.account_allowed(m.sender_id) AND public.account_allowed(m.receiver_id)))
      AND (NOT n.vehicle_bell OR (public.route_alert_access(_user) AND public.bell_route_within_radius(n.post_id, n.bell_demand, n.bell_actor)))
      AND (NOT EXISTS (SELECT 1 FROM public.posts p WHERE p.id IN (n.post_id, n.matched_post_id) AND p.module = 'vehicle')
        OR (public.route_alert_access(_user) AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id IN (n.post_id, n.matched_post_id) AND p.module = 'vehicle' AND public.bell_route_within_radius(p.id, NULL, _user)))));
$function$;

CREATE OR REPLACE FUNCTION public.notice_sound(_notice uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN n.id IS NULL THEN 'silent'
    WHEN n.admin_bell THEN 'force'
    WHEN n.community_ready IS NOT NULL THEN 'force'
    WHEN n.return_broadcast IS NOT NULL THEN 'force'
    WHEN NOT (n.vehicle_bell OR n.return_route_post IS NOT NULL OR n.matched_post_id IS NOT NULL OR n.post_id IS NOT NULL) THEN 'silent'
    WHEN NOT (n.vehicle_bell OR n.return_route_post IS NOT NULL) THEN 'choice'
    WHEN public.plan_tier(n.user_id) = 'p749' THEN 'force'
    WHEN n.bell_actor IS NOT NULL AND public.plan_tier(n.bell_actor) = 'p749' THEN 'force'
    WHEN coalesce((SELECT vehicle_bell_sound FROM public.notification_preferences WHERE user_id = n.user_id), false) THEN 'choice'
    ELSE 'silent'
  END
  FROM (SELECT 1) one
  LEFT JOIN public.notifications n ON n.id = _notice AND (n.user_id = auth.uid() OR auth.role() = 'service_role')
$function$;

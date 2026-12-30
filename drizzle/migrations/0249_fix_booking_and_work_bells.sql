-- Applied to Supabase on 2026-12-30.
-- Vehicle booking and "పని ఇస్తాను / పని కావాలి" bells: fixes found by tracing real rings in the live database.

-- A notice to the member who booked ("your request reached N owners"); always pushed, at any hour.
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS booking_notice boolean NOT NULL DEFAULT false;

-- 1. A booking on an owner's own vehicle post always reaches that owner. The old guard demanded that the
--    *customer* be a vehicle owner with a matching route, so every booking notice to an owner was dropped.
CREATE OR REPLACE FUNCTION public.strict_vehicle_notice_guard()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE pid uuid; BEGIN
  IF NEW.post_id IS NOT NULL AND coalesce(current_setting('app.bell_notice', true), '') = 'interest'
     AND EXISTS (SELECT 1 FROM public.posts WHERE id = NEW.post_id AND module = 'vehicle' AND user_id = NEW.user_id) THEN
    RETURN NEW;
  END IF;
  SELECT id INTO pid FROM public.posts WHERE id IN (NEW.post_id, NEW.matched_post_id) AND module = 'vehicle' LIMIT 1;
  IF NEW.vehicle_bell OR pid IS NOT NULL THEN
    IF NOT public.has_paid_bell(NEW.user_id) OR NOT public.profile_ready_for_actions(NEW.user_id) THEN RETURN NULL; END IF;
    IF NEW.vehicle_bell THEN
      IF NOT public.bell_route_within_radius(NEW.post_id, NEW.bell_demand, NEW.bell_actor) THEN RETURN NULL; END IF;
    ELSE
      IF NOT public.bell_route_within_radius(pid, NULL, NEW.user_id) THEN RETURN NULL; END IF;
    END IF;
  END IF;
  RETURN NEW;
END $function$;

-- 2. Phone push is allowed for a booking on the member's own post, a booking confirmation, and admin / org-chat bells.
CREATE OR REPLACE FUNCTION public.notification_delivery_allowed(_user uuid, _notice uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
SELECT (auth.uid() = _user OR auth.role() = 'service_role')
  AND (public.paid_alert_ready(_user)
    OR EXISTS (SELECT 1 FROM public.notifications c WHERE c.id = _notice AND c.user_id = _user AND (c.community_ask IS NOT NULL OR c.community_ready IS NOT NULL OR c.return_broadcast IS NOT NULL OR c.number_request IS NOT NULL OR c.daily_panchang OR c.live_trip IS NOT NULL OR c.booking_notice OR c.admin_bell OR c.org_chat_member IS NOT NULL))
    OR EXISTS (SELECT 1 FROM public.notifications c JOIN public.posts op ON op.id = c.post_id WHERE c.id = _notice AND c.user_id = _user AND op.user_id = _user)
    OR public.route_alert_access(_user)
    OR EXISTS (SELECT 1 FROM public.free_work_notice_queue WHERE user_id = _user AND notification_id = _notice))
  AND EXISTS (SELECT 1 FROM public.notifications n WHERE n.id = _notice AND n.user_id = _user
    AND (n.chat_message_id IS NULL OR EXISTS (SELECT 1 FROM public.messages m WHERE m.id = n.chat_message_id AND m.receiver_id = _user AND public.account_allowed(m.sender_id) AND public.account_allowed(m.receiver_id)))
    AND (NOT n.vehicle_bell
      OR EXISTS (SELECT 1 FROM public.posts op WHERE op.id = n.post_id AND op.user_id = _user)
      OR (public.route_alert_access(_user) AND public.bell_route_within_radius(n.post_id, n.bell_demand, n.bell_actor)))
    AND (NOT EXISTS (SELECT 1 FROM public.posts p WHERE p.id IN (n.post_id, n.matched_post_id) AND p.module = 'vehicle')
      OR EXISTS (SELECT 1 FROM public.posts op WHERE op.id = n.post_id AND op.user_id = _user)
      OR (public.route_alert_access(_user) AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id IN (n.post_id, n.matched_post_id) AND p.module = 'vehicle' AND public.bell_route_within_radius(p.id, NULL, _user)))));
$function$;

-- 3. Bookings, bells, replies and chats are pushed at any hour; promotions and reminders keep the 9 AM - 8 PM window.
CREATE OR REPLACE FUNCTION public.notice_urgent(_notice uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
SELECT EXISTS (SELECT 1 FROM public.notifications n WHERE n.id = _notice AND (
    n.booking_notice OR n.vehicle_bell OR n.return_broadcast IS NOT NULL OR n.admin_bell OR n.org_chat_member IS NOT NULL
    OR n.chat_message_id IS NOT NULL OR n.community_ready IS NOT NULL OR n.live_trip IS NOT NULL
    OR (n.post_id IS NOT NULL AND n.matched_post_id IS NULL)))
  OR EXISTS (SELECT 1 FROM public.free_work_notice_queue q WHERE q.notification_id = _notice AND q.source = 'bell');
$function$;
REVOKE ALL ON FUNCTION public.notice_urgent(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notice_urgent(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.claim_push_deliveries()
 RETURNS SETOF push_deliveries LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $function$ UPDATE public.push_deliveries SET status='processing',attempts=attempts+1,updated_at=now(),available_at=now()+interval '5 minutes'
WHERE id IN (SELECT d.id FROM public.push_deliveries d LEFT JOIN public.notification_preferences p ON p.user_id=d.user_id
  WHERE d.status IN ('pending','processing') AND d.available_at<=now() AND d.attempts<5
    AND (public.notice_window_open(now(),coalesce(p.timezone,'Asia/Kolkata')) OR public.notice_urgent(d.notification_id))
  ORDER BY d.available_at FOR UPDATE OF d SKIP LOCKED LIMIT 20) RETURNING * $function$;

-- 4. Owner broadcast for a vehicle request. Returns and cars go to owners of that load kind (as before);
--    local goods requests now go to goods-vehicle owners in the same town (they used to reach nobody).
CREATE OR REPLACE FUNCTION public.broadcast_vehicle_demand(_demand uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE d public.vehicle_bell_demands; kind_ text; msg text; n integer := 0;
BEGIN
  SELECT * INTO d FROM public.vehicle_bell_demands WHERE id = _demand;
  IF d.id IS NULL OR d.post_id IS NOT NULL OR d.category NOT IN ('returns', 'cars', 'goods') OR NOT public.return_broadcast_open(d.rang_at) THEN RETURN 0; END IF;
  IF d.category = 'goods' THEN
    msg := format('లోకల్ గూడ్స్ వాహనం కావాలి: %s ప్రాంతంలో · లోడు: %s%s · అడిగినవారు: %s గారు',
      left(d.from_place, 80), left(coalesce(nullif(d.vehicle_type, ''), 'వాహనం'), 60),
      CASE WHEN d.trip_date IS NOT NULL THEN ' · తేదీ: ' || to_char(d.trip_date, 'DD-MM-YYYY') ELSE '' END,
      public.community_display_name(d.user_id));
    INSERT INTO public.notifications (user_id, message, return_broadcast)
    SELECT DISTINCT o.user_id, msg, d.id
    FROM public.registered_vehicle_owners() o JOIN public.profiles pr ON pr.id = o.user_id
    WHERE o.user_id IS NOT NULL AND o.user_id <> d.user_id AND public.account_allowed(o.user_id)
      AND public.vehicle_load_kind(o.vehicle) = 'goods' AND public.free_work_area_matches(pr.location, d.from_place)
    LIMIT 500;
  ELSE
    kind_ := CASE WHEN d.category = 'cars' THEN 'cars' ELSE public.vehicle_load_kind(d.vehicle_type) END;
    msg := format('రిటర్న్ వెహికల్ కావాలి: %s → %s · లోడు: %s%s · అడిగినవారు: %s గారు',
      left(d.from_place, 80), left(d.to_place, 80), left(coalesce(nullif(d.vehicle_type, ''), 'వాహనం'), 60),
      CASE WHEN d.trip_date IS NOT NULL THEN ' · తేదీ: ' || to_char(d.trip_date, 'DD-MM-YYYY') ELSE '' END,
      public.community_display_name(d.user_id));
    INSERT INTO public.notifications (user_id, message, return_broadcast)
    SELECT DISTINCT o.user_id, msg, d.id
    FROM public.registered_vehicle_owners() o
    WHERE o.user_id IS NOT NULL AND o.user_id <> d.user_id AND public.account_allowed(o.user_id)
      AND public.vehicle_load_kind(o.vehicle) = kind_
    LIMIT 500;
  END IF;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $function$;
REVOKE ALL ON FUNCTION public.broadcast_vehicle_demand(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.broadcast_return_demand()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ BEGIN PERFORM public.broadcast_vehicle_demand(NEW.id); RETURN NEW; END $function$;

-- 5. Booking: ringing the same route again refreshes the request and notifies owners again (it used to be dropped
--    silently by ON CONFLICT DO NOTHING), and the member who booked gets a confirmation notice.
CREATE OR REPLACE FUNCTION public.ring_vehicle_demand(_post uuid DEFAULT NULL::uuid, _category text DEFAULT NULL::text, _from text DEFAULT NULL::text, _to text DEFAULT NULL::text, _vehicle text DEFAULT NULL::text, _name_consent boolean DEFAULT false)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  caller uuid := auth.uid();
  p public.posts;
  target uuid;
  cat text;
  f text;
  t text;
  v text;
  raw_v text;
  did uuid;
  reached integer := 0;
BEGIN PERFORM public.consume_daily_bell();
  IF auth.uid() IS NULL OR (NOT public.has_paid_bell(auth.uid()) AND NOT public.has_role(auth.uid(), 'admin')) THEN
    RAISE EXCEPTION 'SUBSCRIPTION_REQUIRED';
  END IF;
  IF NOT public.profile_ready_for_actions(auth.uid()) THEN
    RAISE EXCEPTION 'PROFILE_REQUIRED';
  END IF;
  IF caller IS NULL OR NOT public.account_allowed(caller) THEN
    RAISE EXCEPTION 'SIGN_IN_REQUIRED';
  END IF;
  IF _post IS NULL AND NOT public.vehicle_contact_access(caller) THEN
    RAISE EXCEPTION 'PAID_BELL_REQUIRED';
  END IF;
  IF _post IS NOT NULL THEN
    SELECT * INTO p FROM public.posts WHERE id = _post AND module = 'vehicle';
    IF p.id IS NULL THEN
      RAISE EXCEPTION 'POST_UNAVAILABLE';
    END IF;
    target := public.ring_post(_post);
    f := coalesce(p.from_place, '');
    t := coalesce(p.to_place, '');
    raw_v := coalesce(p.vehicle_type, '');
    v := coalesce(nullif(trim(coalesce(_vehicle, '')), ''), raw_v);
    cat := CASE
      WHEN lower(raw_v) IN ('car', 'innova', 'swift dzire', 'ertiga', 'bolero', 'suv', 'sedan', 'hatchback', 'taxi') THEN 'cars'
      WHEN lower(trim(f)) = lower(trim(t)) THEN 'goods'
      ELSE 'returns'
    END;
  ELSE
    cat := _category;
    f := trim(coalesce(_from, ''));
    t := trim(coalesce(_to, ''));
    v := trim(coalesce(_vehicle, ''));
    IF cat = 'goods' THEN
      f := coalesce(nullif(f, ''), nullif(t, ''), (SELECT nullif(trim(coalesce(pr.location, '')), '') FROM public.profiles pr WHERE pr.id = caller), '');
      t := f;
      v := coalesce(nullif(v, ''), 'లోకల్ గూడ్స్ వాహనం');
    END IF;
  END IF;
  IF cat IS NULL OR cat NOT IN ('goods', 'returns', 'cars') OR f = '' OR t = '' OR v = '' OR length(f) > 80 OR length(t) > 80 OR length(v) > 100 THEN
    RAISE EXCEPTION 'VEHICLE_ROUTE_REQUIRED';
  END IF;
  INSERT INTO public.vehicle_bell_demands(user_id, post_id, category, display_name, from_place, to_place, vehicle_type)
  VALUES (caller, _post, cat, '', f, t, v)
  ON CONFLICT DO NOTHING
  RETURNING id INTO did;
  IF did IS NOT NULL THEN
    SELECT count(*) INTO reached FROM public.notifications WHERE return_broadcast = did;
  ELSE
    UPDATE public.vehicle_bell_demands SET rang_at = now(),
      trip_date = coalesce(nullif(current_setting('app.bell_trip_date', true), '')::date, trip_date)
    WHERE user_id = caller AND (
      (_post IS NOT NULL AND post_id = _post)
      OR (_post IS NULL AND post_id IS NULL AND category = cat AND from_place = f AND to_place = t AND vehicle_type = v))
    RETURNING id INTO did;
    IF did IS NOT NULL AND _post IS NULL THEN reached := public.broadcast_vehicle_demand(did); END IF;
  END IF;
  INSERT INTO public.notifications(user_id, message, booking_notice) VALUES (caller,
    CASE
      WHEN _post IS NOT NULL THEN 'మీ బుకింగ్ అభ్యర్థన వాహన ఓనర్‌కు వెళ్లింది. ఓనర్ స్పందించగానే మీకు నోటిఫికేషన్ వస్తుంది.'
      WHEN reached > 0 THEN format('మీ బుకింగ్ అభ్యర్థన (%s → %s) %s మంది వాహన ఓనర్లకు వెళ్లింది. ఎవరైనా స్పందించగానే మీకు నోటిఫికేషన్ వస్తుంది.', left(f, 60), left(t, 60), reached)
      ELSE format('మీ బుకింగ్ అభ్యర్థన (%s → %s) సేవ్ అయింది. ఈ రూట్‌కు సరిపోయే వాహన ఓనర్లు ఇంకా యాప్‌లో నమోదు కాలేదు; వాహనం నమోదు చేసిన ఓనర్లకు మీ అభ్యర్థన కనిపిస్తుంది.', left(f, 60), left(t, 60))
    END, true);
  RETURN target;
END
$function$;

-- 6. Work areas: "Town / locality" entries match the town (each part is compared through town_aliases).
CREATE OR REPLACE FUNCTION public.free_work_area_parts(v text)
 RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT array_agg(DISTINCT k) FROM (
    SELECT public.free_work_area_key(v) AS k
    UNION ALL
    SELECT public.free_work_area_key(part) FROM regexp_split_to_table(coalesce(v, ''), '\s*[/,]\s*') AS part WHERE trim(part) <> ''
  ) keys WHERE k <> '';
$function$;

CREATE OR REPLACE FUNCTION public.free_work_area_matches(a text, b text)
 RETURNS boolean LANGUAGE sql IMMUTABLE
AS $function$
  SELECT public.free_work_area_key(a) = public.free_work_area_key(b)
    OR public.free_work_area_key(a) IN ('anywhere', 'ఎక్కడైనా')
    OR public.free_work_area_key(b) IN ('anywhere', 'ఎక్కడైనా')
    OR coalesce(public.free_work_area_parts(a) && public.free_work_area_parts(b), false)
$function$;

CREATE OR REPLACE FUNCTION public.list_free_work(_section text, _area text DEFAULT ''::text, _category text DEFAULT ''::text)
 RETURNS TABLE(id text, source text, category text, area text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select e.id::text, 'entry', e.category, e.area from public.free_work_entries e
  where e.section = _section and public.account_allowed(e.user_id)
    and e.created_at + case when _section in ('service-providers', 'service-wanted') then interval '72 hours' else interval '60 days' end > now()
    and (_area = '' or public.free_work_area_matches(e.area, _area))
    and (_category = '' or public.free_work_category(e.category) = public.free_work_category(_category))
  union all
  select p.id::text, 'post', coalesce(nullif(p.skill, ''), p.category, p.title), coalesce(p.location, '') from public.posts p
  where p.module = 'job' and public.post_listing_visible(p) and public.account_allowed(p.user_id)
    and _section = case when p.service_type = 'service' then case when p.kind = 'seeker' then 'service-providers' else 'service-wanted' end
      else case when p.kind = 'seeker' then 'work-wanted' else 'work-offered' end end
    and (_area = '' or public.free_work_area_matches(p.location, _area) or p.area_scope = 'country')
    and (_category = '' or public.free_work_category(coalesce(nullif(p.skill, ''), p.category, p.title)) = public.free_work_category(_category))
  union all
  select s.user_id::text, 'provider', coalesce(nullif(s.category, ''), s.service), s.town from public.service_profiles s
  where _section = 'service-providers' and s.published and public.account_allowed(s.user_id)
    and (_area = '' or public.free_work_area_matches(s.town, _area))
    and (_category = '' or public.free_work_category(coalesce(nullif(s.category, ''), s.service)) = public.free_work_category(_category));
$function$;

-- 7. Main bell: no extra exact-text area filter (list_free_work already matches areas), and the same provider or
--    vehicle can be rung again after 12 hours (it used to be rung once, ever).
ALTER TABLE public.main_bell_actions ADD COLUMN IF NOT EXISTS rung_at timestamptz NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION public.run_main_bell_batch(_user uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE caller uuid:=_user; e record; t record; p record; marked integer; total integer:=0;
BEGIN
IF caller IS NULL OR auth.uid() IS DISTINCT FROM caller OR NOT public.account_allowed(caller) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
FOR e IN SELECT * FROM public.free_work_entries WHERE user_id=caller ORDER BY id LOOP
PERFORM public.mark_free_work_category_bell(e.id);
FOR t IN SELECT l.* FROM public.list_free_work(public.free_work_opposite(e.section),e.area,e.category) l
  WHERE NOT EXISTS(SELECT 1 FROM public.main_bell_actions a WHERE a.user_id=caller AND a.source=l.source AND a.target_id=l.id AND a.rung_at>now()-interval '12 hours')
    AND NOT ((l.source='entry' AND EXISTS(SELECT 1 FROM public.free_work_entries x WHERE x.id::text=l.id AND x.user_id=caller)) OR (l.source='post' AND EXISTS(SELECT 1 FROM public.posts x WHERE x.id::text=l.id AND x.user_id=caller)) OR (l.source='provider' AND l.id=caller::text))
  ORDER BY l.source,l.id LIMIT (100-total) LOOP
INSERT INTO public.main_bell_actions(user_id,source,target_id,rung_at) VALUES(caller,t.source,t.id,now())
  ON CONFLICT (user_id,source,target_id) DO UPDATE SET rung_at=now() WHERE main_bell_actions.rung_at<=now()-interval '12 hours';
GET DIAGNOSTICS marked=ROW_COUNT;
IF marked=1 THEN PERFORM public.ring_free_work(t.id,t.source,public.free_work_opposite(e.section));total:=total+1;END IF;
END LOOP;
IF total>=100 THEN RETURN total;END IF;
END LOOP;
IF public.vehicle_contact_access(caller) THEN
FOR p IN SELECT v.* FROM public.posts v WHERE v.module='vehicle' AND v.user_id<>caller AND public.post_listing_visible(v) AND public.account_allowed(v.user_id) AND public.bell_route_within_radius(v.id,NULL,caller)
  AND NOT EXISTS(SELECT 1 FROM public.main_bell_actions a WHERE a.user_id=caller AND a.source='vehicle-post' AND a.target_id=v.id::text AND a.rung_at>now()-interval '12 hours') ORDER BY v.id LIMIT (100-total) LOOP
INSERT INTO public.main_bell_actions(user_id,source,target_id,rung_at) VALUES(caller,'vehicle-post',p.id::text,now())
  ON CONFLICT (user_id,source,target_id) DO UPDATE SET rung_at=now() WHERE main_bell_actions.rung_at<=now()-interval '12 hours';
GET DIAGNOSTICS marked=ROW_COUNT;
IF marked=1 THEN PERFORM public.ring_post(p.id);total:=total+1;END IF;
END LOOP;END IF;RETURN total;
END $function$;

-- 8. A direct bell ("someone rang your work bell") is delivered at once; the 5-a-day cap and daytime window apply
--    only to the automatic "new work in your area" notices. This also releases bells stuck in the queue.
CREATE OR REPLACE FUNCTION public.dispatch_free_work_notices()
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE q record;n integer:=0;nid uuid;BEGIN FOR q IN SELECT * FROM public.free_work_notice_queue WHERE processed_at IS NULL ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 100 LOOP
IF q.subscription_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.free_work_entries WHERE id=q.subscription_id AND created_at+interval '1 month'>now()) THEN UPDATE public.free_work_notice_queue SET processed_at=now() WHERE id=q.id;CONTINUE;END IF;
IF q.source<>'bell' AND NOT EXISTS(SELECT 1 FROM public.list_free_work((SELECT public.free_work_opposite(section) FROM public.free_work_entries WHERE id=q.subscription_id)) WHERE id=q.entry_id AND source=q.source) THEN CONTINUE;END IF;
PERFORM 1 FROM public.profiles WHERE id=q.user_id FOR UPDATE;
IF NOT (CASE WHEN q.source='bell' THEN public.account_allowed(q.user_id) ELSE public.free_work_notice_allowed(q.user_id) END) THEN CONTINUE;END IF;nid:=NULL;
INSERT INTO public.notifications(id,user_id,message) VALUES(coalesce(q.notification_id,gen_random_uuid()),q.user_id,CASE WHEN q.source='bell' THEN 'మీ పని గంటను ఒకరు నొక్కారు; చాట్‌లో స్పందించండి.' ELSE 'మీ ప్రాంతంలో మీ కేటగిరీకి సరిపోయే పని వచ్చింది; పని పెట్టెలో చూడండి.' END) RETURNING id INTO nid;
IF nid IS NOT NULL THEN UPDATE public.free_work_notice_queue SET processed_at=now(),notification_id=nid WHERE id=q.id;n:=n+1;END IF;END LOOP;RETURN n;END $function$;

-- 9. (Applied as migration direct_notices_skip_listing_gate.) guard_prime99_notice used to drop or postpone every
--    ordinary notice unless the member had paid work access, it was 9 AM - 8 PM, and they were under the daily cap.
--    Direct, person-to-person notices now always save; only "alerts off" stops them.
CREATE OR REPLACE FUNCTION public.guard_prime99_notice()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE zone text; mode text:=coalesce(current_setting('app.bell_notice',true),''); BEGIN
IF NEW.number_request IS NOT NULL THEN IF EXISTS(SELECT 1 FROM public.notification_preferences WHERE user_id=NEW.user_id AND NOT enabled) THEN RETURN NULL; END IF; RETURN NEW; END IF;
IF NEW.return_broadcast IS NOT NULL THEN IF EXISTS(SELECT 1 FROM public.notification_preferences WHERE user_id=NEW.user_id AND NOT enabled) THEN RETURN NULL; END IF; RETURN NEW; END IF;
IF NEW.community_ready IS NOT NULL THEN RETURN NEW; END IF;
IF NEW.community_ask IS NOT NULL THEN IF EXISTS(SELECT 1 FROM public.notification_preferences WHERE user_id=NEW.user_id AND NOT enabled) OR EXISTS(SELECT 1 FROM public.community_notice_mutes WHERE user_id=NEW.user_id) THEN RETURN NULL; END IF; RETURN NEW; END IF;
IF NEW.booking_notice OR NEW.admin_bell OR NEW.org_chat_member IS NOT NULL OR NEW.chat_message_id IS NOT NULL
   OR (mode='interest' AND NEW.post_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.posts WHERE id=NEW.post_id AND user_id=NEW.user_id))
   OR EXISTS(SELECT 1 FROM public.free_work_notice_queue WHERE notification_id=NEW.id AND user_id=NEW.user_id AND source='bell') THEN
  IF EXISTS(SELECT 1 FROM public.notification_preferences WHERE user_id=NEW.user_id AND NOT enabled) THEN RETURN NULL; END IF;
  RETURN NEW;
END IF;
IF EXISTS(SELECT 1 FROM public.free_work_notice_queue WHERE notification_id=NEW.id AND user_id=NEW.user_id) THEN IF public.free_work_notice_allowed(NEW.user_id) THEN RETURN NEW;ELSE RETURN NULL;END IF;END IF;
IF NOT public.work_access_internal(NEW.user_id) OR EXISTS(SELECT 1 FROM public.notification_preferences WHERE user_id=NEW.user_id AND NOT enabled) THEN RETURN NULL; END IF;
SELECT timezone INTO zone FROM public.notification_preferences WHERE user_id=NEW.user_id; zone:=coalesce(zone,'Asia/Kolkata');
IF NOT public.notice_window_open(now(),zone) THEN IF NOT EXISTS(SELECT 1 FROM public.deferred_listing_notices WHERE user_id=NEW.user_id AND post_id IS NOT DISTINCT FROM NEW.post_id AND matched_post_id IS NOT DISTINCT FROM NEW.matched_post_id AND message=NEW.message AND processed_at IS NULL) THEN INSERT INTO public.deferred_listing_notices(user_id,post_id,matched_post_id,message,notice_mode,available_at) VALUES(NEW.user_id,NEW.post_id,NEW.matched_post_id,NEW.message,mode,public.next_notice_open(now(),zone)); END IF; RETURN NULL; END IF;
IF NOT public.can_notify(NEW.user_id) THEN RETURN NULL; END IF;
RETURN NEW; END $function$;

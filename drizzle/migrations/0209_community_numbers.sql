-- Community number requests, the 3-number limit and the share unlock, for every section (vehicles and services).
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS community_ask uuid, ADD COLUMN IF NOT EXISTS community_ready uuid;

CREATE TABLE IF NOT EXISTS public.community_asks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  town text NOT NULL CHECK (char_length(town) BETWEEN 2 AND 80),
  area_key text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('vehicle', 'service')),
  category text NOT NULL CHECK (char_length(category) BETWEEN 2 AND 40),
  notified integer NOT NULL DEFAULT 0,
  ready_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS community_asks_requester ON public.community_asks (requester, created_at DESC);
CREATE INDEX IF NOT EXISTS community_asks_open ON public.community_asks (area_key, kind, lower(category)) WHERE ready_at IS NULL;

CREATE TABLE IF NOT EXISTS public.community_ask_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ask_id uuid NOT NULL REFERENCES public.community_asks(id) ON DELETE CASCADE,
  given_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  phone text NOT NULL CHECK (phone ~ '^[6-9][0-9]{9}$'),
  delivered boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ask_id, phone)
);

CREATE TABLE IF NOT EXISTS public.community_notice_mutes (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  muted_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.community_contact_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  given_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  phone text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS community_contact_submissions_by ON public.community_contact_submissions (given_by, created_at DESC);

CREATE TABLE IF NOT EXISTS public.contact_reveal_state (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  scope text NOT NULL,
  round integer NOT NULL DEFAULT 0,
  share_count integer NOT NULL DEFAULT 0,
  shared_at timestamptz,
  unlocked_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, scope)
);

-- Only the functions below read or write these tables.
ALTER TABLE public.community_asks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_ask_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_notice_mutes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_contact_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_reveal_state ENABLE ROW LEVEL SECURITY;

-- Members may mark their notices read, but never turn an ordinary notice into a community one (that would skip the paid read rule).
CREATE OR REPLACE FUNCTION public.guard_community_notice()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.community_ask IS DISTINCT FROM OLD.community_ask OR NEW.community_ready IS DISTINCT FROM OLD.community_ready THEN
    RAISE EXCEPTION 'COMMUNITY_NOTICE_PROTECTED' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS a_community_notice_guard ON public.notifications;
CREATE TRIGGER a_community_notice_guard BEFORE UPDATE ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.guard_community_notice();

DROP POLICY IF EXISTS prime99_notifications_read ON public.notifications;
CREATE POLICY prime99_notifications_read ON public.notifications AS RESTRICTIVE FOR SELECT USING (
  paid_alert_ready(auth.uid())
  OR ((auth.uid() = user_id) AND EXISTS (SELECT 1 FROM public.free_work_notice_queue q WHERE q.notification_id = notifications.id AND q.user_id = auth.uid()))
  OR ((auth.uid() = user_id) AND (community_ask IS NOT NULL OR community_ready IS NOT NULL))
);

CREATE OR REPLACE FUNCTION public.contact_default_category(_kind text)
 RETURNS text LANGUAGE sql IMMUTABLE AS $function$
  SELECT CASE WHEN _kind = 'service' THEN 'సర్వీస్' ELSE 'వాహనం' END
$function$;

CREATE OR REPLACE FUNCTION public.community_ask_message(_town text, _name text, _category text)
 RETURNS text LANGUAGE sql IMMUTABLE AS $function$
  SELECT format('%s ప్రాంతంలోని %s గారికి %s నంబర్ కావాలట. దయచేసి మీ దగ్గర ఎవరి నంబరైనా ఉంటే తెలపండి! మన గాయత్రి వన్ కుటుంబ సభ్యులకు సహాయం చేయడానికి ఈ నోటిఫికేషన్ పంపుతున్నాము, ఏమీ అనుకోకండి. మన కష్టం, మన యూజర్లే మన గాయత్రి వన్ కుటుంబం కదా! ఒకవేళ మీరు ఏమైనా అనుకుంటే, కింద బటన్ నొక్కండి — మరోసారి మీకు ఇలాంటి నోటిఫికేషన్ పంపబడదు, దయచేసి అర్థం చేసుకోగలరు.', _town, _name, _category)
$function$;

CREATE OR REPLACE FUNCTION public.community_ready_message(_category text)
 RETURNS text LANGUAGE sql IMMUTABLE AS $function$
  SELECT format('ఇదిగో మీరు అడిగిన %s 3 నంబర్లు దొరికాయి! వెంటనే కాల్ చేయండి.', _category)
$function$;

-- Every saved number for a village and section. Internal: callers see only 3 at a time through reveal_village_contacts.
CREATE OR REPLACE FUNCTION public.village_contact_pool(_town text, _kind text, _category text DEFAULT NULL, _section text DEFAULT NULL)
 RETURNS SETOF jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object('id', c->>'id', 'source', c->>'source', 'name', c->>'name', 'label', c->>'vehicle', 'phone', c->'phone')
  FROM public.village_vehicle_contacts(_town, _category, _section) c
  WHERE _kind = 'vehicle'
  UNION ALL
  (WITH args AS (
     SELECT public.free_work_area_key(_town) AS k, lower(nullif(trim(coalesce(_category, '')), '')) AS v,
       (auth.uid() IS NOT NULL AND (public.has_role(auth.uid(), 'admin') OR public.vehicle_contact_access(auth.uid()))) AS can_see_members
   ), listed AS (
     SELECT l.id::text AS id, 'listing' AS source, l.name, l.category AS label, l.phone, l.claimed_by
     FROM public.village_listings l, args a
     WHERE l.active AND l.kind = 'service' AND public.free_work_area_key(l.town) = a.k
       AND (a.v IS NULL OR strpos(lower(l.category), a.v) > 0 OR strpos(a.v, lower(l.category)) > 0)
   ), members AS (
     SELECT s.user_id::text AS id, 'member' AS source, coalesce(nullif(trim(s.display_name), ''), nullif(trim(pr.full_name), ''), 'Driver / Member') AS name,
       coalesce(nullif(s.category, ''), s.service) AS label,
       CASE WHEN a.can_see_members AND NOT coalesce(pr.hide_phone, false) AND pr.phone ~ '^[6-9][0-9]{9}$' THEN pr.phone END AS phone
     FROM public.service_profiles s JOIN public.profiles pr ON pr.id = s.user_id, args a
     WHERE s.published AND public.account_allowed(s.user_id) AND public.free_work_area_key(s.town) = a.k
       AND (a.v IS NULL OR strpos(lower(coalesce(s.category, '') || ' ' || coalesce(s.service, '')), a.v) > 0)
   )
   SELECT jsonb_build_object('id', id, 'source', source, 'name', name, 'label', label, 'phone', phone) FROM listed WHERE _kind = 'service'
   UNION ALL
   SELECT jsonb_build_object('id', m.id, 'source', m.source, 'name', m.name, 'label', m.label, 'phone', m.phone) FROM members m
   WHERE _kind = 'service' AND NOT EXISTS (SELECT 1 FROM listed l WHERE l.claimed_by::text = m.id OR (m.phone IS NOT NULL AND l.phone = m.phone)))
$function$;

REVOKE EXECUTE ON FUNCTION public.village_contact_pool(text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.village_vehicle_contacts(text, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.contact_scope(_town text, _kind text, _category text, _section text)
 RETURNS text LANGUAGE sql STABLE SET search_path TO 'public' AS $function$
  SELECT (CASE WHEN _kind = 'service' THEN 'service' ELSE 'vehicle' END) || '|' || public.free_work_area_key(_town) || '|'
    || lower(coalesce(nullif(trim(coalesce(_category, '')), ''), '')) || '|' || coalesce(CASE WHEN _section IN ('goods', 'returns', 'cars') THEN _section END, '')
$function$;

-- No numbers anywhere in the area: ask the registered members of that same area (never other villages).
CREATE OR REPLACE FUNCTION public.start_community_ask(_me uuid, _town text, _kind text, _category text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE key_ text := public.free_work_area_key(_town); existing public.community_asks; ask uuid; requester_name text; sent integer := 0;
BEGIN
  IF _me IS NULL OR NOT public.account_allowed(_me) OR char_length(coalesce(key_, '')) < 2 THEN RETURN NULL; END IF;
  SELECT * INTO existing FROM public.community_asks
  WHERE requester = _me AND area_key = key_ AND kind = _kind AND lower(category) = lower(_category) AND created_at > now() - interval '24 hours'
  ORDER BY created_at DESC LIMIT 1;
  IF existing.id IS NOT NULL THEN RETURN jsonb_build_object('ask', existing.id, 'notified', existing.notified, 'existing', true); END IF;
  IF (SELECT count(*) FROM public.community_asks WHERE requester = _me AND created_at > now() - interval '24 hours') >= 5 THEN
    RETURN jsonb_build_object('limited', true);
  END IF;
  SELECT coalesce(nullif(trim(full_name), ''), 'ఒక సభ్యుడు') INTO requester_name FROM public.profiles WHERE id = _me;
  INSERT INTO public.community_asks (requester, town, area_key, kind, category)
  VALUES (_me, left(_town, 80), key_, _kind, left(_category, 40)) RETURNING id INTO ask;
  INSERT INTO public.notifications (user_id, message, community_ask)
  SELECT pr.id, public.community_ask_message(left(_town, 80), coalesce(requester_name, 'ఒక సభ్యుడు'), left(_category, 40)), ask
  FROM public.profiles pr
  WHERE pr.id <> _me AND public.free_work_area_key(pr.location) = key_ AND public.account_allowed(pr.id)
    AND NOT EXISTS (SELECT 1 FROM public.community_notice_mutes m WHERE m.user_id = pr.id)
  LIMIT 300;
  GET DIAGNOSTICS sent = ROW_COUNT;
  UPDATE public.community_asks SET notified = sent WHERE id = ask;
  RETURN jsonb_build_object('ask', ask, 'notified', sent, 'existing', false);
END $function$;
REVOKE EXECUTE ON FUNCTION public.start_community_ask(uuid, text, text, text) FROM PUBLIC, anon, authenticated;

-- Three numbers at a time, rotated per viewer and day. The next three open only after a WhatsApp share;
-- searching again shows the same three until then.
CREATE OR REPLACE FUNCTION public.reveal_village_contacts(_town text, _kind text, _category text DEFAULT NULL, _section text DEFAULT NULL, _next boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE me uuid := auth.uid();
  town_ text := left(trim(regexp_replace(coalesce(_town, ''), '[\s/]+$', '')), 80);
  kind_ text := CASE WHEN _kind = 'service' THEN 'service' ELSE 'vehicle' END;
  cat text := nullif(left(trim(coalesce(_category, '')), 40), '');
  sec text := CASE WHEN _section IN ('goods', 'returns', 'cars') THEN _section END;
  scope_ text; pool jsonb; n integer; st public.contact_reveal_state; rnd integer := 0; shown jsonb := '[]'::jsonb; asked jsonb; locked boolean := false;
BEGIN
  IF char_length(town_) < 2 THEN RETURN jsonb_build_object('contacts', '[]'::jsonb, 'total', 0, 'signed_in', me IS NOT NULL); END IF;
  scope_ := public.contact_scope(town_, kind_, cat, sec);
  SELECT coalesce(jsonb_agg(c ORDER BY (c->>'phone') IS NULL, md5((c->>'source') || (c->>'id') || coalesce(me::text, 'guest') || current_date::text)), '[]'::jsonb)
    INTO pool FROM public.village_contact_pool(town_, kind_, cat, sec) c;
  n := jsonb_array_length(pool);
  IF me IS NOT NULL THEN
    INSERT INTO public.contact_reveal_state (user_id, scope) VALUES (me, scope_) ON CONFLICT DO NOTHING;
    SELECT * INTO st FROM public.contact_reveal_state WHERE user_id = me AND scope = scope_ FOR UPDATE;
    rnd := st.round;
    IF _next AND n > 3 THEN
      IF st.shared_at IS NOT NULL AND st.shared_at > coalesce(st.unlocked_at, '-infinity'::timestamptz) THEN
        rnd := rnd + 1;
        UPDATE public.contact_reveal_state SET round = rnd, unlocked_at = now(), updated_at = now() WHERE user_id = me AND scope = scope_;
      ELSE
        locked := true;
      END IF;
    END IF;
  END IF;
  IF n > 0 THEN
    SELECT jsonb_agg(pool -> (((rnd * 3) + i) % n) ORDER BY i) INTO shown FROM generate_series(0, least(3, n) - 1) i;
  ELSIF me IS NOT NULL THEN
    asked := public.start_community_ask(me, town_, kind_, coalesce(cat, public.contact_default_category(kind_)));
  END IF;
  RETURN jsonb_build_object('contacts', shown, 'total', n, 'round', rnd, 'has_more', n > 3, 'need_share', locked,
    'signed_in', me IS NOT NULL, 'asked', asked);
END $function$;
GRANT EXECUTE ON FUNCTION public.reveal_village_contacts(text, text, text, text, boolean) TO anon, authenticated;

-- WhatsApp cannot tell the app who received a share, so the tap on our share button is the proof.
CREATE OR REPLACE FUNCTION public.record_contact_share(_town text, _kind text, _category text DEFAULT NULL, _section text DEFAULT NULL)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'LOGIN_REQUIRED' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.contact_reveal_state (user_id, scope, share_count, shared_at)
  VALUES (me, public.contact_scope(left(trim(regexp_replace(coalesce(_town, ''), '[\s/]+$', '')), 80), _kind, nullif(left(trim(coalesce(_category, '')), 40), ''), _section), 1, now())
  ON CONFLICT (user_id, scope) DO UPDATE SET share_count = public.contact_reveal_state.share_count + 1, shared_at = now(), updated_at = now();
  RETURN true;
END $function$;
GRANT EXECUTE ON FUNCTION public.record_contact_share(text, text, text, text) TO authenticated;

-- A member gives a number: from the zero-number form, or with "నంబర్ పంపండి" on a community request.
-- Every number goes into the village directory. Only the first 3 per request reach the person who asked,
-- and the third one rings their bell.
CREATE OR REPLACE FUNCTION public.submit_village_contact(_town text, _kind text, _category text, _name text, _phone text, _ask uuid DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE me uuid := auth.uid(); phone_ text := public.mobile10(_phone);
  name_ text := left(nullif(trim(regexp_replace(coalesce(_name, ''), '\s+', ' ', 'g')), ''), 60);
  given public.community_asks; a public.community_asks; town_ text; kind_ text; cat text; saved boolean := false; answered integer := 0; delivered_count integer;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'LOGIN_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF NOT public.account_allowed(me) THEN RAISE EXCEPTION 'ACCOUNT_BLOCKED' USING ERRCODE = '42501'; END IF;
  IF coalesce(phone_, '') !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'INVALID_PHONE' USING ERRCODE = '22023'; END IF;
  IF (SELECT count(*) FROM public.community_contact_submissions WHERE given_by = me AND created_at > now() - interval '24 hours') >= 30 THEN
    RAISE EXCEPTION 'TOO_MANY_NUMBERS' USING ERRCODE = '22023';
  END IF;
  IF char_length(coalesce(name_, '')) < 2 THEN name_ := 'Driver / Member'; END IF;

  IF _ask IS NOT NULL THEN
    SELECT * INTO given FROM public.community_asks WHERE id = _ask;
    IF given.id IS NULL OR given.requester = me OR NOT EXISTS (SELECT 1 FROM public.notifications WHERE user_id = me AND community_ask = _ask) THEN
      RAISE EXCEPTION 'ASK_NOT_FOUND' USING ERRCODE = '22023';
    END IF;
    town_ := given.town; kind_ := given.kind; cat := given.category;
  ELSE
    town_ := left(trim(regexp_replace(coalesce(_town, ''), '[\s/]+$', '')), 80);
    kind_ := CASE WHEN _kind = 'service' THEN 'service' ELSE 'vehicle' END;
    cat := nullif(left(trim(coalesce(_category, '')), 40), '');
    IF char_length(town_) < 2 THEN RAISE EXCEPTION 'VILLAGE_REQUIRED' USING ERRCODE = '22023'; END IF;
  END IF;
  IF char_length(coalesce(cat, '')) < 2 THEN cat := public.contact_default_category(kind_); END IF;

  INSERT INTO public.community_contact_submissions (given_by, phone) VALUES (me, phone_);
  INSERT INTO public.village_listings (town, kind, category, vehicle_type, name, phone, consent, active, created_by, source)
  VALUES (town_, kind_, cat, CASE WHEN kind_ = 'vehicle' THEN cat END, name_, phone_, true, true, me, 'community')
  ON CONFLICT (town, kind, phone) DO NOTHING;
  saved := FOUND;

  FOR a IN
    SELECT * FROM public.community_asks x
    WHERE x.ready_at IS NULL AND x.requester <> me AND x.created_at > now() - interval '7 days'
      AND (CASE WHEN _ask IS NOT NULL THEN x.id = _ask
           ELSE x.area_key = public.free_work_area_key(town_) AND x.kind = kind_ AND lower(x.category) = lower(cat) END)
    ORDER BY x.created_at
    FOR UPDATE
  LOOP
    SELECT count(*) INTO delivered_count FROM public.community_ask_answers WHERE ask_id = a.id AND delivered;
    INSERT INTO public.community_ask_answers (ask_id, given_by, name, phone, delivered)
    VALUES (a.id, me, name_, phone_, delivered_count < 3)
    ON CONFLICT (ask_id, phone) DO NOTHING;
    IF FOUND AND delivered_count < 3 THEN
      answered := answered + 1;
      IF delivered_count + 1 >= 3 THEN
        UPDATE public.community_asks SET ready_at = now() WHERE id = a.id;
        INSERT INTO public.notifications (user_id, message, community_ready) VALUES (a.requester, public.community_ready_message(a.category), a.id);
      END IF;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('saved', saved, 'answered', answered);
END $function$;
GRANT EXECUTE ON FUNCTION public.submit_village_contact(text, text, text, text, text, uuid) TO authenticated;

-- The person who asked sees only the first 3 numbers that answered their request.
CREATE OR REPLACE FUNCTION public.my_community_ask_numbers(_ask uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object('town', a.town, 'category', a.category, 'kind', a.kind, 'ready', a.ready_at IS NOT NULL,
    'contacts', coalesce((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'phone', x.phone) ORDER BY x.created_at)
      FROM (SELECT * FROM public.community_ask_answers WHERE ask_id = a.id AND delivered ORDER BY created_at LIMIT 3) x), '[]'::jsonb))
  FROM public.community_asks a WHERE a.id = _ask AND a.requester = auth.uid() AND auth.uid() IS NOT NULL
$function$;
GRANT EXECUTE ON FUNCTION public.my_community_ask_numbers(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_community_notices_muted(_muted boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'LOGIN_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF _muted THEN INSERT INTO public.community_notice_mutes (user_id) VALUES (me) ON CONFLICT DO NOTHING;
  ELSE DELETE FROM public.community_notice_mutes WHERE user_id = me; END IF;
  RETURN _muted;
END $function$;
GRANT EXECUTE ON FUNCTION public.set_community_notices_muted(boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.my_community_notices_muted()
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT EXISTS (SELECT 1 FROM public.community_notice_mutes WHERE user_id = auth.uid())
$function$;
GRANT EXECUTE ON FUNCTION public.my_community_notices_muted() TO authenticated;

-- Community notices: a request reaches registered members of the area unless they muted them or turned notices off; the "3 numbers found" bell always reaches the person who asked.

CREATE OR REPLACE FUNCTION public.guard_prime99_notice()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE zone text; mode text:=coalesce(current_setting('app.bell_notice',true),''); BEGIN IF NEW.community_ready IS NOT NULL THEN RETURN NEW; END IF; IF NEW.community_ask IS NOT NULL THEN IF EXISTS(SELECT 1 FROM public.notification_preferences WHERE user_id=NEW.user_id AND NOT enabled) OR EXISTS(SELECT 1 FROM public.community_notice_mutes WHERE user_id=NEW.user_id) THEN RETURN NULL; END IF; RETURN NEW; END IF; IF EXISTS(SELECT 1 FROM public.free_work_notice_queue WHERE notification_id=NEW.id AND user_id=NEW.user_id) THEN IF public.free_work_notice_allowed(NEW.user_id) THEN RETURN NEW;ELSE RETURN NULL;END IF;END IF; IF NOT public.work_access_internal(NEW.user_id) OR EXISTS(SELECT 1 FROM public.notification_preferences WHERE user_id=NEW.user_id AND NOT enabled) THEN RETURN NULL; END IF; SELECT timezone INTO zone FROM public.notification_preferences WHERE user_id=NEW.user_id; zone:=coalesce(zone,'Asia/Kolkata'); IF NOT public.notice_window_open(now(),zone) THEN IF NOT EXISTS(SELECT 1 FROM public.deferred_listing_notices WHERE user_id=NEW.user_id AND post_id IS NOT DISTINCT FROM NEW.post_id AND matched_post_id IS NOT DISTINCT FROM NEW.matched_post_id AND message=NEW.message AND processed_at IS NULL) THEN INSERT INTO public.deferred_listing_notices(user_id,post_id,matched_post_id,message,notice_mode,available_at) VALUES(NEW.user_id,NEW.post_id,NEW.matched_post_id,NEW.message,mode,public.next_notice_open(now(),zone)); END IF; RETURN NULL; END IF; IF NOT public.can_notify(NEW.user_id) THEN RETURN NULL; END IF; RETURN NEW; END $function$;

-- Community notices are free for every member, so phone push and the screen banner are allowed for them.

CREATE OR REPLACE FUNCTION public.notification_delivery_allowed(_user uuid, _notice uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT (auth.uid() = _user OR auth.role() = 'service_role')
    AND (public.paid_alert_ready(_user) OR EXISTS (SELECT 1 FROM public.notifications c WHERE c.id = _notice AND c.user_id = _user AND (c.community_ask IS NOT NULL OR c.community_ready IS NOT NULL)) OR public.route_alert_access(_user) OR EXISTS (SELECT 1 FROM public.free_work_notice_queue WHERE user_id = _user AND notification_id = _notice))
    AND EXISTS (SELECT 1 FROM public.notifications n WHERE n.id = _notice AND n.user_id = _user
      AND (n.chat_message_id IS NULL OR EXISTS (SELECT 1 FROM public.messages m WHERE m.id = n.chat_message_id AND m.receiver_id = _user AND public.account_allowed(m.sender_id) AND public.account_allowed(m.receiver_id)))
      AND (NOT n.vehicle_bell OR (public.route_alert_access(_user) AND public.bell_route_within_radius(n.post_id, n.bell_demand, n.bell_actor)))
      AND (NOT EXISTS (SELECT 1 FROM public.posts p WHERE p.id IN (n.post_id, n.matched_post_id) AND p.module = 'vehicle')
        OR (public.route_alert_access(_user) AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id IN (n.post_id, n.matched_post_id) AND p.module = 'vehicle' AND public.bell_route_within_radius(p.id, NULL, _user)))));
$function$;

-- "3 numbers found" rings the bell.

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

-- The village list on the home page also shows only 3 per section.

CREATE OR REPLACE FUNCTION public.village_top(_town text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      LIMIT 3) a), '[]'::jsonb),
    'services', coalesce((SELECT jsonb_agg(x ORDER BY o, at) FROM (
      SELECT jsonb_build_object('id', s.user_id::text, 'source', 'member', 'name', coalesce(nullif(trim(s.display_name), ''), 'సర్వీస్ ప్రొవైడర్'), 'category', coalesce(nullif(s.category, ''), s.service),
        'pioneer', EXISTS (SELECT 1 FROM pioneer WHERE pioneer.user_id = s.user_id)) x,
        CASE WHEN EXISTS (SELECT 1 FROM pioneer WHERE pioneer.user_id = s.user_id) THEN 0 ELSE 2 END o, s.updated_at at
      FROM public.service_profiles s, t WHERE s.published AND public.account_allowed(s.user_id) AND public.free_work_area_key(s.town) = t.k
      UNION ALL
      SELECT jsonb_build_object('id', v.id::text, 'source', 'listing', 'name', v.name, 'category', v.category, 'phone', v.phone, 'pioneer', false), 1, v.created_at
      FROM public.village_listings v, t WHERE v.active AND v.kind = 'service' AND public.free_work_area_key(v.town) = t.k
      ORDER BY 2, 3
      LIMIT 3) b), '[]'::jsonb)
  )
$function$;


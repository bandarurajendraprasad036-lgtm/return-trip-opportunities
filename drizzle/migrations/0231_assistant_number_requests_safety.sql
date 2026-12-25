-- Voice assistant: "number not in Gayatri One yet" asks to 100 rotated members of the town, their answers
-- (with a wallet reward), the paid members' "I can't give numbers" opt-out, and safety flags for the admin.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS no_number_requests boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.number_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  requester_name text,
  category text NOT NULL CHECK (char_length(category) BETWEEN 2 AND 40),
  town text NOT NULL CHECK (char_length(town) BETWEEN 2 AND 80),
  notified integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS number_requests_requester_idx ON public.number_requests (requester, created_at DESC);

CREATE TABLE IF NOT EXISTS public.number_request_recipients (
  request_id uuid NOT NULL REFERENCES public.number_requests(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  notified_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (request_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.number_request_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.number_requests(id) ON DELETE CASCADE,
  helper uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  phone text NOT NULL CHECK (phone ~ '^[6-9][0-9]{9}$'),
  name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, helper),
  UNIQUE (request_id, phone)
);

-- Who was asked last, so every ask goes to the members asked longest ago (never the same person every day).
CREATE TABLE IF NOT EXISTS public.number_ask_rotation (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  last_asked_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS public.safety_flags (
  id bigserial PRIMARY KEY,
  user_id uuid,
  name text,
  phone text,
  transcript text NOT NULL,
  matched text NOT NULL,
  source text NOT NULL DEFAULT 'assistant',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS safety_flags_created_idx ON public.safety_flags (created_at DESC);

-- High-priority "safety" alerts on the admin's red bell.
ALTER TABLE public.admin_alerts DROP CONSTRAINT IF EXISTS admin_alerts_kind_check;
ALTER TABLE public.admin_alerts ADD CONSTRAINT admin_alerts_kind_check
  CHECK (kind = ANY (ARRAY['otp_quota', 'otp_failure', 'whatsapp', 'payment', 'database', 'auth', 'push', 'service', 'safety']));

ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS number_request uuid REFERENCES public.number_requests(id) ON DELETE SET NULL;

-- Only the functions below touch these tables; the admin can read them.
ALTER TABLE public.number_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.number_request_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.number_request_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.number_ask_rotation ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safety_flags ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.number_requests, public.number_request_recipients, public.number_request_answers, public.number_ask_rotation, public.safety_flags FROM anon, authenticated;
GRANT SELECT ON public.number_requests, public.number_request_answers, public.safety_flags TO authenticated;
DROP POLICY IF EXISTS number_requests_admin_read ON public.number_requests;
CREATE POLICY number_requests_admin_read ON public.number_requests FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS number_request_answers_admin_read ON public.number_request_answers;
CREATE POLICY number_request_answers_admin_read ON public.number_request_answers FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS safety_flags_admin_read ON public.safety_flags;
CREATE POLICY safety_flags_admin_read ON public.safety_flags FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.is_paid_member(_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce((SELECT p.is_prime OR coalesce(p.prime_until, DATE '1900-01-01') >= (now() AT TIME ZONE 'Asia/Kolkata')::date FROM public.profiles p WHERE p.id = _user), false);
$$;

/**
 * "మంచిర్యాల ప్లంబర్ కావాలి" with no number on Gayatri One: up to 100 members of that town who were asked longest
 * ago (none asked in the last 24 h, none who switched on "I can't give numbers", never the asker) get
 * "శ్రీనివాస్ గారికి ప్లంబర్ కావాలి, మీ దగ్గర నంబర్ ఉంటే ఇవ్వండి". At most 5 asks per member per day.
 */
CREATE OR REPLACE FUNCTION public.ask_town_for_number(_category text, _town text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  caller uuid := auth.uid();
  cat text := left(trim(coalesce(_category, '')), 40);
  place text := left(trim(coalesce(_town, '')), 80);
  key_ text := public.free_work_area_key(_town);
  who text;
  rid uuid;
  sent integer := 0;
BEGIN
  IF caller IS NULL OR NOT public.account_allowed(caller) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  IF char_length(cat) < 2 OR char_length(place) < 2 OR char_length(coalesce(key_, '')) < 2 THEN RAISE EXCEPTION 'SERVICE_AREA_REQUIRED'; END IF;
  IF public.text_has_profanity(cat) OR public.text_has_profanity(place) THEN RAISE EXCEPTION 'BAD_CONTENT'; END IF;
  PERFORM 1 FROM public.profiles WHERE id = caller FOR UPDATE;
  SELECT id INTO rid FROM public.number_requests
    WHERE requester = caller AND lower(category) = lower(cat) AND public.free_work_area_key(town) = key_ AND created_at > now() - interval '6 hours'
    ORDER BY created_at DESC LIMIT 1;
  IF rid IS NOT NULL THEN RETURN jsonb_build_object('request', rid, 'notified', (SELECT notified FROM public.number_requests WHERE id = rid), 'repeat', true); END IF;
  IF (SELECT count(*) FROM public.number_requests WHERE requester = caller AND created_at > now() - interval '24 hours') >= 5 THEN RAISE EXCEPTION 'TOO_MANY_ASKS'; END IF;

  SELECT coalesce(nullif(trim(split_part(full_name, ' ', 1)), ''), 'ఒక సభ్యుడు') INTO who FROM public.profiles WHERE id = caller;
  INSERT INTO public.number_requests (requester, requester_name, category, town) VALUES (caller, left(who, 40), cat, place) RETURNING id INTO rid;

  WITH picked AS (
    SELECT p.id FROM public.profiles p
    LEFT JOIN public.number_ask_rotation r ON r.user_id = p.id
    WHERE p.id <> caller AND public.free_work_area_key(p.location) = key_ AND NOT p.no_number_requests
      AND public.account_allowed(p.id) AND (r.last_asked_at IS NULL OR r.last_asked_at < now() - interval '24 hours')
    ORDER BY r.last_asked_at NULLS FIRST, random()
    LIMIT 100
  ), asked AS (
    INSERT INTO public.number_request_recipients (request_id, user_id) SELECT rid, id FROM picked RETURNING user_id
  ), rotated AS (
    INSERT INTO public.number_ask_rotation (user_id, last_asked_at) SELECT user_id, now() FROM asked
    ON CONFLICT (user_id) DO UPDATE SET last_asked_at = excluded.last_asked_at RETURNING user_id
  )
  INSERT INTO public.notifications (user_id, message, number_request)
  SELECT user_id, format('%s గారికి %s లో %s కావాలి, మీ దగ్గర నంబర్ ఉంటే ఇవ్వండి. నంబర్ ఇస్తే మీ వాలెట్‌కి రివార్డ్ వస్తుంది.', who, place, cat), rid FROM rotated;
  GET DIAGNOSTICS sent = ROW_COUNT;
  UPDATE public.number_requests SET notified = sent WHERE id = rid;
  RETURN jsonb_build_object('request', rid, 'notified', sent, 'repeat', false);
END $$;

/** The ask, for a member who received it (shown with the answer form in their notifications). */
CREATE OR REPLACE FUNCTION public.number_request_for_helper(_request uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT jsonb_build_object('id', r.id, 'name', r.requester_name, 'category', r.category, 'town', r.town,
    'answered', EXISTS (SELECT 1 FROM public.number_request_answers a WHERE a.request_id = r.id AND a.helper = auth.uid()))
  FROM public.number_requests r
  WHERE r.id = _request AND EXISTS (SELECT 1 FROM public.number_request_recipients x WHERE x.request_id = r.id AND x.user_id = auth.uid());
$$;

/**
 * A member who was asked shares a number: the asker is notified with it, and the helper's wallet gets 10 points
 * (once per ask; a number already given for this ask, the asker's own number or the helper's own one do not count).
 */
CREATE OR REPLACE FUNCTION public.answer_number_request(_request uuid, _phone text, _name text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  caller uuid := auth.uid();
  req public.number_requests;
  digits text := right(regexp_replace(coalesce(_phone, ''), '\D', '', 'g'), 10);
  label text := nullif(left(trim(coalesce(_name, '')), 60), '');
  reward integer := 10;
BEGIN
  IF caller IS NULL OR NOT public.account_allowed(caller) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  SELECT * INTO req FROM public.number_requests WHERE id = _request;
  IF req.id IS NULL OR NOT EXISTS (SELECT 1 FROM public.number_request_recipients WHERE request_id = _request AND user_id = caller) THEN RAISE EXCEPTION 'NOT_ASKED'; END IF;
  IF req.created_at < now() - interval '7 days' THEN RAISE EXCEPTION 'REQUEST_CLOSED'; END IF;
  IF digits !~ '^[6-9][0-9]{9}$' OR digits ~ '^(\d)\1{9}$' OR digits IN ('9876543210', '1234567890', '0123456789') THEN RAISE EXCEPTION 'VALID_MOBILE_REQUIRED'; END IF;
  IF label IS NOT NULL AND public.text_has_profanity(label) THEN RAISE EXCEPTION 'BAD_CONTENT'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id IN (caller, req.requester) AND right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = digits) THEN RAISE EXCEPTION 'OWN_NUMBER'; END IF;
  IF EXISTS (SELECT 1 FROM public.number_request_answers WHERE request_id = _request AND helper = caller) THEN RAISE EXCEPTION 'ALREADY_ANSWERED'; END IF;
  IF EXISTS (SELECT 1 FROM public.number_request_answers WHERE request_id = _request AND phone = digits) THEN RAISE EXCEPTION 'NUMBER_ALREADY_SHARED'; END IF;

  INSERT INTO public.number_request_answers (request_id, helper, phone, name) VALUES (_request, caller, digits, label);
  INSERT INTO public.notifications (user_id, message, number_request)
  VALUES (req.requester, format('మీరు అడిగిన %s (%s) నంబర్: %s%s — గాయత్రి కుటుంబ సభ్యులు ఇచ్చారు.', req.category, req.town, digits, coalesce(' (' || label || ')', '')), _request);
  INSERT INTO public.reward_wallets (user_id, points) VALUES (caller, reward)
  ON CONFLICT (user_id) DO UPDATE SET points = public.reward_wallets.points + excluded.points;
  RETURN jsonb_build_object('ok', true, 'reward', reward);
END $$;

/** Paid members' "నేను ఎలాంటి నంబర్ ఇవ్వలేను" switch. */
CREATE OR REPLACE FUNCTION public.set_no_number_requests(_on boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  IF _on AND NOT public.is_paid_member(auth.uid()) THEN RAISE EXCEPTION 'PAID_MEMBERS_ONLY'; END IF;
  PERFORM set_config('app.number_optout', '1', true);
  UPDATE public.profiles SET no_number_requests = coalesce(_on, false) WHERE id = auth.uid();
  PERFORM set_config('app.number_optout', '', true);
  RETURN coalesce(_on, false);
END $$;

-- Members must not set the opt-out (or bypass the paid rule) with a direct profile update.
CREATE OR REPLACE FUNCTION public.guard_no_number_requests() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.no_number_requests IS DISTINCT FROM OLD.no_number_requests AND auth.role() = 'authenticated'
     AND current_setting('app.number_optout', true) IS DISTINCT FROM '1' THEN
    NEW.no_number_requests := OLD.no_number_requests;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_no_number_requests ON public.profiles;
CREATE TRIGGER guard_no_number_requests BEFORE UPDATE OF no_number_requests ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_no_number_requests();

REVOKE ALL ON FUNCTION public.ask_town_for_number(text, text), public.number_request_for_helper(uuid), public.answer_number_request(uuid, text, text), public.set_no_number_requests(boolean), public.is_paid_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ask_town_for_number(text, text), public.number_request_for_helper(uuid), public.answer_number_request(uuid, text, text), public.set_no_number_requests(boolean) TO authenticated;

-- Number asks / answers reach free members too, like community asks (members who switched notifications off are skipped).
DO $patch$
DECLARE def text := pg_get_functiondef('public.guard_prime99_notice()'::regprocedure);
DECLARE anchor text := 'BEGIN IF NEW.return_broadcast IS NOT NULL THEN';
BEGIN
  IF position('NEW.number_request IS NOT NULL' IN def) > 0 THEN RETURN; END IF;
  IF position(anchor IN def) = 0 THEN RAISE EXCEPTION 'guard_prime99_notice changed; update migration 0231'; END IF;
  EXECUTE replace(def, anchor,
    'BEGIN IF NEW.number_request IS NOT NULL THEN IF EXISTS(SELECT 1 FROM public.notification_preferences WHERE user_id=NEW.user_id AND NOT enabled) THEN RETURN NULL; END IF; RETURN NEW; END IF; IF NEW.return_broadcast IS NOT NULL THEN');
END $patch$;

-- Phone push for number asks reaches free members too (same as community asks).
CREATE OR REPLACE FUNCTION public.notification_delivery_allowed(_user uuid, _notice uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT (auth.uid() = _user OR auth.role() = 'service_role')
    AND (public.paid_alert_ready(_user) OR EXISTS (SELECT 1 FROM public.notifications c WHERE c.id = _notice AND c.user_id = _user AND (c.community_ask IS NOT NULL OR c.community_ready IS NOT NULL OR c.return_broadcast IS NOT NULL OR c.number_request IS NOT NULL)) OR public.route_alert_access(_user) OR EXISTS (SELECT 1 FROM public.free_work_notice_queue WHERE user_id = _user AND notification_id = _notice))
    AND EXISTS (SELECT 1 FROM public.notifications n WHERE n.id = _notice AND n.user_id = _user
      AND (n.chat_message_id IS NULL OR EXISTS (SELECT 1 FROM public.messages m WHERE m.id = n.chat_message_id AND m.receiver_id = _user AND public.account_allowed(m.sender_id) AND public.account_allowed(m.receiver_id)))
      AND (NOT n.vehicle_bell OR (public.route_alert_access(_user) AND public.bell_route_within_radius(n.post_id, n.bell_demand, n.bell_actor)))
      AND (NOT EXISTS (SELECT 1 FROM public.posts p WHERE p.id IN (n.post_id, n.matched_post_id) AND p.module = 'vehicle')
        OR (public.route_alert_access(_user) AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id IN (n.post_id, n.matched_post_id) AND p.module = 'vehicle' AND public.bell_route_within_radius(p.id, NULL, _user)))));
$function$;

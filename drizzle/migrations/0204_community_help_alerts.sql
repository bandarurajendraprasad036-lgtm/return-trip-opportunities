-- Community help alerts: when someone needs a service (plumber, electrician, driver, mestri…) in a village,
-- members of that village are asked on WhatsApp for numbers of people who do that work.
-- Spam protection: each member gets at most one such message every 72 hours; NO opt-outs are never messaged.
-- Suggested numbers are listed in search only after that person replies YES to one consent message.

-- 1. One alert per village + service every 72 hours.
CREATE TABLE IF NOT EXISTS public.community_help_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  town text NOT NULL CHECK (char_length(town) BETWEEN 2 AND 80),
  area_key text NOT NULL,
  category text NOT NULL CHECK (char_length(category) BETWEEN 2 AND 40),
  occupation text NOT NULL,
  requested_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  requester_phone text CHECK (requester_phone IS NULL OR requester_phone ~ '^[6-9][0-9]{9}$'),
  source text NOT NULL CHECK (source IN ('app', 'whatsapp')),
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
ALTER TABLE public.community_help_alerts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin reads help alerts" ON public.community_help_alerts;
CREATE POLICY "admin reads help alerts" ON public.community_help_alerts FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));
CREATE INDEX IF NOT EXISTS community_help_alerts_open ON public.community_help_alerts (created_at) WHERE processed_at IS NULL;
CREATE INDEX IF NOT EXISTS community_help_alerts_dedupe ON public.community_help_alerts (area_key, occupation, created_at DESC);

-- 2. Who was asked, when (the 72-hour rule reads this).
CREATE TABLE IF NOT EXISTS public.help_alert_log (
  alert_id uuid NOT NULL REFERENCES public.community_help_alerts(id) ON DELETE CASCADE,
  phone text NOT NULL CHECK (phone ~ '^[6-9][0-9]{9}$'),
  sent_at timestamptz NOT NULL DEFAULT now(),
  sent boolean,
  PRIMARY KEY (alert_id, phone)
);
ALTER TABLE public.help_alert_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin reads help alert log" ON public.help_alert_log;
CREATE POLICY "admin reads help alert log" ON public.help_alert_log FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));
CREATE INDEX IF NOT EXISTS help_alert_log_phone ON public.help_alert_log (phone, sent_at DESC);

-- 3. Numbers members replied with. Each is asked for consent once, ever; listed only after YES.
CREATE TABLE IF NOT EXISTS public.help_suggestions (
  phone text PRIMARY KEY CHECK (phone ~ '^[6-9][0-9]{9}$'),
  alert_id uuid REFERENCES public.community_help_alerts(id) ON DELETE SET NULL,
  town text NOT NULL,
  category text NOT NULL,
  suggested_by text NOT NULL CHECK (suggested_by ~ '^[6-9][0-9]{9}$'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  invited_at timestamptz,
  invite_ok boolean,
  answered_at timestamptz
);
ALTER TABLE public.help_suggestions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin reads help suggestions" ON public.help_suggestions;
CREATE POLICY "admin reads help suggestions" ON public.help_suggestions FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));
CREATE INDEX IF NOT EXISTS help_suggestions_pending ON public.help_suggestions (created_at) WHERE invited_at IS NULL AND status = 'pending';
CREATE INDEX IF NOT EXISTS help_suggestions_by ON public.help_suggestions (suggested_by, created_at);

-- Queue an alert. Same village + service within 72 hours reuses the earlier alert; at most 3 new alerts
-- per requester per day.
CREATE OR REPLACE FUNCTION public.queue_help_alert(_town text, _category text, _user uuid, _phone text, _source text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE town_ text := left(trim(coalesce(_town, '')), 80); category_ text := left(trim(coalesce(_category, '')), 40);
  key_ text; occupation_ text; existing uuid; phone_ text := nullif(public.mobile10(coalesce(_phone, '')), ''); new_id uuid;
BEGIN
  IF char_length(town_) < 2 OR char_length(category_) < 2 OR _source NOT IN ('app', 'whatsapp') THEN RETURN NULL; END IF;
  key_ := public.free_work_area_key(town_);
  occupation_ := public.service_occupation(category_);
  IF coalesce(key_, '') = '' OR coalesce(occupation_, '') = '' THEN RETURN NULL; END IF;
  IF phone_ IS NOT NULL AND phone_ !~ '^[6-9][0-9]{9}$' THEN phone_ := NULL; END IF;
  SELECT a.id INTO existing FROM public.community_help_alerts a
   WHERE a.area_key = key_ AND a.occupation = occupation_ AND a.created_at > now() - interval '72 hours'
   ORDER BY a.created_at DESC LIMIT 1;
  IF existing IS NOT NULL THEN RETURN existing; END IF;
  IF (SELECT count(*) FROM public.community_help_alerts a
       WHERE a.created_at > now() - interval '24 hours'
         AND ((_user IS NOT NULL AND a.requested_by = _user) OR (phone_ IS NOT NULL AND a.requester_phone = phone_))) >= 3 THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.community_help_alerts (town, area_key, category, occupation, requested_by, requester_phone, source)
  VALUES (town_, key_, category_, occupation_, _user, phone_, _source) RETURNING id INTO new_id;
  RETURN new_id;
END $function$;
REVOKE ALL ON FUNCTION public.queue_help_alert(text, text, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.queue_help_alert(text, text, uuid, text, text) TO service_role;

-- App trigger: a signed-in customer ringing the service bell queues an alert (never blocks the request).
CREATE OR REPLACE FUNCTION public.service_request_help_alert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  BEGIN
    PERFORM public.queue_help_alert(NEW.area, NEW.service, NEW.user_id,
      (SELECT p.phone FROM public.profiles p WHERE p.id = NEW.user_id), 'app');
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'help alert not queued: %', SQLERRM;
  END;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS service_request_help_alert ON public.service_requests;
CREATE TRIGGER service_request_help_alert AFTER INSERT ON public.service_requests
  FOR EACH ROW EXECUTE FUNCTION public.service_request_help_alert();

-- Next members to ask (09:00-20:00 IST): village members (WhatsApp registrations, profiles incl. subscribers,
-- service providers), at most 25 per alert, nobody asked in the last 72 hours, no opt-outs, not the requester.
CREATE OR REPLACE FUNCTION public.claim_help_alert_sends(_size integer DEFAULT 10)
RETURNS TABLE(alert_id uuid, phone text, town text, category text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE local_time time := (now() AT TIME ZONE 'Asia/Kolkata')::time; a record; room integer; taken integer;
BEGIN
  IF local_time < time '09:00' OR local_time >= time '20:00' THEN RETURN; END IF;
  -- One claimer at a time, so two alerts can never both message the same person inside 72 hours.
  PERFORM pg_advisory_xact_lock(hashtext('claim_help_alert_sends'));
  UPDATE public.community_help_alerts x SET processed_at = now()
   WHERE x.processed_at IS NULL AND x.created_at < now() - interval '2 days';
  SELECT * INTO a FROM public.community_help_alerts x WHERE x.processed_at IS NULL ORDER BY x.created_at LIMIT 1;
  IF a.id IS NULL THEN RETURN; END IF;
  room := least(greatest(1, least(_size, 20)), 25 - (SELECT count(*) FROM public.help_alert_log l WHERE l.alert_id = a.id));
  IF room <= 0 THEN UPDATE public.community_help_alerts x SET processed_at = now() WHERE x.id = a.id; RETURN; END IF;
  RETURN QUERY
  WITH candidates AS (
    SELECT w.phone AS p FROM public.whatsapp_onboarding w
     WHERE w.stage = 'registered' AND w.town IS NOT NULL AND public.free_work_area_key(w.town) = a.area_key
    UNION
    SELECT public.mobile10(pr.phone) FROM public.profiles pr
     WHERE pr.phone IS NOT NULL AND pr.location IS NOT NULL AND public.free_work_area_key(pr.location) = a.area_key
       AND public.account_allowed(pr.id)
    UNION
    SELECT public.mobile10(pr.phone) FROM public.service_profiles s JOIN public.profiles pr ON pr.id = s.user_id
     WHERE pr.phone IS NOT NULL AND public.free_work_area_key(s.town) = a.area_key AND public.account_allowed(s.user_id)
  ), eligible AS (
    SELECT c.p FROM candidates c
     WHERE c.p ~ '^[6-9][0-9]{9}$'
       AND c.p IS DISTINCT FROM a.requester_phone
       AND NOT EXISTS (SELECT 1 FROM public.whatsapp_opt_outs o WHERE public.mobile10(o.phone) = c.p)
       AND NOT EXISTS (SELECT 1 FROM public.help_alert_log l WHERE l.phone = c.p AND l.sent_at > now() - interval '72 hours')
     ORDER BY c.p LIMIT room
  ), inserted AS (
    INSERT INTO public.help_alert_log (alert_id, phone) SELECT a.id, e.p FROM eligible e
    ON CONFLICT DO NOTHING RETURNING help_alert_log.phone
  )
  SELECT a.id, i.phone, a.town, a.category FROM inserted i;
  GET DIAGNOSTICS taken = ROW_COUNT;
  IF taken < room THEN UPDATE public.community_help_alerts x SET processed_at = now() WHERE x.id = a.id; END IF;
END $function$;
REVOKE ALL ON FUNCTION public.claim_help_alert_sends(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_help_alert_sends(integer) TO service_role;

-- A member asked in the last 72 hours replied with numbers: new ones saved (max 10 new per member per day),
-- already-known ones counted. NULL when the member was not asked recently (normal referral flow then).
CREATE OR REPLACE FUNCTION public.save_help_suggestions(_member text, _phones text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE today_start timestamptz := ((now() AT TIME ZONE 'Asia/Kolkata')::date)::timestamp AT TIME ZONE 'Asia/Kolkata';
  a record; room integer; phone_ text; new_count integer := 0; duplicate_count integer := 0; limited integer := 0;
BEGIN
  IF _member !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'INVALID_MEMBER'; END IF;
  SELECT x.id, x.town, x.category INTO a FROM public.help_alert_log l JOIN public.community_help_alerts x ON x.id = l.alert_id
   WHERE l.phone = _member AND l.sent_at > now() - interval '72 hours' AND l.sent IS NOT FALSE
   ORDER BY l.sent_at DESC LIMIT 1;
  IF a.id IS NULL THEN RETURN NULL; END IF;
  room := greatest(0, 10 - (SELECT count(*) FROM public.help_suggestions h WHERE h.suggested_by = _member AND h.created_at >= today_start));
  FOR phone_ IN SELECT DISTINCT p FROM unnest(coalesce(_phones, '{}')) p WHERE p ~ '^[6-9][0-9]{9}$' AND p <> _member LIMIT 10 LOOP
    IF EXISTS (SELECT 1 FROM public.help_suggestions h WHERE h.phone = phone_)
       OR EXISTS (SELECT 1 FROM public.village_listings v WHERE v.phone = phone_)
       OR EXISTS (SELECT 1 FROM public.whatsapp_onboarding w WHERE w.phone = phone_)
       OR EXISTS (SELECT 1 FROM public.phone_verifications pv WHERE pv.phone = phone_)
       OR EXISTS (SELECT 1 FROM public.profiles pr WHERE public.mobile10(pr.phone) = phone_)
       OR EXISTS (SELECT 1 FROM public.whatsapp_opt_outs o WHERE public.mobile10(o.phone) = phone_) THEN
      duplicate_count := duplicate_count + 1;
    ELSIF room <= 0 THEN
      limited := limited + 1;
    ELSE
      INSERT INTO public.help_suggestions (phone, alert_id, town, category, suggested_by)
      VALUES (phone_, a.id, a.town, a.category, _member) ON CONFLICT DO NOTHING;
      IF FOUND THEN new_count := new_count + 1; room := room - 1; ELSE duplicate_count := duplicate_count + 1; END IF;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('new', new_count, 'duplicate', duplicate_count, 'limited', limited, 'town', a.town, 'category', a.category);
END $function$;
REVOKE ALL ON FUNCTION public.save_help_suggestions(text, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_help_suggestions(text, text[]) TO service_role;

-- Suggested numbers to ask for consent (daytime only), once each, skipping anyone who said NO.
CREATE OR REPLACE FUNCTION public.claim_help_consent_invites(_size integer DEFAULT 3)
RETURNS TABLE(phone text, town text, category text) LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE local_time time := (now() AT TIME ZONE 'Asia/Kolkata')::time;
BEGIN
  IF local_time < time '09:00' OR local_time >= time '20:00' THEN RETURN; END IF;
  RETURN QUERY
  WITH due AS (
    SELECT h.phone FROM public.help_suggestions h
     WHERE h.invited_at IS NULL AND h.status = 'pending'
       AND NOT EXISTS (SELECT 1 FROM public.whatsapp_opt_outs o WHERE public.mobile10(o.phone) = h.phone)
     ORDER BY h.created_at LIMIT greatest(1, least(_size, 5)) FOR UPDATE SKIP LOCKED
  )
  UPDATE public.help_suggestions h SET invited_at = now() FROM due WHERE h.phone = due.phone
  RETURNING h.phone, h.town, h.category;
END $function$;
REVOKE ALL ON FUNCTION public.claim_help_consent_invites(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_help_consent_invites(integer) TO service_role;

-- YES from an invited number: listed in that village's search (village_listings, consent = true).
-- Returns who asked for the service so they can be told; NULL when this number has no pending invitation.
CREATE OR REPLACE FUNCTION public.accept_help_suggestion(_phone text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE h record; requester text;
BEGIN
  SELECT * INTO h FROM public.help_suggestions s
   WHERE s.phone = _phone AND s.status = 'pending' AND s.invited_at IS NOT NULL FOR UPDATE;
  IF h.phone IS NULL THEN RETURN NULL; END IF;
  INSERT INTO public.village_listings (town, kind, category, name, phone, consent, active)
  VALUES (left(h.town, 80), 'service', left(h.category, 40), 'సర్వీస్ ప్రొవైడర్', h.phone, true, true)
  ON CONFLICT (town, kind, phone) DO NOTHING;
  UPDATE public.help_suggestions s SET status = 'accepted', answered_at = now() WHERE s.phone = h.phone;
  SELECT a.requester_phone INTO requester FROM public.community_help_alerts a WHERE a.id = h.alert_id;
  RETURN jsonb_build_object('town', h.town, 'category', h.category, 'requester_phone', requester);
END $function$;
REVOKE ALL ON FUNCTION public.accept_help_suggestion(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_help_suggestion(text) TO service_role;

-- WhatsApp "which service do you need?" question for menu 8 (need a service provider).
ALTER TABLE public.whatsapp_onboarding ADD COLUMN IF NOT EXISTS need_asked_at timestamptz;

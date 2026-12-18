-- 1. Every number that received the WhatsApp A-to-Z welcome guide, so nobody gets it twice. Server (service role) only.
CREATE TABLE IF NOT EXISTS public.whatsapp_welcome_sent (
  phone text PRIMARY KEY CHECK (phone ~ '^[6-9][0-9]{9}$'),
  source text NOT NULL CHECK (source IN ('signup', 'admin')),
  sent_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.whatsapp_welcome_sent ENABLE ROW LEVEL SECURITY;

-- 2. Admin "Telephone Directory Search": the saved directory numbers (and registered members) of one village/area,
--    optionally for one category, to select and message on WhatsApp.
CREATE OR REPLACE FUNCTION public.admin_directory_numbers(_town text, _category text DEFAULT NULL)
 RETURNS TABLE (name text, phone text, category text, source text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE key_ text := public.free_work_area_key(left(trim(coalesce(_town, '')), 80));
  cat text := lower(nullif(left(trim(coalesce(_category, '')), 40), ''));
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY' USING ERRCODE = '42501'; END IF;
  IF char_length(coalesce(key_, '')) < 2 THEN RETURN; END IF;
  RETURN QUERY
  WITH found AS (
    SELECT l.name, l.phone, l.category, 'directory'::text AS source, 1 AS rank
    FROM public.village_listings l
    WHERE l.active AND public.free_work_area_key(l.town) = key_
      AND (cat IS NULL OR strpos(lower(l.category || ' ' || coalesce(l.vehicle_type, '')), cat) > 0)
    UNION ALL
    SELECT coalesce(nullif(trim(s.display_name), ''), nullif(trim(pr.full_name), ''), 'Member'), right(regexp_replace(pr.phone, '\D', '', 'g'), 10),
      coalesce(nullif(s.category, ''), s.service), 'member', 2
    FROM public.service_profiles s JOIN public.profiles pr ON pr.id = s.user_id
    WHERE s.published AND public.free_work_area_key(s.town) = key_
      AND (cat IS NULL OR strpos(lower(coalesce(s.category, '') || ' ' || coalesce(s.service, '')), cat) > 0)
    UNION ALL
    SELECT coalesce(nullif(trim(pr.full_name), ''), 'Member'), right(regexp_replace(pr.phone, '\D', '', 'g'), 10), NULL, 'member', 3
    FROM public.profiles pr
    WHERE cat IS NULL AND public.free_work_area_key(pr.location) = key_
  )
  SELECT DISTINCT ON (f.phone) f.name, f.phone, f.category, f.source
  FROM found f
  WHERE f.phone ~ '^[6-9][0-9]{9}$'
  ORDER BY f.phone, f.rank
  LIMIT 500;
END $function$;
REVOKE EXECUTE ON FUNCTION public.admin_directory_numbers(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_directory_numbers(text, text) TO authenticated;

-- 3. Privacy: community requests never show the admin's name. Members' requests show only the name, never a number.
CREATE OR REPLACE FUNCTION public.community_display_name(_user uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN public.has_role(_user, 'admin')
      OR right(regexp_replace(coalesce(pr.phone, ''), '\D', '', 'g'), 10) = '7032436036'
      OR EXISTS (SELECT 1 FROM public.phone_verifications v WHERE v.user_id = _user AND v.verified_at IS NOT NULL AND right(v.phone, 10) = '7032436036')
    THEN 'ఒక గాయత్రి వన్ సభ్యుడు'
    ELSE coalesce(nullif(left(trim(regexp_replace(pr.full_name, '[0-9+]{6,}', '', 'g')), 60), ''), 'ఒక సభ్యుడు')
  END
  FROM (SELECT _user AS id) u LEFT JOIN public.profiles pr ON pr.id = u.id
$function$;
REVOKE EXECUTE ON FUNCTION public.community_display_name(uuid) FROM PUBLIC, anon, authenticated;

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
  requester_name := public.community_display_name(_me);
  INSERT INTO public.community_asks (requester, town, area_key, kind, category)
  VALUES (_me, left(_town, 80), key_, _kind, left(_category, 40)) RETURNING id INTO ask;

  WITH audience AS (
    SELECT pr.id FROM public.profiles pr WHERE public.free_work_area_key(pr.location) = key_
    UNION SELECT s.user_id FROM public.service_profiles s WHERE s.published AND public.free_work_area_key(s.town) = key_
    UNION SELECT e.user_id FROM public.free_work_entries e WHERE public.free_work_area_key(e.area) = key_
    UNION SELECT r.user_id FROM public.user_roles r WHERE r.role = 'admin'
  ), picked AS (
    SELECT a.id FROM audience a
    WHERE a.id IS NOT NULL AND a.id <> _me AND public.account_allowed(a.id)
      AND NOT EXISTS (SELECT 1 FROM public.community_notice_mutes m WHERE m.user_id = a.id)
    LIMIT 300
  )
  INSERT INTO public.notifications (user_id, message, community_ask)
  SELECT p.id, public.community_ask_message(left(_town, 80), requester_name, left(_category, 40)), ask FROM picked p;
  GET DIAGNOSTICS sent = ROW_COUNT;
  UPDATE public.community_asks SET notified = sent WHERE id = ask;
  INSERT INTO public.notifications (user_id, message, community_ready) VALUES (_me, public.community_asked_message(left(_category, 40), sent), ask);
  RETURN jsonb_build_object('ask', ask, 'notified', sent, 'existing', false);
END $function$;
REVOKE EXECUTE ON FUNCTION public.start_community_ask(uuid, text, text, text) FROM PUBLIC, anon, authenticated;

-- Requests already sent are rewritten with the same privacy rule.
UPDATE public.notifications n
SET message = public.community_ask_message(a.town, public.community_display_name(a.requester), a.category)
FROM public.community_asks a
WHERE n.community_ask = a.id;

-- 1. "ఇదిగో మీరు అడిగిన … నంబర్స్": 3 real directory numbers per area + category.
--    Paid members see them at once; free members see them after sharing the poster (recorded per scope).
--    The caller's own number and everyone who rang the caller's service bell are never listed.
-- 3. Messages to an admin asking for politicians' / officials' numbers or illegal things are refused.
-- 4. A number the admin saves from chat goes into the directory once and notifies everyone who asked/rang for it.

CREATE OR REPLACE FUNCTION public.wrong_question_text(_body text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT coalesce(_body, '') ~ '(ముఖ్యమంత్రి|ప్రధానమంత్రి|ప్రధాన మంత్రి|మంత్రి|ఎమ్మెల్యే|ఎంపీ|కలెక్టర్|ఉగ్రవా|టెర్రరిస్ట్|బాంబ్|బాంబు|పేలుడు)'
    OR lower(coalesce(_body, '')) ~ '\m(cm|pm|minister|ministers|mla|mlas|mp|mps|ias|ips|collector|terrorist|terrorists|terrorism|bomb|bombs|blast|blasts)\M'
$function$;

CREATE OR REPLACE FUNCTION public.guard_wrong_question()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.sender_id IS DISTINCT FROM NEW.receiver_id
    AND public.has_role(NEW.receiver_id, 'admin') AND NOT public.has_role(NEW.sender_id, 'admin')
    AND public.wrong_question_text(NEW.body) THEN
    RAISE EXCEPTION 'WRONG_QUESTION' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS a1_wrong_question_guard ON public.messages;
CREATE TRIGGER a1_wrong_question_guard BEFORE INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.guard_wrong_question();

-- Loose category match used across the directory (Telugu label, English label or the normalised key).
CREATE OR REPLACE FUNCTION public.service_category_matches(_listing text, _wanted text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT nullif(trim(coalesce(_wanted, '')), '') IS NULL
    OR strpos(lower(coalesce(_listing, '')), lower(trim(_wanted))) > 0
    OR strpos(lower(trim(_wanted)), lower(nullif(trim(coalesce(_listing, '')), ''))) > 0
    OR public.free_work_category(_listing) = public.free_work_category(_wanted)
$function$;

-- People who rang the caller's service bell ("నా సర్వీస్ కోసం గంట కొట్టిన వాళ్ళు").
CREATE OR REPLACE FUNCTION public.my_service_ringer_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT DISTINCT c.other_id FROM public.my_incoming_bell_contacts('service-providers') c
  WHERE auth.uid() IS NOT NULL AND c.other_id IS NOT NULL
$function$;
REVOKE ALL ON FUNCTION public.my_service_ringer_ids() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.requested_numbers_unlocked(_me uuid, _town text, _category text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT _me IS NOT NULL AND (public.has_paid_bell(_me) OR EXISTS (
    SELECT 1 FROM public.contact_reveal_state s
    WHERE s.user_id = _me AND s.shared_at IS NOT NULL
      AND s.scope = public.contact_scope(left(trim(regexp_replace(coalesce(_town, ''), '[\s/]+$', '')), 80), 'service',
        nullif(left(trim(coalesce(_category, '')), 40), ''), NULL)))
$function$;
REVOKE ALL ON FUNCTION public.requested_numbers_unlocked(uuid, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.requested_service_numbers(_area text, _category text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE me uuid := auth.uid();
  town_ text := left(trim(regexp_replace(coalesce(_area, ''), '[\s/]+$', '')), 80);
  cat text := nullif(left(trim(coalesce(_category, '')), 40), '');
  any_area boolean; paid boolean; open_ boolean; mine text; picked jsonb; n integer;
BEGIN
  IF me IS NOT NULL AND NOT public.account_allowed(me) THEN RAISE EXCEPTION 'ACCOUNT_REQUIRED'; END IF;
  any_area := char_length(town_) < 2 OR lower(town_) = 'all';
  paid := me IS NOT NULL AND public.has_paid_bell(me);
  open_ := paid OR public.requested_numbers_unlocked(me, town_, cat);
  SELECT public.mobile10(phone) INTO mine FROM public.profiles WHERE id = me;

  WITH ringers AS (
    SELECT r AS id FROM public.my_service_ringer_ids() r
  ), blocked_phones AS (
    SELECT public.mobile10(p.phone) AS m FROM public.profiles p JOIN ringers r ON r.id = p.id
    UNION SELECT mine
  ), pool AS (
    SELECT DISTINCT ON (public.mobile10(l.phone)) l.id, l.name, l.category, l.town, public.mobile10(l.phone) AS m
    FROM public.village_listings l
    WHERE l.active AND l.kind = 'service' AND public.mobile10(l.phone) ~ '^[6-9][0-9]{9}$'
      AND (any_area OR public.free_work_area_key(l.town) = public.free_work_area_key(town_))
      AND public.service_category_matches(l.category, cat)
      AND (me IS NULL OR l.claimed_by IS DISTINCT FROM me)
      AND (l.claimed_by IS NULL OR l.claimed_by NOT IN (SELECT id FROM ringers))
      AND public.mobile10(l.phone) NOT IN (SELECT m FROM blocked_phones WHERE m IS NOT NULL)
    ORDER BY public.mobile10(l.phone), l.created_at
  ), top3 AS (
    SELECT * FROM pool ORDER BY md5(id::text || coalesce(me::text, 'guest') || current_date::text) LIMIT 3
  )
  SELECT (SELECT count(*) FROM top3),
    coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'source', 'listing', 'label', t.category,
      'name', CASE WHEN open_ THEN t.name END, 'phone', CASE WHEN open_ THEN t.m END)), '[]'::jsonb)
  INTO n, picked FROM top3 t;

  RETURN jsonb_build_object('contacts', picked, 'total', n, 'paid', paid, 'unlocked', open_, 'signed_in', me IS NOT NULL);
END $function$;
REVOKE ALL ON FUNCTION public.requested_service_numbers(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.requested_service_numbers(text, text) TO anon, authenticated, service_role;

-- The member list under the box follows the same rules: no own / ringer rows, top 3 open only once unlocked.
CREATE OR REPLACE FUNCTION public.list_service_priority(_area text, _category text DEFAULT ''::text)
 RETURNS TABLE(id text, source text, category text, area text, priority integer, shown boolean, name text, phone text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE me uuid := auth.uid(); open_ boolean;
BEGIN
  IF me IS NOT NULL AND NOT public.account_allowed(me) THEN RAISE EXCEPTION 'ACCOUNT_REQUIRED'; END IF;
  open_ := public.requested_numbers_unlocked(me, coalesce(nullif(trim(coalesce(_area, '')), ''), 'all'), _category);
  RETURN QUERY
  WITH ringers AS (
    SELECT r AS rid FROM public.my_service_ringer_ids() r
  ), base AS (
    SELECT w.id, w.source, w.category, w.area,
      CASE WHEN w.source = 'provider' THEN w.id::uuid
        WHEN w.source = 'entry' THEN (SELECT e.user_id FROM public.free_work_entries e WHERE e.id = w.id::uuid)
        WHEN w.source = 'post' THEN (SELECT p.user_id FROM public.posts p WHERE p.id = w.id::uuid) END AS owner
    FROM public.list_free_work('service-providers', left(coalesce(_area, ''), 80), left(coalesce(_category, ''), 80)) w
  ), kept AS (
    SELECT b.* FROM base b
    WHERE (me IS NULL OR b.owner IS DISTINCT FROM me) AND (b.owner IS NULL OR b.owner NOT IN (SELECT rid FROM ringers))
  ), ranked AS (
    SELECT k.*, public.free_work_category(k.category) AS cat_key,
      coalesce(public.service_priority_position(k.owner, k.area), 0) AS pos,
      pr.full_name, public.mobile10(pr.phone) AS mobile,
      (pr.id IS NOT NULL AND NOT coalesce(pr.hide_phone, false) AND NOT coalesce(pr.hide_name, false)
        AND public.mobile10(pr.phone) ~ '^[6-9][0-9]{9}$' AND char_length(trim(coalesce(pr.full_name, ''))) >= 2) AS eligible
    FROM kept k LEFT JOIN public.profiles pr ON pr.id = k.owner
  ), one_per_person AS (
    SELECT r.*, row_number() OVER (PARTITION BY r.cat_key, r.owner ORDER BY (r.pos = 0), r.pos, r.id) AS dup
    FROM ranked r
  ), numbered AS (
    SELECT o.*, CASE WHEN o.eligible AND o.dup = 1
      THEN row_number() OVER (PARTITION BY o.cat_key, (o.eligible AND o.dup = 1) ORDER BY (o.pos = 0), o.pos, o.id) END AS slot
    FROM one_per_person o
  )
  SELECT n.id, n.source, n.category, n.area, n.pos,
    coalesce(open_ AND n.slot <= 3, false),
    CASE WHEN open_ AND n.slot <= 3 THEN left(trim(n.full_name), 80) END,
    CASE WHEN open_ AND n.slot <= 3 THEN n.mobile END
  FROM numbered n
  ORDER BY coalesce(n.slot <= 3, false) DESC, n.slot NULLS LAST, (n.pos = 0), n.pos, n.id;
END $function$;

-- Everyone who asked for (community ask) or rang a service bell for this area + category in the last 30 days.
CREATE OR REPLACE FUNCTION public.notify_number_askers(_town text, _category text, _exclude uuid DEFAULT NULL)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE key_ text := public.free_work_area_key(_town); sent integer := 0; cat text := left(trim(coalesce(_category, '')), 40);
BEGIN
  IF char_length(coalesce(key_, '')) < 2 OR char_length(cat) < 2 THEN RETURN 0; END IF;
  -- Bell ringers without an ask get one, so their notice travels the "numbers ready" (community_ready) path,
  -- which the notification guards deliver to free members too. No area-wide alert is sent for these asks.
  INSERT INTO public.community_asks (requester, town, area_key, kind, category, notified)
  SELECT DISTINCT i.user_id, left(trim(_town), 80), key_, 'service', cat, 0
  FROM public.free_work_interests i
  WHERE i.section IN ('service-providers', 'service-wanted') AND i.created_at > now() - interval '30 days'
    AND public.free_work_area_key(i.area) = key_ AND public.service_category_matches(i.category, cat)
    AND i.user_id IS DISTINCT FROM _exclude AND public.account_allowed(i.user_id)
    AND NOT EXISTS (SELECT 1 FROM public.community_asks a WHERE a.requester = i.user_id AND a.area_key = key_ AND a.kind = 'service'
      AND a.created_at > now() - interval '30 days' AND public.service_category_matches(a.category, cat));

  WITH latest AS (
    SELECT DISTINCT ON (a.requester) a.requester AS uid, a.id AS ask
    FROM public.community_asks a
    WHERE a.area_key = key_ AND a.kind = 'service' AND a.created_at > now() - interval '30 days' AND public.service_category_matches(a.category, cat)
      AND a.requester IS DISTINCT FROM _exclude AND public.account_allowed(a.requester)
    ORDER BY a.requester, a.created_at DESC
  ), picked AS (SELECT * FROM latest LIMIT 500)
  INSERT INTO public.notifications (user_id, message, community_ready)
  SELECT p.uid, format('మీరు అడిగిన %s నంబర్ %s లో ఇప్పుడు గాయత్రి వన్ లో ఉంది. "ఈ ప్రాంతంలో సేవలు" లో చూడండి.', cat, left(trim(_town), 80)), p.ask
  FROM picked p;
  GET DIAGNOSTICS sent = ROW_COUNT;
  RETURN sent;
END $function$;
REVOKE ALL ON FUNCTION public.notify_number_askers(text, text, uuid) FROM PUBLIC, anon, authenticated;

-- Admin, from a member's chat: save one asked-for number into the directory and tell everyone who asked.
CREATE OR REPLACE FUNCTION public.admin_save_asked_number(_name text, _phone text, _town text, _category text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_me uuid := auth.uid(); v_town text := nullif(trim(regexp_replace(coalesce(_town, ''), '\s+', ' ', 'g')), '');
  v_cat text := nullif(left(trim(coalesce(_category, '')), 40), ''); v_name text := left(nullif(trim(regexp_replace(coalesce(_name, ''), '\s+', ' ', 'g')), ''), 60);
  v_phone text := public.mobile10(_phone); v_saved int := 0; v_notified int := 0;
BEGIN
  IF v_me IS NULL OR NOT public.has_role(v_me, 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY' USING ERRCODE = '42501'; END IF;
  IF v_town IS NULL OR char_length(v_town) < 2 OR char_length(v_town) > 80 THEN RAISE EXCEPTION 'VILLAGE_REQUIRED' USING ERRCODE = '22023'; END IF;
  IF v_cat IS NULL OR char_length(v_cat) < 2 THEN RAISE EXCEPTION 'PROFESSION_REQUIRED' USING ERRCODE = '22023'; END IF;
  IF coalesce(v_phone, '') !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'INVALID_PHONE' USING ERRCODE = '22023'; END IF;
  IF public.wrong_question_text(v_cat) OR public.wrong_question_text(v_name) THEN RAISE EXCEPTION 'WRONG_QUESTION' USING ERRCODE = '22023'; END IF;

  WITH inserted AS (
    INSERT INTO public.village_listings (town, kind, category, name, phone, consent, active, created_by, contact_category, source, claimed_by, claimed_at)
    SELECT v_town, 'service', v_cat, CASE WHEN char_length(coalesce(v_name, '')) >= 2 THEN v_name ELSE 'Service Provider' END, v_phone,
      true, true, v_me, 'service_providers', 'admin', pv.user_id, CASE WHEN pv.user_id IS NOT NULL THEN now() END
    FROM (SELECT 1) x LEFT JOIN public.phone_verifications pv ON pv.phone = v_phone
    ON CONFLICT (town, kind, phone) DO NOTHING RETURNING 1
  ) SELECT count(*) INTO v_saved FROM inserted;

  IF v_saved = 0 THEN
    UPDATE public.village_listings SET active = true WHERE town = v_town AND kind = 'service' AND phone = v_phone AND NOT active;
  END IF;
  v_notified := public.notify_number_askers(v_town, v_cat, v_me);
  RETURN jsonb_build_object('saved', v_saved > 0, 'duplicate', v_saved = 0, 'notified', v_notified);
END $function$;
REVOKE ALL ON FUNCTION public.admin_save_asked_number(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_asked_number(text, text, text, text) TO authenticated;

-- Village Bulk Add also tells everyone who asked for that service in that village.
CREATE OR REPLACE FUNCTION public.admin_save_directory_contacts(_rows jsonb, _town text, _district text, _category text, _profession text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_me uuid := auth.uid(); v_town text := nullif(trim(regexp_replace(coalesce(_town, ''), '\s+', ' ', 'g')), '');
  v_district text := nullif(left(trim(coalesce(_district, '')), 80), ''); v_profession text := nullif(left(trim(coalesce(_profession, '')), 40), '');
  v_kind text := public.directory_kind(_category); v_total int := 0; v_saved int := 0; v_valid int := 0;
BEGIN
  IF v_me IS NULL OR NOT public.has_role(v_me, 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY' USING ERRCODE = '42501'; END IF;
  IF jsonb_typeof(_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'INVALID_ROWS' USING ERRCODE = '22023'; END IF;
  v_total := jsonb_array_length(_rows);
  IF v_total > 5000 THEN RAISE EXCEPTION 'TOO_MANY_NUMBERS' USING ERRCODE = '22023'; END IF;
  IF v_town IS NULL OR char_length(v_town) < 2 OR char_length(v_town) > 80 THEN RAISE EXCEPTION 'VILLAGE_REQUIRED' USING ERRCODE = '22023'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.contact_categories c WHERE c.key = _category) THEN RAISE EXCEPTION 'INVALID_CATEGORY' USING ERRCODE = '22023'; END IF;
  IF v_profession IS NULL OR char_length(v_profession) < 2 THEN RAISE EXCEPTION 'PROFESSION_REQUIRED' USING ERRCODE = '22023'; END IF;
  SELECT count(*) INTO v_valid FROM jsonb_array_elements(_rows) r WHERE public.mobile10(r->>'phone') ~ '^[6-9][0-9]{9}$';

  WITH input AS (
    SELECT DISTINCT ON (x.m) x.m AS mobile, left(nullif(trim(regexp_replace(coalesce(r->>'name', ''), '\s+', ' ', 'g')), ''), 60) AS given_name
    FROM jsonb_array_elements(_rows) r, LATERAL (SELECT public.mobile10(r->>'phone') AS m) x
    WHERE x.m ~ '^[6-9][0-9]{9}$'
  ), inserted AS (
    INSERT INTO public.village_listings (town, district, kind, category, vehicle_type, name, phone, consent, active, created_by, contact_category, source, claimed_by, claimed_at)
    SELECT v_town, v_district, v_kind, v_profession, CASE WHEN v_kind = 'vehicle' THEN v_profession END,
      CASE WHEN char_length(coalesce(i.given_name, '')) >= 2 THEN i.given_name ELSE 'Driver / Member' END, i.mobile, true, true, v_me, _category, 'admin',
      pv.user_id, CASE WHEN pv.user_id IS NOT NULL THEN now() END
    FROM input i LEFT JOIN public.phone_verifications pv ON pv.phone = i.mobile
    ON CONFLICT (town, kind, phone) DO NOTHING RETURNING 1
  ) SELECT count(*) INTO v_saved FROM inserted;

  IF v_saved > 0 AND v_kind = 'service' THEN PERFORM public.notify_number_askers(v_town, v_profession, v_me); END IF;
  RETURN jsonb_build_object('saved', v_saved, 'duplicates', v_valid - v_saved, 'invalid', v_total - v_valid);
END $function$;

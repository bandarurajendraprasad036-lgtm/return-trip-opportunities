-- 1. Admin switch "Show 3 Numbers to Free Users" (app_settings `service_numbers_config`, default off).
-- 2. People who only rang the service bell (no published service profile) and the viewer's own number are never
--    shown as service providers; the 3 requested numbers fill up from the same district before other towns.
-- 3. Admin can delete selected bells or every bell from the "గంట కొట్టిన వారు" list.

CREATE OR REPLACE FUNCTION public.service_numbers_free_open()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE raw text;
BEGIN
  SELECT s.value INTO raw FROM public.app_settings s WHERE s.key = 'service_numbers_config';
  RETURN coalesce((raw::jsonb ->> 'free_users_see_numbers')::boolean, false);
EXCEPTION WHEN others THEN
  RETURN false;
END $function$;

-- Rang the "service providers" bell (they want a plumber etc.) but never published a service profile of their own.
CREATE OR REPLACE FUNCTION public.service_seeker_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT DISTINCT f.user_id FROM public.free_work_interests f
  WHERE f.section = 'service-providers' AND f.user_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.service_profiles s WHERE s.user_id = f.user_id AND s.published)
$function$;
REVOKE ALL ON FUNCTION public.service_seeker_ids() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.requested_numbers_unlocked(_me uuid, _town text, _category text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT public.service_numbers_free_open() OR (_me IS NOT NULL AND (public.has_paid_bell(_me) OR EXISTS (
    SELECT 1 FROM public.contact_reveal_state s
    WHERE s.user_id = _me AND s.shared_at IS NOT NULL
      AND s.scope = public.contact_scope(left(trim(regexp_replace(coalesce(_town, ''), '[\s/]+$', '')), 80), 'service',
        nullif(left(trim(coalesce(_category, '')), 40), ''), NULL))))
$function$;

CREATE OR REPLACE FUNCTION public.requested_service_numbers(_area text, _category text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE me uuid := auth.uid();
  town_ text := left(trim(regexp_replace(coalesce(_area, ''), '[\s/]+$', '')), 80);
  cat text := nullif(left(trim(coalesce(_category, '')), 40), '');
  area_key_ text; district_ text; paid boolean; open_ boolean; mine text; picked jsonb; n integer;
BEGIN
  IF me IS NOT NULL AND NOT public.account_allowed(me) THEN RAISE EXCEPTION 'ACCOUNT_REQUIRED'; END IF;
  area_key_ := CASE WHEN char_length(town_) < 2 OR lower(town_) = 'all' THEN NULL ELSE public.free_work_area_key(town_) END;
  paid := me IS NOT NULL AND public.has_paid_bell(me);
  open_ := paid OR public.requested_numbers_unlocked(me, town_, cat);
  SELECT public.mobile10(phone) INTO mine FROM public.profiles WHERE id = me;
  IF area_key_ IS NOT NULL THEN
    SELECT lower(trim(l.district)) INTO district_ FROM public.village_listings l
    WHERE nullif(trim(l.district), '') IS NOT NULL AND public.free_work_area_key(l.town) = area_key_ LIMIT 1;
  END IF;

  WITH ringers AS (
    SELECT r AS id FROM public.my_service_ringer_ids() r
    UNION SELECT s FROM public.service_seeker_ids() s
  ), blocked AS (
    SELECT public.mobile10(p.phone) AS m FROM public.profiles p JOIN ringers r ON r.id = p.id
    UNION SELECT mine
  ), candidates AS (
    SELECT l.id::text AS id, 1 AS rank_source, l.name, l.category AS label, l.town, lower(trim(l.district)) AS district,
      public.mobile10(l.phone) AS m, l.claimed_by AS owner
    FROM public.village_listings l
    WHERE l.active AND l.kind = 'service' AND public.service_category_matches(l.category, cat)
    UNION ALL
    SELECT s.user_id::text, 2, coalesce(nullif(trim(s.display_name), ''), nullif(trim(pr.full_name), ''), 'Service Provider'),
      coalesce(nullif(s.category, ''), s.service), s.town, NULL, public.mobile10(pr.phone), s.user_id
    FROM public.service_profiles s JOIN public.profiles pr ON pr.id = s.user_id
    WHERE s.published AND public.account_allowed(s.user_id) AND NOT coalesce(pr.hide_phone, false)
      AND public.service_category_matches(coalesce(nullif(s.category, ''), s.service), cat)
    UNION ALL
    SELECT e.id::text, 3, coalesce(nullif(trim(pr.full_name), ''), 'Service Provider'), e.category, e.area, NULL, public.mobile10(pr.phone), e.user_id
    FROM public.free_work_entries e JOIN public.profiles pr ON pr.id = e.user_id
    WHERE e.section = 'service-providers' AND e.created_at + interval '30 days' > now() AND public.account_allowed(e.user_id)
      AND NOT coalesce(pr.hide_phone, false) AND public.service_category_matches(e.category, cat)
    UNION ALL
    SELECT c.id::text, 4, 'Service Provider', c.service, c.town, NULL, public.mobile10(c.mobile), NULL::uuid
    FROM public.provider_contacts c
    WHERE c.consent_confirmed AND public.service_category_matches(c.service, cat)
    UNION ALL
    SELECT md5(sc.phone), 5, 'Service Provider', sc.category, '', NULL, public.mobile10(sc.phone), NULL::uuid
    FROM public.saved_contacts sc
    WHERE public.service_category_matches(sc.category, cat)
  ), clean AS (
    SELECT DISTINCT ON (c.m) c.*,
      (area_key_ IS NOT NULL AND public.free_work_area_key(c.town) = area_key_) AS local,
      (district_ IS NOT NULL AND c.district = district_) AS near
    FROM candidates c
    WHERE c.m ~ '^[6-9][0-9]{9}$'
      AND c.m NOT IN (SELECT b.m FROM blocked b WHERE b.m IS NOT NULL)
      AND (c.owner IS NULL OR (c.owner IS DISTINCT FROM me AND c.owner NOT IN (SELECT r.id FROM ringers r)))
    ORDER BY c.m, (area_key_ IS NOT NULL AND public.free_work_area_key(c.town) = area_key_) DESC, c.rank_source
  ), top3 AS (
    SELECT * FROM clean
    ORDER BY local DESC, near DESC, md5(id || coalesce(me::text, 'guest') || current_date::text)
    LIMIT 3
  )
  SELECT (SELECT count(*) FROM top3),
    coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'source', 'listing',
      'label', concat_ws(' · ', nullif(trim(t.label), ''), nullif(trim(t.town), '')),
      'name', CASE WHEN open_ THEN t.name END, 'phone', CASE WHEN open_ THEN t.m END) ORDER BY t.local DESC, t.near DESC), '[]'::jsonb)
  INTO n, picked FROM top3 t;

  RETURN jsonb_build_object('contacts', picked, 'total', n, 'paid', paid, 'unlocked', open_, 'signed_in', me IS NOT NULL);
END $function$;

CREATE OR REPLACE FUNCTION public.list_service_priority(_area text, _category text DEFAULT ''::text)
 RETURNS TABLE(id text, source text, category text, area text, priority integer, shown boolean, name text, phone text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE me uuid := auth.uid(); open_ boolean; mine text;
BEGIN
  IF me IS NOT NULL AND NOT public.account_allowed(me) THEN RAISE EXCEPTION 'ACCOUNT_REQUIRED'; END IF;
  open_ := public.requested_numbers_unlocked(me, coalesce(nullif(trim(coalesce(_area, '')), ''), 'all'), _category);
  SELECT public.mobile10(p.phone) INTO mine FROM public.profiles p WHERE p.id = me;
  RETURN QUERY
  WITH ringers AS (
    SELECT r AS rid FROM public.my_service_ringer_ids() r
    UNION SELECT s FROM public.service_seeker_ids() s
  ), base AS (
    SELECT w.id, w.source, w.category, w.area,
      CASE WHEN w.source = 'provider' THEN w.id::uuid
        WHEN w.source = 'entry' THEN (SELECT e.user_id FROM public.free_work_entries e WHERE e.id = w.id::uuid)
        WHEN w.source = 'post' THEN (SELECT p.user_id FROM public.posts p WHERE p.id = w.id::uuid) END AS owner
    FROM public.list_free_work('service-providers', left(coalesce(_area, ''), 80), left(coalesce(_category, ''), 80)) w
  ), kept AS (
    SELECT b.* FROM base b
    WHERE (me IS NULL OR b.owner IS DISTINCT FROM me) AND (b.owner IS NULL OR b.owner NOT IN (SELECT rid FROM ringers))
      AND NOT EXISTS (SELECT 1 FROM public.profiles op WHERE op.id = b.owner AND mine IS NOT NULL AND public.mobile10(op.phone) = mine)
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

-- Admin: delete chosen bells ([{kind: 'post'|'vehicle'|'work', id}]) from the "గంట కొట్టిన వారు" list.
CREATE OR REPLACE FUNCTION public.admin_delete_bells(_items jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE removed integer := 0; c integer; post_ids uuid[]; vehicle_ids uuid[]; work_ids uuid[];
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  IF _items IS NULL OR jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) > 500 THEN RAISE EXCEPTION 'INVALID_ITEMS'; END IF;
  SELECT array_agg((x ->> 'id')::uuid) FILTER (WHERE x ->> 'kind' = 'post'),
         array_agg((x ->> 'id')::uuid) FILTER (WHERE x ->> 'kind' = 'vehicle'),
         array_agg((x ->> 'id')::uuid) FILTER (WHERE x ->> 'kind' = 'work')
    INTO post_ids, vehicle_ids, work_ids
  FROM jsonb_array_elements(_items) x
  WHERE jsonb_typeof(x) = 'object' AND x ->> 'id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

  DELETE FROM public.post_bell_interests WHERE id = ANY(coalesce(post_ids, '{}')); GET DIAGNOSTICS c = ROW_COUNT; removed := removed + c;
  DELETE FROM public.vehicle_demand_chat_pairs WHERE demand_id = ANY(coalesce(vehicle_ids, '{}'));
  DELETE FROM public.vehicle_bell_demands WHERE id = ANY(coalesce(vehicle_ids, '{}')); GET DIAGNOSTICS c = ROW_COUNT; removed := removed + c;
  DELETE FROM public.free_work_interests WHERE id = ANY(coalesce(work_ids, '{}')); GET DIAGNOSTICS c = ROW_COUNT; removed := removed + c;
  RETURN removed;
END $function$;

-- Admin: clear the whole "గంట కొట్టిన వారు" list.
CREATE OR REPLACE FUNCTION public.admin_delete_all_bells()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE removed integer := 0; c integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  DELETE FROM public.post_bell_interests WHERE true; GET DIAGNOSTICS c = ROW_COUNT; removed := removed + c;
  DELETE FROM public.vehicle_demand_chat_pairs WHERE true;
  DELETE FROM public.vehicle_bell_demands WHERE true; GET DIAGNOSTICS c = ROW_COUNT; removed := removed + c;
  DELETE FROM public.free_work_interests WHERE true; GET DIAGNOSTICS c = ROW_COUNT; removed := removed + c;
  RETURN removed;
END $function$;

REVOKE ALL ON FUNCTION public.admin_delete_bells(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_delete_all_bells() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_bells(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_all_bells() TO authenticated;

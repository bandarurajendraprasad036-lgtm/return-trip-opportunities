-- "ఇదిగో మీరు అడిగిన … నంబర్స్" always tries to show 3 real numbers:
-- the chosen town first, then any town, from every table that stores provider numbers
-- (village directory / bulk + .vcf uploads, member service profiles, service entries, provider contact uploads, saved contacts).
-- The caller's own number and everyone who rang the caller's service bell stay excluded.

CREATE OR REPLACE FUNCTION public.requested_service_numbers(_area text, _category text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE me uuid := auth.uid();
  town_ text := left(trim(regexp_replace(coalesce(_area, ''), '[\s/]+$', '')), 80);
  cat text := nullif(left(trim(coalesce(_category, '')), 40), '');
  area_key_ text; paid boolean; open_ boolean; mine text; picked jsonb; n integer;
BEGIN
  IF me IS NOT NULL AND NOT public.account_allowed(me) THEN RAISE EXCEPTION 'ACCOUNT_REQUIRED'; END IF;
  area_key_ := CASE WHEN char_length(town_) < 2 OR lower(town_) = 'all' THEN NULL ELSE public.free_work_area_key(town_) END;
  paid := me IS NOT NULL AND public.has_paid_bell(me);
  open_ := paid OR public.requested_numbers_unlocked(me, town_, cat);
  SELECT public.mobile10(phone) INTO mine FROM public.profiles WHERE id = me;

  WITH ringers AS (
    SELECT r AS id FROM public.my_service_ringer_ids() r
  ), blocked AS (
    SELECT public.mobile10(p.phone) AS m FROM public.profiles p JOIN ringers r ON r.id = p.id
    UNION SELECT mine
  ), candidates AS (
    SELECT l.id::text AS id, 1 AS rank_source, l.name, l.category AS label, l.town, public.mobile10(l.phone) AS m, l.claimed_by AS owner
    FROM public.village_listings l
    WHERE l.active AND l.kind = 'service' AND public.service_category_matches(l.category, cat)
    UNION ALL
    SELECT s.user_id::text, 2, coalesce(nullif(trim(s.display_name), ''), nullif(trim(pr.full_name), ''), 'Service Provider'),
      coalesce(nullif(s.category, ''), s.service), s.town, public.mobile10(pr.phone), s.user_id
    FROM public.service_profiles s JOIN public.profiles pr ON pr.id = s.user_id
    WHERE s.published AND public.account_allowed(s.user_id) AND NOT coalesce(pr.hide_phone, false)
      AND public.service_category_matches(coalesce(nullif(s.category, ''), s.service), cat)
    UNION ALL
    SELECT e.id::text, 3, coalesce(nullif(trim(pr.full_name), ''), 'Service Provider'), e.category, e.area, public.mobile10(pr.phone), e.user_id
    FROM public.free_work_entries e JOIN public.profiles pr ON pr.id = e.user_id
    WHERE e.section = 'service-providers' AND e.created_at + interval '30 days' > now() AND public.account_allowed(e.user_id)
      AND NOT coalesce(pr.hide_phone, false) AND public.service_category_matches(e.category, cat)
    UNION ALL
    SELECT c.id::text, 4, 'Service Provider', c.service, c.town, public.mobile10(c.mobile), NULL::uuid
    FROM public.provider_contacts c
    WHERE c.consent_confirmed AND public.service_category_matches(c.service, cat)
    UNION ALL
    SELECT md5(sc.phone), 5, 'Service Provider', sc.category, '', public.mobile10(sc.phone), NULL::uuid
    FROM public.saved_contacts sc
    WHERE public.service_category_matches(sc.category, cat)
  ), clean AS (
    SELECT DISTINCT ON (c.m) c.*, (area_key_ IS NOT NULL AND public.free_work_area_key(c.town) = area_key_) AS local
    FROM candidates c
    WHERE c.m ~ '^[6-9][0-9]{9}$'
      AND c.m NOT IN (SELECT b.m FROM blocked b WHERE b.m IS NOT NULL)
      AND (c.owner IS NULL OR (c.owner IS DISTINCT FROM me AND c.owner NOT IN (SELECT r.id FROM ringers r)))
    ORDER BY c.m, (area_key_ IS NOT NULL AND public.free_work_area_key(c.town) = area_key_) DESC, c.rank_source
  ), top3 AS (
    SELECT * FROM clean
    ORDER BY local DESC, md5(id || coalesce(me::text, 'guest') || current_date::text)
    LIMIT 3
  )
  SELECT (SELECT count(*) FROM top3),
    coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'source', 'listing',
      'label', concat_ws(' · ', nullif(trim(t.label), ''), nullif(trim(t.town), '')),
      'name', CASE WHEN open_ THEN t.name END, 'phone', CASE WHEN open_ THEN t.m END) ORDER BY t.local DESC), '[]'::jsonb)
  INTO n, picked FROM top3 t;

  RETURN jsonb_build_object('contacts', picked, 'total', n, 'paid', paid, 'unlocked', open_, 'signed_in', me IS NOT NULL);
END $function$;

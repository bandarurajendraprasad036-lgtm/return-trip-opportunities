-- Votes: a phone shared by a family blocked every vote after the first ("DEVICE_USED"), so valid votes from
-- different members (own account + own mobile) never counted. Now up to 3 different members may vote from one
-- phone per box / category; one vote per account and per mobile stays strict.
-- Villages: any typed village/area name is saved (district defaults to Mancherial when not given), and every
-- village in the directory feeds the place suggestions.
-- Admin: reset (delete) all votes of one competition box.

ALTER TABLE public.competition_votes DROP CONSTRAINT IF EXISTS competition_votes_box_id_device_id_key;
DROP INDEX IF EXISTS public.competition_votes_box_id_device_id_key;
CREATE INDEX IF NOT EXISTS competition_votes_box_device ON public.competition_votes (box_id, device_id);
ALTER TABLE public.award_votes DROP CONSTRAINT IF EXISTS award_votes_device_once;
DROP INDEX IF EXISTS public.award_votes_device_once;
CREATE INDEX IF NOT EXISTS award_votes_category_device ON public.award_votes (category, device_id);

CREATE OR REPLACE FUNCTION public.cast_competition_vote(_option uuid, _device text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE opt public.competition_options; mobile text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  IF _device IS NULL OR char_length(_device) NOT BETWEEN 16 AND 80 THEN RAISE EXCEPTION 'DEVICE_REQUIRED'; END IF;
  SELECT public.mobile10(phone) INTO mobile FROM public.profiles WHERE id = auth.uid();
  IF mobile IS NULL OR mobile !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'MOBILE_REQUIRED'; END IF;
  SELECT o.* INTO opt FROM public.competition_options o JOIN public.competition_boxes b ON b.id = o.box_id
  WHERE o.id = _option AND o.status = 'approved' AND b.active;
  IF opt.id IS NULL THEN RAISE EXCEPTION 'OPTION_NOT_FOUND'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('competition-vote:' || opt.box_id::text || ':' || _device, 0));
  IF EXISTS (SELECT 1 FROM public.competition_votes WHERE box_id = opt.box_id AND voter_id = auth.uid()) THEN RAISE EXCEPTION 'ALREADY_VOTED'; END IF;
  IF EXISTS (SELECT 1 FROM public.competition_votes WHERE box_id = opt.box_id AND voter_mobile = mobile) THEN RAISE EXCEPTION 'MOBILE_USED'; END IF;
  IF (SELECT count(*) FROM public.competition_votes WHERE box_id = opt.box_id AND device_id = _device) >= 3 THEN RAISE EXCEPTION 'DEVICE_USED'; END IF;
  INSERT INTO public.competition_votes (box_id, option_id, voter_id, voter_mobile, device_id, mobile_verified)
  VALUES (opt.box_id, opt.id, auth.uid(), mobile, _device, public.mobile_verified(auth.uid()));
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'ALREADY_VOTED';
END $function$;

CREATE OR REPLACE FUNCTION public.cast_award_vote(_nominee uuid, _device text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE entry public.award_entries; mobile text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  IF now() > public.award_deadline() THEN RAISE EXCEPTION 'CONTEST_CLOSED'; END IF;
  IF _device IS NULL OR char_length(_device) NOT BETWEEN 16 AND 80 THEN RAISE EXCEPTION 'DEVICE_REQUIRED'; END IF;
  SELECT public.mobile10(phone) INTO mobile FROM public.profiles WHERE id = auth.uid();
  IF mobile IS NULL OR mobile !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'MOBILE_REQUIRED'; END IF;
  SELECT * INTO entry FROM public.award_entries WHERE user_id = _nominee;
  IF entry.user_id IS NULL OR NOT public.account_allowed(entry.user_id) THEN RAISE EXCEPTION 'NOMINEE_NOT_FOUND'; END IF;
  IF entry.user_id = auth.uid() THEN RAISE EXCEPTION 'SELF_VOTE'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('award-vote:' || entry.category || ':' || _device, 0));
  IF EXISTS (SELECT 1 FROM public.award_votes WHERE category = entry.category AND voter_id = auth.uid()) THEN RAISE EXCEPTION 'ALREADY_VOTED'; END IF;
  IF EXISTS (SELECT 1 FROM public.award_votes WHERE category = entry.category AND voter_mobile = mobile) THEN RAISE EXCEPTION 'MOBILE_USED'; END IF;
  IF (SELECT count(*) FROM public.award_votes WHERE category = entry.category AND device_id = _device) >= 3 THEN RAISE EXCEPTION 'DEVICE_USED'; END IF;
  INSERT INTO public.award_votes (voter_id, category, nominee_id, voter_mobile, device_id, mobile_verified)
  VALUES (auth.uid(), entry.category, entry.user_id, mobile, _device, public.mobile_verified(auth.uid()));
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'ALREADY_VOTED';
END $function$;

CREATE OR REPLACE FUNCTION public.admin_reset_competition_votes(_box uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE n integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY' USING ERRCODE = '42501'; END IF;
  DELETE FROM public.competition_votes WHERE box_id = _box;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $function$;

-- ---------- custom villages ----------
CREATE OR REPLACE FUNCTION public.admin_save_directory_contacts(_rows jsonb, _town text, _district text, _category text, _profession text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_me uuid := auth.uid(); v_town text := nullif(left(trim(regexp_replace(coalesce(_town, ''), '\s+', ' ', 'g')), 80), '');
  v_district text := coalesce(nullif(left(trim(coalesce(_district, '')), 80), ''), 'Mancherial'); v_profession text := nullif(left(trim(coalesce(_profession, '')), 40), '');
  v_kind text := public.directory_kind(_category); v_total int := 0; v_saved int := 0; v_valid int := 0;
BEGIN
  IF v_me IS NULL OR NOT public.has_role(v_me, 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY' USING ERRCODE = '42501'; END IF;
  IF jsonb_typeof(_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'INVALID_ROWS' USING ERRCODE = '22023'; END IF;
  v_total := jsonb_array_length(_rows);
  IF v_total > 5000 THEN RAISE EXCEPTION 'TOO_MANY_NUMBERS' USING ERRCODE = '22023'; END IF;
  IF v_town IS NULL OR char_length(v_town) < 2 THEN RAISE EXCEPTION 'VILLAGE_REQUIRED' USING ERRCODE = '22023'; END IF;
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
  RETURN jsonb_build_object('saved', v_saved, 'duplicates', v_valid - v_saved, 'invalid', v_total - v_valid, 'town', v_town, 'district', v_district);
END $function$;

-- Every village/area that has directory listings, for the place suggestions everywhere (names only, no contacts).
CREATE OR REPLACE FUNCTION public.directory_towns()
 RETURNS TABLE(town text, district text, listings bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT min(v.town), coalesce(min(v.district), ''), count(*)
    FROM public.village_listings v WHERE v.active
   GROUP BY public.free_work_area_key(v.town)
   ORDER BY count(*) DESC
   LIMIT 2000
$function$;

REVOKE ALL ON FUNCTION public.admin_reset_competition_votes(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reset_competition_votes(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.directory_towns() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.directory_towns() TO anon, authenticated;

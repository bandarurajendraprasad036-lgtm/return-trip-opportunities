-- 1. Admin bulk paste: a line with only a 10-digit mobile is saved with the name "Driver / Member".
--    Numbers already listed in the village (or repeated in the paste) are skipped and counted as duplicates.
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
  IF _category NOT IN ('vehicle_drivers', 'lorry_owners', 'car_auto_owners', 'want_work', 'give_work', 'service_providers', 'businesses') THEN RAISE EXCEPTION 'INVALID_CATEGORY' USING ERRCODE = '22023'; END IF;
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

  RETURN jsonb_build_object('saved', v_saved, 'duplicates', v_valid - v_saved, 'invalid', v_total - v_valid);
END $function$;

-- 2. Every vehicle number for a village (optionally one vehicle type), for the vehicle search and "I need a vehicle".
--    Admin-uploaded numbers were saved with consent and always show their phone. Members' own vehicle posts show
--    their phone only to paid-bell members and admins, like the rest of the app; others see the name and profile.
CREATE OR REPLACE FUNCTION public.village_vehicle_contacts(_town text, _vehicle text DEFAULT NULL, _section text DEFAULT NULL)
 RETURNS SETOF jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH args AS (
    SELECT public.free_work_area_key(_town) AS k,
      lower(nullif(trim(coalesce(_vehicle, '')), '')) AS v,
      CASE WHEN _section IN ('goods', 'returns', 'cars') THEN _section END AS s,
      (auth.uid() IS NOT NULL AND (public.has_role(auth.uid(), 'admin') OR public.vehicle_contact_access(auth.uid()))) AS can_see_members
  ), cars AS (
    SELECT unnest(ARRAY['car', 'innova', 'swift dzire', 'ertiga', 'bolero', 'suv', 'sedan', 'hatchback', 'taxi']) AS name
  ), listed AS (
    SELECT l.id::text AS id, 'listing' AS source, l.name, coalesce(nullif(l.vehicle_type, ''), l.category) AS vehicle, l.phone, l.claimed_by, l.created_at
    FROM public.village_listings l, args a
    WHERE l.active AND l.kind = 'vehicle' AND char_length(coalesce(_town, '')) >= 2 AND public.free_work_area_key(l.town) = a.k
  ), members AS (
    SELECT DISTINCT ON (p.user_id) p.user_id::text AS id, 'member' AS source,
      coalesce(nullif(trim(pr.full_name), ''), 'Driver / Member') AS name, coalesce(nullif(p.vehicle_type, ''), 'వాహనం') AS vehicle,
      CASE WHEN a.can_see_members AND NOT coalesce(pr.hide_phone, false) AND pr.phone ~ '^[6-9][0-9]{9}$' THEN pr.phone END AS phone,
      p.user_id AS claimed_by, p.created_at
    FROM public.posts p JOIN public.profiles pr ON pr.id = p.user_id, args a
    WHERE p.module = 'vehicle' AND p.status = 'active' AND char_length(coalesce(_town, '')) >= 2 AND public.account_allowed(p.user_id)
      AND (public.free_work_area_key(p.from_place) = a.k OR public.free_work_area_key(pr.location) = a.k)
    ORDER BY p.user_id, p.created_at DESC
  ), everyone AS (
    SELECT * FROM listed
    UNION ALL
    SELECT m.* FROM members m WHERE NOT EXISTS (SELECT 1 FROM listed l WHERE l.claimed_by::text = m.id OR (m.phone IS NOT NULL AND l.phone = m.phone))
  )
  SELECT jsonb_build_object('id', e.id, 'source', e.source, 'name', e.name, 'vehicle', e.vehicle, 'phone', e.phone)
  FROM everyone e, args a
  WHERE (a.v IS NULL OR strpos(lower(e.vehicle), a.v) > 0 OR strpos(a.v, lower(e.vehicle)) > 0)
    AND (a.s IS NULL OR (a.s = 'cars') = (lower(trim(e.vehicle)) IN (SELECT name FROM cars)))
  ORDER BY (e.phone IS NULL), e.created_at
  LIMIT 300
$function$;

GRANT EXECUTE ON FUNCTION public.village_vehicle_contacts(text, text, text) TO anon, authenticated;

-- 3. After login: was this verified mobile already uploaded by the admin, and which profile details are missing?
CREATE OR REPLACE FUNCTION public.my_existing_number_status()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN auth.uid() IS NULL THEN jsonb_build_object('listed', false, 'missing', '[]'::jsonb) ELSE (
    SELECT jsonb_build_object(
      'listed', EXISTS (
        SELECT 1 FROM public.village_listings l
        WHERE l.claimed_by = auth.uid()
           OR l.phone IN (SELECT pv.phone FROM public.phone_verifications pv WHERE pv.user_id = auth.uid())),
      'missing', to_jsonb(array_remove(ARRAY[
        CASE WHEN length(trim(coalesce(pr.full_name, ''))) = 0 THEN 'name' END,
        CASE WHEN pr.photo_path IS NULL OR length(trim(pr.photo_path)) = 0 THEN 'photo' END,
        CASE WHEN length(trim(coalesce(pr.location, ''))) = 0 THEN 'village' END,
        CASE WHEN length(trim(coalesce(ap.occupation, ''))) = 0 OR length(trim(coalesce(ap.category, ''))) = 0 THEN 'vehicle' END
      ], NULL)))
    FROM (SELECT auth.uid() AS id) me
      LEFT JOIN public.profiles pr ON pr.id = me.id
      LEFT JOIN public.account_programs ap ON ap.user_id = me.id)
  END
$function$;

GRANT EXECUTE ON FUNCTION public.my_existing_number_status() TO authenticated;

-- 4. The uploaded record is the same person: once they save their name, it replaces "Driver / Member" on their listings.
CREATE OR REPLACE FUNCTION public.sync_claimed_listing_name()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF char_length(trim(coalesce(NEW.full_name, ''))) >= 2 AND NEW.full_name IS DISTINCT FROM OLD.full_name THEN
    UPDATE public.village_listings SET name = left(trim(NEW.full_name), 60), updated_at = now()
    WHERE claimed_by = NEW.id AND (name = 'Driver / Member' OR name = category);
  END IF;
  RETURN NEW;
END $function$;

DROP TRIGGER IF EXISTS profiles_sync_claimed_listing_name ON public.profiles;
CREATE TRIGGER profiles_sync_claimed_listing_name AFTER UPDATE OF full_name ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.sync_claimed_listing_name();

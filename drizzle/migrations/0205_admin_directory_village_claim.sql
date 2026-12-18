-- Admin bulk add straight into the village directory (village_listings, read by village_top):
-- every number is saved with its village (+ district), category and profession, so searching that village shows it.
-- A listing is linked to an account once that number is verified by login (OTP / WhatsApp) — no duplicate rows —
-- and the owner can then edit it.

ALTER TABLE public.village_listings
  ADD COLUMN IF NOT EXISTS district text CHECK (district IS NULL OR char_length(district) <= 80),
  ADD COLUMN IF NOT EXISTS contact_category text,
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'admin',
  ADD COLUMN IF NOT EXISTS claimed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS claimed_at timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS village_listings_phone_idx ON public.village_listings (phone);
CREATE INDEX IF NOT EXISTS village_listings_claimed_by_idx ON public.village_listings (claimed_by) WHERE claimed_by IS NOT NULL;

-- Vehicle categories become vehicle listings; everything else is a service listing under its profession.
CREATE OR REPLACE FUNCTION public.directory_kind(_category text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN _category IN ('vehicle_drivers', 'lorry_owners', 'car_auto_owners') THEN 'vehicle' ELSE 'service' END
$$;

/** Admin only: [{phone, name}] → village_listings under one village, category and profession. */
CREATE OR REPLACE FUNCTION public.admin_save_directory_contacts(_rows jsonb, _town text, _district text, _category text, _profession text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
  -- Duplicates = valid numbers repeated in the list or already listed in this village.
  SELECT count(*) INTO v_valid FROM jsonb_array_elements(_rows) r WHERE public.mobile10(r->>'phone') ~ '^[6-9][0-9]{9}$';

  WITH input AS (
    SELECT DISTINCT ON (x.m) x.m AS mobile, left(nullif(trim(regexp_replace(coalesce(r->>'name', ''), '\s+', ' ', 'g')), ''), 60) AS given_name
    FROM jsonb_array_elements(_rows) r, LATERAL (SELECT public.mobile10(r->>'phone') AS m) x
    WHERE x.m ~ '^[6-9][0-9]{9}$'
  ), inserted AS (
    INSERT INTO public.village_listings (town, district, kind, category, vehicle_type, name, phone, consent, active, created_by, contact_category, source, claimed_by, claimed_at)
    SELECT v_town, v_district, v_kind, v_profession, CASE WHEN v_kind = 'vehicle' THEN v_profession END,
      CASE WHEN char_length(coalesce(i.given_name, '')) >= 2 THEN i.given_name ELSE v_profession END, i.mobile, true, true, v_me, _category, 'admin',
      pv.user_id, CASE WHEN pv.user_id IS NOT NULL THEN now() END
    FROM input i LEFT JOIN public.phone_verifications pv ON pv.phone = i.mobile
    ON CONFLICT (town, kind, phone) DO NOTHING RETURNING 1
  ) SELECT count(*) INTO v_saved FROM inserted;

  RETURN jsonb_build_object('saved', v_saved, 'duplicates', v_valid - v_saved, 'invalid', v_total - v_valid);
END $$;
REVOKE ALL ON FUNCTION public.admin_save_directory_contacts(jsonb, text, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_directory_contacts(jsonb, text, text, text, text) TO authenticated;

-- Auto-claim: a number proven by login links the admin's saved listings to that account.
CREATE OR REPLACE FUNCTION public.claim_village_listings() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.user_id IS NOT NULL THEN
    UPDATE public.village_listings SET claimed_by = NEW.user_id, claimed_at = now(), updated_at = now()
    WHERE phone = NEW.phone AND claimed_by IS DISTINCT FROM NEW.user_id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS phone_verifications_claim_listings ON public.phone_verifications;
CREATE TRIGGER phone_verifications_claim_listings AFTER INSERT OR UPDATE OF user_id, phone ON public.phone_verifications
  FOR EACH ROW EXECUTE FUNCTION public.claim_village_listings();
UPDATE public.village_listings v SET claimed_by = pv.user_id, claimed_at = now()
FROM public.phone_verifications pv WHERE pv.phone = v.phone AND pv.user_id IS NOT NULL AND v.claimed_by IS NULL;

/** The signed-in person's own directory listings. */
CREATE OR REPLACE FUNCTION public.my_directory_listings() RETURNS SETOF jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT jsonb_build_object('id', id, 'town', town, 'district', district, 'kind', kind, 'category', category, 'vehicle_type', vehicle_type,
    'name', name, 'phone', phone, 'active', active)
  FROM public.village_listings WHERE claimed_by = auth.uid() AND auth.uid() IS NOT NULL ORDER BY created_at
$$;
REVOKE ALL ON FUNCTION public.my_directory_listings() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_directory_listings() TO authenticated;

/** Owner edits name, village, profession, vehicle type and show/hide; the phone stays the verified one. */
CREATE OR REPLACE FUNCTION public.update_my_directory_listing(_id uuid, _name text, _town text, _district text, _category text, _vehicle_type text, _active boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_me uuid := auth.uid(); v_kind text;
  v_name text := left(trim(regexp_replace(coalesce(_name, ''), '\s+', ' ', 'g')), 60);
  v_town text := trim(regexp_replace(coalesce(_town, ''), '\s+', ' ', 'g'));
  v_category text := left(trim(coalesce(_category, '')), 40);
  v_vehicle text := nullif(left(trim(coalesce(_vehicle_type, '')), 40), '');
BEGIN
  IF v_me IS NULL THEN RAISE EXCEPTION 'LOGIN_REQUIRED' USING ERRCODE = '28000'; END IF;
  IF NOT public.account_allowed(v_me) THEN RAISE EXCEPTION 'ACCOUNT_BLOCKED' USING ERRCODE = '42501'; END IF;
  SELECT l.kind INTO v_kind FROM public.village_listings l WHERE l.id = _id AND l.claimed_by = v_me FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'LISTING_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;
  IF char_length(v_name) < 2 THEN RAISE EXCEPTION 'NAME_REQUIRED' USING ERRCODE = '22023'; END IF;
  IF char_length(v_town) < 2 OR char_length(v_town) > 80 THEN RAISE EXCEPTION 'VILLAGE_REQUIRED' USING ERRCODE = '22023'; END IF;
  IF char_length(v_category) < 2 THEN RAISE EXCEPTION 'PROFESSION_REQUIRED' USING ERRCODE = '22023'; END IF;
  BEGIN
    UPDATE public.village_listings SET name = v_name, town = v_town,
      district = nullif(left(trim(coalesce(_district, '')), 80), ''), category = v_category,
      vehicle_type = CASE WHEN v_kind = 'vehicle' THEN v_vehicle END, active = coalesce(_active, true), updated_at = now()
    WHERE id = _id;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'ALREADY_LISTED_IN_VILLAGE' USING ERRCODE = '23505';
  END;
  RETURN jsonb_build_object('id', _id);
END $$;
REVOKE ALL ON FUNCTION public.update_my_directory_listing(uuid, text, text, text, text, text, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.update_my_directory_listing(uuid, text, text, text, text, text, boolean) TO authenticated;

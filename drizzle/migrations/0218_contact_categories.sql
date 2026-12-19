-- Admin-managed విభాగం · Category list for Village Bulk Add and WhatsApp invites.
-- The 7 built-in keys drive the WhatsApp menu and templates, so they can be renamed or hidden but never removed.
CREATE TABLE IF NOT EXISTS public.contact_categories (
  key text PRIMARY KEY CHECK (key ~ '^[a-z0-9_]{2,40}$'),
  label_te text NOT NULL CHECK (char_length(trim(label_te)) BETWEEN 1 AND 60),
  label_en text NOT NULL DEFAULT '' CHECK (char_length(label_en) <= 60),
  kind text NOT NULL DEFAULT 'service' CHECK (kind IN ('service', 'vehicle')),
  builtin boolean NOT NULL DEFAULT false,
  visible boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.contact_categories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "contact categories readable" ON public.contact_categories;
CREATE POLICY "contact categories readable" ON public.contact_categories FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "admin adds contact categories" ON public.contact_categories;
CREATE POLICY "admin adds contact categories" ON public.contact_categories FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin') AND NOT builtin);
DROP POLICY IF EXISTS "admin edits contact categories" ON public.contact_categories;
CREATE POLICY "admin edits contact categories" ON public.contact_categories FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "admin deletes added contact categories" ON public.contact_categories;
CREATE POLICY "admin deletes added contact categories" ON public.contact_categories FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') AND NOT builtin);
GRANT SELECT ON public.contact_categories TO anon, authenticated;
GRANT INSERT, DELETE ON public.contact_categories TO authenticated;
-- Admins rename, hide, reorder or change kind; key and builtin stay fixed.
GRANT UPDATE (label_te, label_en, kind, visible, sort_order) ON public.contact_categories TO authenticated;

INSERT INTO public.contact_categories (key, label_te, label_en, kind, builtin, sort_order) VALUES
  ('vehicle_drivers', 'వెహికల్ డ్రైవర్లు', 'Vehicle Drivers', 'vehicle', true, 0),
  ('lorry_owners', 'లారీ ఓనర్లు', 'Lorry Owners', 'vehicle', true, 10),
  ('car_auto_owners', 'కార్ & గూడ్స్ ఆటో ఓనర్లు', 'Car & Goods Auto Owners', 'vehicle', true, 20),
  ('want_work', 'పని కావాలి', 'Want Work', 'service', true, 30),
  ('give_work', 'పని ఇస్తాను', 'Give Work', 'service', true, 40),
  ('service_providers', 'సర్వీస్ ప్రొవైడర్లు', 'Service Providers', 'service', true, 50),
  ('businesses', 'బిజినెస్‌లు', 'Businesses', 'service', true, 60)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.saved_contacts DROP CONSTRAINT IF EXISTS saved_contacts_category_check;

CREATE OR REPLACE FUNCTION public.directory_kind(_category text)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT coalesce((SELECT kind FROM public.contact_categories WHERE key = _category),
    CASE WHEN _category IN ('vehicle_drivers', 'lorry_owners', 'car_auto_owners') THEN 'vehicle' ELSE 'service' END)
$function$;

CREATE OR REPLACE FUNCTION public.save_contacts(_phones text[], _category text, _source text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE me uuid := auth.uid(); admin boolean; total int := coalesce(array_length(_phones, 1), 0);
  valid text[]; valid_all int; saved int := 0; today_count int; per_call int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'LOGIN_REQUIRED' USING ERRCODE = '28000'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.contact_categories c WHERE c.key = _category) THEN RAISE EXCEPTION 'INVALID_CATEGORY' USING ERRCODE = '22023'; END IF;
  IF _source NOT IN ('single', 'paste', 'picker', 'vcf', 'provider') THEN RAISE EXCEPTION 'INVALID_SOURCE' USING ERRCODE = '22023'; END IF;
  admin := public.has_role(me, 'admin');
  per_call := CASE WHEN admin THEN 5000 ELSE 500 END;
  IF total > per_call THEN RAISE EXCEPTION 'TOO_MANY_NUMBERS' USING ERRCODE = '22023'; END IF;
  IF NOT admin THEN
    SELECT count(*) INTO today_count FROM public.saved_contacts WHERE added_by = me AND created_at > now() - interval '1 day';
    IF today_count + total > 2000 THEN RAISE EXCEPTION 'DAILY_LIMIT' USING ERRCODE = '22023'; END IF;
  END IF;
  SELECT array_agg(DISTINCT m) INTO valid FROM (SELECT public.mobile10(p) m FROM unnest(_phones) p) x WHERE m ~ '^[6-9][0-9]{9}$';
  WITH inserted AS (
    INSERT INTO public.saved_contacts (phone, category, source, added_by)
    SELECT m, _category, _source, me FROM unnest(coalesce(valid, '{}')) m
    ON CONFLICT (phone) DO NOTHING RETURNING 1
  ) SELECT count(*) INTO saved FROM inserted;
  -- Duplicates = valid numbers that were repeated in the list or already saved earlier.
  SELECT count(*) INTO valid_all FROM unnest(_phones) p WHERE public.mobile10(p) ~ '^[6-9][0-9]{9}$';
  RETURN jsonb_build_object('saved', saved, 'duplicates', valid_all - saved, 'invalid', total - valid_all);
END $function$;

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

  RETURN jsonb_build_object('saved', v_saved, 'duplicates', v_valid - v_saved, 'invalid', v_total - v_valid);
END $function$;

-- Supabase default privileges grant every column; keep only what the admin screen needs, and lock key + builtin.
REVOKE ALL ON public.contact_categories FROM anon, authenticated;
GRANT SELECT ON public.contact_categories TO anon, authenticated;
GRANT INSERT, DELETE ON public.contact_categories TO authenticated;
GRANT UPDATE (label_te, label_en, kind, visible, sort_order) ON public.contact_categories TO authenticated;

CREATE OR REPLACE FUNCTION public.contact_categories_lock_identity()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.key IS DISTINCT FROM OLD.key OR NEW.builtin IS DISTINCT FROM OLD.builtin THEN
    RAISE EXCEPTION 'CATEGORY_KEY_LOCKED' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS contact_categories_lock_identity ON public.contact_categories;
CREATE TRIGGER contact_categories_lock_identity BEFORE UPDATE ON public.contact_categories
  FOR EACH ROW EXECUTE FUNCTION public.contact_categories_lock_identity();

REVOKE ALL ON public.directory_professions FROM anon, authenticated;
GRANT SELECT ON public.directory_professions TO anon, authenticated;
GRANT INSERT, DELETE ON public.directory_professions TO authenticated;
GRANT UPDATE (name_te, name_en, sort_order) ON public.directory_professions TO authenticated;

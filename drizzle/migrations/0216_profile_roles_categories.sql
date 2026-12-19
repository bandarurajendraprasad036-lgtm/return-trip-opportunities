-- Admin-managed profile roles (పాత్ర) and categories (విభాగం), and several categories per member.

CREATE TABLE IF NOT EXISTS public.profile_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  value text NOT NULL UNIQUE CHECK (value ~ '^[a-z0-9_-]{2,40}$'),
  name_te text NOT NULL CHECK (char_length(trim(name_te)) BETWEEN 1 AND 60),
  name_en text NOT NULL DEFAULT '' CHECK (char_length(name_en) <= 60),
  kind text NOT NULL CHECK (kind IN ('service', 'business', 'owner', 'employer', 'seeker')),
  sort_order integer NOT NULL DEFAULT 0,
  builtin boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profile_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_group text NOT NULL CHECK (category_group IN ('service', 'business')),
  value text NOT NULL CHECK (char_length(trim(value)) BETWEEN 1 AND 100),
  name_te text NOT NULL CHECK (char_length(trim(name_te)) BETWEEN 1 AND 60),
  name_en text NOT NULL DEFAULT '' CHECK (char_length(name_en) <= 60),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS profile_categories_group_value ON public.profile_categories (category_group, lower(value));

ALTER TABLE public.profile_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_categories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "profile roles readable" ON public.profile_roles;
CREATE POLICY "profile roles readable" ON public.profile_roles FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "admin manages profile roles" ON public.profile_roles;
CREATE POLICY "admin manages profile roles" ON public.profile_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "profile categories readable" ON public.profile_categories;
CREATE POLICY "profile categories readable" ON public.profile_categories FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "admin manages profile categories" ON public.profile_categories;
CREATE POLICY "admin manages profile categories" ON public.profile_categories FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
GRANT SELECT ON public.profile_roles, public.profile_categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.profile_roles, public.profile_categories TO authenticated;

INSERT INTO public.profile_roles (value, name_te, name_en, kind, sort_order, builtin) VALUES
  
($$service$$, $$సర్వీస్ / టెక్నీషియన్$$, $$Service / Technician$$, $$service$$, 0, true),
  ($$business$$, $$వ్యాపారస్తులు$$, $$Business$$, $$business$$, 10, true),
  ($$owner$$, $$వాహన యజమాని$$, $$Vehicle Owner$$, $$owner$$, 20, true),
  ($$customer$$, $$వినియోగదారు$$, $$Customer$$, $$employer$$, 30, true)
ON CONFLICT (value) DO NOTHING;

INSERT INTO public.profile_categories (category_group, value, name_te, name_en, sort_order) VALUES
  
($$service$$, $$Electrician$$, $$ఎలక్ట్రికల్ వర్క్స్$$, $$Electrical Works$$, 0),
  ($$service$$, $$Plumber$$, $$ప్లంబింగ్ వర్క్స్$$, $$Plumbing Works$$, 10),
  ($$service$$, $$AC Servicing$$, $$ఏసి సర్వీసింగ్$$, $$AC Servicing$$, 20),
  ($$service$$, $$Lift Servicing$$, $$లిఫ్ట్ సర్వీసింగ్$$, $$Lift Servicing$$, 30),
  ($$service$$, $$Carpenter$$, $$కార్పెంటర్ వర్క్స్$$, $$Carpenter Works$$, 40),
  ($$service$$, $$Painter$$, $$పెయింటింగ్ వర్క్స్$$, $$Painting Works$$, 50),
  ($$service$$, $$Pest Control$$, $$పెస్ట్ కంట్రోల్ వర్క్స్$$, $$Pest Control Works$$, 60),
  ($$service$$, $$Water Tank Cleaning$$, $$వాటర్ ట్యాంక్ క్లీనింగ్$$, $$Water Tank Cleaning$$, 70),
  ($$service$$, $$House Shifting$$, $$ఇల్లు షిఫ్టింగ్ (ప్యాకర్స్ & మూవర్స్)$$, $$House Shifting (Packers & Movers)$$, 80),
  ($$service$$, $$Washing Machine & Fridge Servicing$$, $$వాషింగ్ మెషీన్ & రిఫ్రిజిరేటర్ సర్వీసింగ్$$, $$Washing Machine & Refrigerator Servicing$$, 90),
  ($$service$$, $$RO Water Servicing$$, $$RO వాటర్ సర్వీసింగ్$$, $$RO Water Servicing$$, 100),
  ($$service$$, $$Waterproofing Works$$, $$వాటర్ ప్రూఫింగ్ వర్క్స్$$, $$Waterproofing Works$$, 110),
  ($$service$$, $$AMC Works$$, $$AMC వర్క్స్ (మెయింటెనెన్స్)$$, $$AMC Works (Maintenance)$$, 120),
  ($$service$$, $$House Cleaning$$, $$హౌస్ క్లీనింగ్ సర్వీసెస్$$, $$House Cleaning Services$$, 130),
  ($$service$$, $$Gardening & Landscaping$$, $$గార్డెనింగ్ & ల్యాండ్ స్కేపింగ్ వర్క్స్$$, $$Gardening & Landscaping Works$$, 140),
  ($$service$$, $$Mason$$, $$మేసన్$$, $$Mason$$, 150),
  ($$service$$, $$Welder$$, $$వెల్డర్$$, $$Welder$$, 160),
  ($$service$$, $$AC / Fridge mechanic$$, $$ఏసీ / ఫ్రిడ్జ్ మెకానిక్$$, $$AC / Fridge Mechanic$$, 170),
  ($$business$$, $$Kirana Shop$$, $$కిరాణా షాప్$$, $$Kirana Shop$$, 0),
  ($$business$$, $$Wholesale Trader$$, $$హోల్‌సేల్ వ్యాపారం$$, $$Wholesale Trader$$, 10),
  ($$business$$, $$Hotel / Restaurant$$, $$హోటల్ / రెస్టారెంట్$$, $$Hotel / Restaurant$$, 20),
  ($$business$$, $$Hardware Shop$$, $$హార్డ్‌వేర్ షాప్$$, $$Hardware Shop$$, 30),
  ($$business$$, $$Textiles$$, $$బట్టల షాప్$$, $$Textiles$$, 40),
  ($$business$$, $$Agriculture Produce$$, $$వ్యవసాయ ఉత్పత్తులు$$, $$Agriculture Produce$$, 50),
  ($$business$$, $$Building Materials$$, $$బిల్డింగ్ మెటీరియల్స్$$, $$Building Materials$$, 60)
ON CONFLICT DO NOTHING;

-- Every category a member picked; `category` stays the first (main) one for existing matching and alerts.
ALTER TABLE public.account_programs ADD COLUMN IF NOT EXISTS categories text[] NOT NULL DEFAULT '{}';
UPDATE public.account_programs SET categories = ARRAY[category] WHERE categories = '{}' AND length(trim(coalesce(category, ''))) > 0;

DROP FUNCTION IF EXISTS public.complete_account_profile(text, text, text, text, text);
CREATE OR REPLACE FUNCTION public.complete_account_profile(_name text, _location text, _occupation text, _category text, _kind text, _categories text[] DEFAULT NULL)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE started timestamptz; first_award boolean; extras text[]; all_categories text[];
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  IF length(trim(_name)) NOT BETWEEN 1 AND 80 OR length(trim(_location)) NOT BETWEEN 1 AND 80 OR length(trim(_occupation)) NOT BETWEEN 1 AND 100
     OR length(trim(_category)) NOT BETWEEN 1 AND 100 OR _kind NOT IN ('seeker', 'employer', 'owner', 'business', 'service')
     OR coalesce(cardinality(_categories), 0) > 10 THEN
    RAISE EXCEPTION 'PROFILE_REQUIRED';
  END IF;
  -- Main category first, then up to 4 more distinct ones in the order picked.
  extras := ARRAY(
    SELECT s.c FROM (
      SELECT DISTINCT ON (lower(trim(u.x))) trim(u.x) c, u.ord
        FROM unnest(coalesce(_categories, '{}'::text[])) WITH ORDINALITY u(x, ord)
       WHERE length(trim(u.x)) BETWEEN 1 AND 100 AND lower(trim(u.x)) <> lower(trim(_category))
       ORDER BY lower(trim(u.x)), u.ord
    ) s ORDER BY s.ord LIMIT 4);
  all_categories := ARRAY[trim(_category)] || extras;
  PERFORM 1 FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'PROFILE_REQUIRED'; END IF;
  SELECT completed_at INTO started FROM public.account_programs WHERE user_id = auth.uid();
  first_award := started IS NULL;
  UPDATE public.profiles SET full_name = trim(_name), location = trim(_location) WHERE id = auth.uid();
  INSERT INTO public.account_programs (user_id, occupation, category, categories, member_kind)
  VALUES (auth.uid(), trim(_occupation), trim(_category), all_categories, _kind)
  ON CONFLICT (user_id) DO UPDATE SET occupation = EXCLUDED.occupation, category = EXCLUDED.category,
    categories = EXCLUDED.categories, member_kind = EXCLUDED.member_kind
  RETURNING completed_at INTO started;
  IF first_award THEN
    INSERT INTO public.reward_wallets (user_id, points) VALUES (auth.uid(), 265)
    ON CONFLICT (user_id) DO UPDATE SET points = public.reward_wallets.points + 265;
  END IF;
  RETURN started;
END $function$;
REVOKE ALL ON FUNCTION public.complete_account_profile(text, text, text, text, text, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_account_profile(text, text, text, text, text, text[]) TO authenticated, service_role;

-- Area pioneers only take service members; other roles (Customer, Business, Job seeker) made every profile save fail
-- with area_pioneers_kind_check, which members saw as "కొద్దిసేపటి తర్వాత మళ్లీ నొక్కండి".
CREATE OR REPLACE FUNCTION public.member_area_pioneer()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE kind text; town text;
BEGIN
  IF TG_TABLE_NAME = 'account_programs' THEN
    kind := NEW.member_kind;
    SELECT location INTO town FROM public.profiles WHERE id = NEW.user_id;
    IF kind = 'service' THEN PERFORM public.claim_area_pioneer(NEW.user_id, town, kind); END IF;
  ELSE
    SELECT member_kind INTO kind FROM public.account_programs WHERE user_id = NEW.id;
    IF kind = 'service' THEN PERFORM public.claim_area_pioneer(NEW.id, NEW.location, kind); END IF;
  END IF;
  RETURN NEW;
END $function$;

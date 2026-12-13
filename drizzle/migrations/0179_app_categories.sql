-- Admin-managed main categories and sub-categories. A main category's `kind` decides which existing bell its
-- sub-category cards ring (vehicle demand for goods/returns/cars, service request for service), so admin-created
-- categories work with the current alerts without new server logic. Built-in main categories back fixed pages:
-- they can be renamed or hidden but not deleted.
CREATE TABLE IF NOT EXISTS public.app_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid REFERENCES public.app_categories(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('goods', 'returns', 'cars', 'service')),
  builtin_key text UNIQUE CHECK (builtin_key IN ('goods', 'returns', 'cars', 'service-providers')),
  name_te text NOT NULL CHECK (char_length(trim(name_te)) BETWEEN 1 AND 60),
  name_en text NOT NULL DEFAULT '' CHECK (char_length(name_en) <= 60),
  icon text NOT NULL DEFAULT '' CHECK (char_length(icon) <= 8),
  sort_order integer NOT NULL DEFAULT 0,
  visible boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (builtin_key IS NULL OR parent_id IS NULL)
);
CREATE INDEX IF NOT EXISTS app_categories_parent_idx ON public.app_categories (parent_id, sort_order);

CREATE OR REPLACE FUNCTION public.guard_app_category() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE parent public.app_categories;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.builtin_key IS NOT NULL THEN RAISE EXCEPTION 'BUILTIN_CATEGORY_CANNOT_BE_DELETED'; END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.builtin_key IS DISTINCT FROM OLD.builtin_key THEN RAISE EXCEPTION 'BUILTIN_KEY_FIXED'; END IF;
  IF NEW.parent_id IS NOT NULL THEN
    SELECT * INTO parent FROM public.app_categories WHERE id = NEW.parent_id;
    IF parent.id IS NULL OR parent.parent_id IS NOT NULL THEN RAISE EXCEPTION 'SUBCATEGORY_NEEDS_MAIN_PARENT'; END IF;
    NEW.kind := parent.kind;
  ELSIF TG_OP = 'UPDATE' AND NEW.kind IS DISTINCT FROM OLD.kind THEN
    UPDATE public.app_categories SET kind = NEW.kind WHERE parent_id = NEW.id;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.builtin_key IS NOT NULL AND NEW.kind IS DISTINCT FROM OLD.kind THEN RAISE EXCEPTION 'BUILTIN_KIND_FIXED'; END IF;
  NEW.name_te := trim(NEW.name_te); NEW.name_en := trim(NEW.name_en); NEW.icon := trim(NEW.icon);
  NEW.updated_at := now();
  RETURN NEW;
END $function$;

DROP TRIGGER IF EXISTS guard_app_category ON public.app_categories;
CREATE TRIGGER guard_app_category BEFORE INSERT OR UPDATE OR DELETE ON public.app_categories
  FOR EACH ROW EXECUTE FUNCTION public.guard_app_category();

ALTER TABLE public.app_categories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "categories readable" ON public.app_categories;
CREATE POLICY "categories readable" ON public.app_categories FOR SELECT TO anon, authenticated
  USING (visible OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "admin manages categories" ON public.app_categories;
CREATE POLICY "admin manages categories" ON public.app_categories FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
GRANT SELECT ON public.app_categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.app_categories TO authenticated;

DO $realtime$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
    AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'app_categories') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.app_categories;
  END IF;
END $realtime$;

-- Seed once: the four built-in main categories and the sub-categories that were hardcoded in the app.
DO $seed$
DECLARE main_id uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM public.app_categories) THEN RETURN; END IF;

  INSERT INTO public.app_categories (kind, builtin_key, name_te, name_en, icon, sort_order)
    VALUES ('goods', 'goods', 'స్థానిక సరకు వాహనాలు', 'Local Goods Vehicles', '🚚', 10) RETURNING id INTO main_id;
  INSERT INTO public.app_categories (parent_id, kind, name_te, name_en, sort_order) VALUES
    (main_id, 'goods', 'ఆటో', 'Auto', 10), (main_id, 'goods', 'ఆపే ట్రాలీ', 'Ape trolley', 20), (main_id, 'goods', 'టాటా ఏస్', 'Tata Ace', 30),
    (main_id, 'goods', 'బొలెరో పికప్', 'Bolero Pickup', 40), (main_id, 'goods', 'డీసీఎం', 'DCM', 50), (main_id, 'goods', 'లారీ', 'Lorry', 60);

  INSERT INTO public.app_categories (kind, builtin_key, name_te, name_en, icon, sort_order)
    VALUES ('returns', 'returns', 'స్థానిక తిరుగు & ముందస్తు సరకు వాహనాలు', 'Return & Advance Goods Vehicles', '🔁', 20) RETURNING id INTO main_id;
  INSERT INTO public.app_categories (parent_id, kind, name_te, name_en, sort_order) VALUES
    (main_id, 'returns', 'ఆపే ట్రాలీ', 'Ape trolley', 10), (main_id, 'returns', 'టాటా ఏస్', 'Tata Ace', 20),
    (main_id, 'returns', 'బొలెరో పికప్', 'Bolero Pickup', 30), (main_id, 'returns', 'డీసీఎం', 'DCM', 40), (main_id, 'returns', 'లారీ', 'Lorry', 50);

  INSERT INTO public.app_categories (kind, builtin_key, name_te, name_en, icon, sort_order)
    VALUES ('cars', 'cars', 'స్థానిక కార్ల సమాచారం', 'Local Cars', '🚗', 30) RETURNING id INTO main_id;
  INSERT INTO public.app_categories (parent_id, kind, name_te, name_en, sort_order) VALUES
    (main_id, 'cars', '4+1 డ్రైవర్', '4+1 Driver', 10), (main_id, 'cars', '6+1 డ్రైవర్', '6+1 Driver', 20),
    (main_id, 'cars', '11+1 డ్రైవర్', '11+1 Driver', 30), (main_id, 'cars', '20+1 డ్రైవర్', '20+1 Driver', 40);

  INSERT INTO public.app_categories (kind, builtin_key, name_te, name_en, icon, sort_order)
    VALUES ('service', 'service-providers', 'సర్వీస్ ప్రొవైడర్లు', 'Service Providers', '🛠️', 40) RETURNING id INTO main_id;
  INSERT INTO public.app_categories (parent_id, kind, name_te, name_en, sort_order) VALUES
    (main_id, 'service', 'ఎలక్ట్రీషియన్', 'Electrician', 10), (main_id, 'service', 'ప్లంబర్', 'Plumber', 20),
    (main_id, 'service', 'టెక్నీషియన్', 'Technician', 30), (main_id, 'service', 'టీవీ మెకానిక్', 'TV Mechanic', 40);
END $seed$;

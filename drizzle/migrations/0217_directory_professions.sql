-- Admin-managed profession list (వృత్తి) for Village Bulk Add and WhatsApp invites.
CREATE TABLE IF NOT EXISTS public.directory_professions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name_te text NOT NULL CHECK (char_length(trim(name_te)) BETWEEN 1 AND 40),
  name_en text NOT NULL DEFAULT '' CHECK (char_length(name_en) <= 40),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS directory_professions_name ON public.directory_professions (lower(trim(name_te)), lower(trim(name_en)));
ALTER TABLE public.directory_professions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "professions readable" ON public.directory_professions;
CREATE POLICY "professions readable" ON public.directory_professions FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "admin manages professions" ON public.directory_professions;
CREATE POLICY "admin manages professions" ON public.directory_professions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
GRANT SELECT ON public.directory_professions TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.directory_professions TO authenticated;

INSERT INTO public.directory_professions (name_te, name_en, sort_order)
SELECT v.te, v.en, v.ord * 10 FROM (VALUES
  ('ఆటో డ్రైవర్', 'Auto Driver', 0), ('గూడ్స్ వెహికల్', 'Goods Vehicle', 1), ('కార్ డ్రైవర్', 'Car Driver', 2), ('ప్లంబర్', 'Plumber', 3),
  ('ఎలక్ట్రీషియన్', 'Electrician', 4), ('మెకానిక్', 'Mechanic', 5), ('కార్పెంటర్', 'Carpenter', 6), ('వ్యాపారి', 'Businessman', 7),
  ('రైతు', 'Farmer', 8), ('టీచర్', 'Teacher', 9)
) v(te, en, ord)
WHERE NOT EXISTS (SELECT 1 FROM public.directory_professions);

-- Town aliases: Telugu and alternate spellings ("మంచిర్యాల", "Ccc mancherial") match the stored town key.
CREATE TABLE IF NOT EXISTS public.town_aliases (alias_key text PRIMARY KEY, town_key text NOT NULL);
ALTER TABLE public.town_aliases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.town_aliases FROM anon, authenticated;

INSERT INTO public.town_aliases (alias_key, town_key) VALUES
  ('మంచిర్యాల', 'mancherial'), ('మంచిర్యాల్', 'mancherial'), ('mancheriyal', 'mancherial'), ('manchiryal', 'mancherial'),
  ('mancherial town', 'mancherial'), ('ccc mancherial', 'mancherial'), ('ccc naspur mancherial', 'mancherial'),
  ('ccc naspur', 'mancherial'), ('naspur', 'mancherial'), ('నస్పూర్', 'mancherial')
ON CONFLICT (alias_key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.free_work_area_key(v text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH k AS (SELECT lower(trim(regexp_replace(regexp_replace(coalesce(v, ''), '[\s/]+$', ''), '\s+', ' ', 'g'))) AS key)
  SELECT coalesce((SELECT a.town_key FROM public.town_aliases a WHERE a.alias_key = k.key), k.key) FROM k
$function$;

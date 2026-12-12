-- Jobs and services are separate lists; "Anywhere" job towns match every town; providers may offer up to 3 services.

CREATE OR REPLACE FUNCTION public.free_work_category(v text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $function$
  SELECT CASE lower(trim(replace(v, U&'\200C', '')))
    WHEN 'ప్లంబర్' THEN 'plumber'
    WHEN 'ఎలక్ట్రీషియన్' THEN 'electrician' WHEN 'ఎలక్ట్రిషియన్' THEN 'electrician' WHEN 'electrition' THEN 'electrician'
    WHEN 'ఏసీ మెకానిక్' THEN 'ac mechanic' WHEN 'ac మెకానిక్' THEN 'ac mechanic'
    WHEN 'కార్పెంటర్' THEN 'carpenter'
    WHEN 'మేసన్' THEN 'mason' WHEN 'మేస్త్రీ' THEN 'mason'
    WHEN 'వెల్డర్' THEN 'welder'
    WHEN 'వాటర్ ప్రూఫింగ్' THEN 'water proofing'
    WHEN 'హౌస్ క్లీనింగ్' THEN 'house cleaning'
    WHEN 'పెయింటర్' THEN 'painter'
    WHEN 'సెక్యూరిటీ గార్డు' THEN 'security guard' WHEN 'సెక్యూరిటీ' THEN 'security guard'
    WHEN 'సాఫ్ట్వేర్ ఇంజనీర్' THEN 'software engineer'
    WHEN 'షాప్ కీపర్' THEN 'shop keeper'
    WHEN 'శాశ్వత డ్రైవర్' THEN 'permanent driver' WHEN 'డ్రైవర్' THEN 'permanent driver' WHEN 'driver' THEN 'permanent driver'
    WHEN 'టీచర్' THEN 'teacher' WHEN 'ఉపాధ్యాయుడు' THEN 'teacher'
    WHEN 'ఆఫీస్ స్టాఫ్' THEN 'office staff'
    ELSE lower(trim(v)) END
$function$;

CREATE OR REPLACE FUNCTION public.free_work_builtin(_section text) RETURNS text[]
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN _section IN ('work-wanted', 'work-offered')
    THEN ARRAY['security guard','software engineer','shop keeper','permanent driver','teacher','office staff']
    ELSE ARRAY['plumber','electrician','ac mechanic','carpenter','mason','welder','water proofing','house cleaning'] END
$$;

CREATE OR REPLACE FUNCTION public.free_work_area_key(v text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$ SELECT lower(trim(regexp_replace(coalesce(v, ''), '[\s/]+$', ''))) $$;

CREATE OR REPLACE FUNCTION public.free_work_area_matches(a text, b text) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT public.free_work_area_key(a) = public.free_work_area_key(b)
    OR public.free_work_area_key(a) IN ('anywhere', 'ఎక్కడైనా')
    OR public.free_work_area_key(b) IN ('anywhere', 'ఎక్కడైనా')
$$;

CREATE OR REPLACE FUNCTION public.list_free_work(_section text, _area text DEFAULT ''::text, _category text DEFAULT ''::text)
RETURNS TABLE(id text, source text, category text, area text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT e.id::text, 'entry', e.category, e.area FROM public.free_work_entries e
  WHERE e.section = _section AND e.created_at + interval '30 days' > now() AND public.account_allowed(e.user_id)
    AND (_area = '' OR public.free_work_area_matches(e.area, _area))
    AND (_category = '' OR public.free_work_category(e.category) = public.free_work_category(_category))
  UNION ALL
  SELECT p.id::text, 'post', coalesce(nullif(p.skill, ''), p.category, p.title), coalesce(p.location, '') FROM public.posts p
  WHERE p.module = 'job' AND public.post_listing_visible(p) AND public.account_allowed(p.user_id)
    AND _section = CASE WHEN p.service_type = 'service' THEN CASE WHEN p.kind = 'seeker' THEN 'service-providers' ELSE 'service-wanted' END
      ELSE CASE WHEN p.kind = 'seeker' THEN 'work-wanted' ELSE 'work-offered' END END
    AND (_area = '' OR public.free_work_area_matches(p.location, _area) OR p.area_scope = 'country')
    AND (_category = '' OR public.free_work_category(coalesce(nullif(p.skill, ''), p.category, p.title)) = public.free_work_category(_category))
  UNION ALL
  SELECT s.user_id::text, 'provider', coalesce(nullif(s.category, ''), s.service), s.town FROM public.service_profiles s
  WHERE _section = 'service-providers' AND s.published AND public.account_allowed(s.user_id)
    AND (_area = '' OR public.free_work_area_key(s.town) = public.free_work_area_key(_area))
    AND (_category = '' OR public.free_work_category(coalesce(nullif(s.category, ''), s.service)) = public.free_work_category(_category));
$function$;

CREATE OR REPLACE FUNCTION public.join_free_work(_section text, _category text, _area text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE eid uuid; wanted text := public.free_work_category(_category); active integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  IF _section NOT IN ('work-wanted','work-offered','service-providers','service-wanted') OR length(trim(_category)) NOT BETWEEN 2 AND 40 OR length(trim(_area)) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'CATEGORY_AREA_REQUIRED';
  END IF;
  -- A job name is never accepted in a service list and vice versa, so the two lists cannot mix.
  IF NOT EXISTS (SELECT 1 FROM public.discovery_categories WHERE section = _section AND public.free_work_category(name) = wanted)
     AND wanted <> ALL (public.free_work_builtin(_section)) THEN
    RAISE EXCEPTION 'CATEGORY_REQUIRED';
  END IF;
  IF _section = 'service-providers' THEN
    SELECT count(DISTINCT public.free_work_category(category)) INTO active FROM public.free_work_entries
    WHERE user_id = auth.uid() AND section = 'service-providers' AND created_at + interval '30 days' > now()
      AND public.free_work_category(category) <> wanted;
    IF active >= 3 THEN RAISE EXCEPTION 'SERVICE_LIMIT'; END IF;
  END IF;
  INSERT INTO public.free_work_entries (user_id, section, category, area) VALUES (auth.uid(), _section, trim(_category), trim(_area))
  ON CONFLICT (user_id, section, category, area) DO UPDATE SET category = EXCLUDED.category RETURNING id INTO eid;
  RETURN eid;
END $function$;

CREATE OR REPLACE FUNCTION public.leave_free_work(_entry uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$ DELETE FROM public.free_work_entries WHERE id = _entry AND user_id = auth.uid() $$;
GRANT EXECUTE ON FUNCTION public.leave_free_work(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.my_free_work_entries() RETURNS TABLE (id uuid, section text, category text, area text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id, section, category, area, created_at FROM public.free_work_entries
  WHERE user_id = auth.uid() AND created_at + interval '30 days' > now() ORDER BY created_at DESC
$$;
GRANT EXECUTE ON FUNCTION public.my_free_work_entries() TO authenticated;

-- The same eight mixed names had been copied into all four lists; keep each list on its own side.
DELETE FROM public.discovery_categories
WHERE (section IN ('work-wanted', 'work-offered') AND public.free_work_category(name) IN ('plumber','electrician','carpenter','painter','mason','ac mechanic','welder','water proofing','house cleaning'))
   OR (section IN ('service-providers', 'service-wanted') AND public.free_work_category(name) IN ('shop keeper','software engineer','permanent driver','security guard','teacher','office staff'));

INSERT INTO public.discovery_categories (section, name, created_by)
SELECT s.section, n.name, (SELECT user_id FROM public.user_roles WHERE role = 'admin' ORDER BY user_id LIMIT 1)
FROM (VALUES ('work-wanted'), ('work-offered')) s(section)
CROSS JOIN (VALUES ('సెక్యూరిటీ గార్డు'), ('సాఫ్ట్వేర్ ఇంజనీర్'), ('షాప్ కీపర్'), ('శాశ్వత డ్రైవర్'), ('టీచర్'), ('ఆఫీస్ స్టాఫ్')) n(name)
UNION ALL
SELECT s.section, n.name, (SELECT user_id FROM public.user_roles WHERE role = 'admin' ORDER BY user_id LIMIT 1)
FROM (VALUES ('service-providers'), ('service-wanted')) s(section)
CROSS JOIN (VALUES ('ప్లంబర్'), ('ఎలక్ట్రీషియన్'), ('ఏసీ మెకానిక్'), ('కార్పెంటర్'), ('మేసన్'), ('వెల్డర్'), ('వాటర్ ప్రూఫింగ్'), ('హౌస్ క్లీనింగ్')) n(name)
ON CONFLICT (section, normalized_name) DO NOTHING;

-- "మేస్త్రీ" and the new "మేసన్" are the same service; keep one name in the service lists.
DELETE FROM public.discovery_categories WHERE section IN ('service-providers', 'service-wanted') AND name = 'మేస్త్రీ';
DELETE FROM public.discovery_categories WHERE section IN ('work-wanted', 'work-offered') AND name = 'డ్రైవర్';

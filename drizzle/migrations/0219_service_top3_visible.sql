-- "ఈ ప్రాంతంలో సేవలు": the first 3 providers of every category show their name and phone to everyone,
-- guests included. Everyone after them stays locked (only category and area leave the server) until a bell is rung.
-- Providers who chose hide name / hide phone are never revealed; the next eligible provider takes the slot.
DROP FUNCTION IF EXISTS public.list_service_priority(text, text);

CREATE FUNCTION public.list_service_priority(_area text, _category text DEFAULT ''::text)
 RETURNS TABLE(id text, source text, category text, area text, priority integer, shown boolean, name text, phone text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'ACCOUNT_REQUIRED'; END IF;
  RETURN QUERY
  WITH base AS (
    SELECT w.id, w.source, w.category, w.area,
      CASE WHEN w.source = 'provider' THEN w.id::uuid
        WHEN w.source = 'entry' THEN (SELECT e.user_id FROM public.free_work_entries e WHERE e.id = w.id::uuid)
        WHEN w.source = 'post' THEN (SELECT p.user_id FROM public.posts p WHERE p.id = w.id::uuid) END AS owner
    FROM public.list_free_work('service-providers', left(coalesce(_area, ''), 80), left(coalesce(_category, ''), 80)) w
  ), ranked AS (
    SELECT b.*, public.free_work_category(b.category) AS cat_key,
      coalesce(public.service_priority_position(b.owner, b.area), 0) AS pos,
      pr.full_name, public.mobile10(pr.phone) AS mobile,
      (pr.id IS NOT NULL AND NOT coalesce(pr.hide_phone, false) AND NOT coalesce(pr.hide_name, false)
        AND public.mobile10(pr.phone) ~ '^[6-9][0-9]{9}$' AND char_length(trim(coalesce(pr.full_name, ''))) >= 2) AS eligible
    FROM base b LEFT JOIN public.profiles pr ON pr.id = b.owner
  ), one_per_person AS (
    -- The same person can appear as a provider profile and a free-work entry; they take only one of the 3 slots.
    SELECT r.*, row_number() OVER (PARTITION BY r.cat_key, r.owner ORDER BY (r.pos = 0), r.pos, r.id) AS dup
    FROM ranked r
  ), numbered AS (
    SELECT o.*, CASE WHEN o.eligible AND o.dup = 1
      THEN row_number() OVER (PARTITION BY o.cat_key, (o.eligible AND o.dup = 1) ORDER BY (o.pos = 0), o.pos, o.id) END AS slot
    FROM one_per_person o
  )
  SELECT n.id, n.source, n.category, n.area, n.pos,
    coalesce(n.slot <= 3, false),
    CASE WHEN n.slot <= 3 THEN left(trim(n.full_name), 80) END,
    CASE WHEN n.slot <= 3 THEN n.mobile END
  FROM numbered n
  ORDER BY coalesce(n.slot <= 3, false) DESC, n.slot NULLS LAST, (n.pos = 0), n.pos, n.id;
END $function$;

REVOKE ALL ON FUNCTION public.list_service_priority(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_service_priority(text, text) TO anon, authenticated, service_role;

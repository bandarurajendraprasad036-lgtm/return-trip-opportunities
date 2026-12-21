-- 1. Admin search across every saved directory contact and every member: name, mobile (partial, +91/spaces ignored),
--    village/area, category, profession/service, Gmail. Every typed word must match; case-insensitive; total count.
-- 2. Competition poster + banner + WhatsApp share text: public-readable setting `competition_promo`.
-- 3. Public `site-posters` bucket for the poster; only the admin can upload, replace or delete. Files are stored as uploaded.

CREATE OR REPLACE FUNCTION public.admin_search_contacts(_q text, _limit integer DEFAULT 200)
 RETURNS TABLE(name text, phone text, category text, town text, detail text, email text, source text, user_id uuid, total bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  clean text := lower(left(trim(regexp_replace(coalesce(_q, ''), '\s+', ' ', 'g')), 80));
  digits text := regexp_replace(lower(left(coalesce(_q, ''), 80)), '[\s+()\-]', '', 'g');
  words text[];
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY' USING ERRCODE = '42501'; END IF;
  IF char_length(clean) < 2 THEN RETURN; END IF;
  IF digits ~ '^[0-9]+$' THEN
    -- A typed number is compared with the bare 10-digit mobile, so "+91 98765", "98765-43" and "098765" all match.
    IF length(digits) > 10 AND digits LIKE '91%' THEN digits := substr(digits, 3); END IF;
    IF length(digits) > 10 AND digits LIKE '0%' THEN digits := substr(digits, 2); END IF;
    words := ARRAY[digits];
  ELSE
    -- "Lorry Owners" also finds "Lorry owner": a trailing plural s is ignored on longer words.
    words := ARRAY(SELECT CASE WHEN length(w) > 3 AND w ~ '[a-z]s$' THEN left(w, -1) ELSE w END
                   FROM unnest(string_to_array(clean, ' ')) w WHERE w <> '');
  END IF;

  RETURN QUERY
  WITH everyone AS (
    SELECT l.name::text AS name, right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) AS phone, l.category::text AS category,
           l.town::text AS town, concat_ws(' · ', nullif(l.vehicle_type, ''), nullif(l.contact_category, ''), nullif(l.district, '')) AS detail,
           NULL::text AS email, 'directory'::text AS source, NULL::uuid AS uid
      FROM public.village_listings l
     WHERE l.active
    UNION ALL
    SELECT coalesce(nullif(trim(pr.full_name), ''), nullif(trim(s.display_name), ''), 'పేరు ఇవ్వలేదు'),
           right(regexp_replace(coalesce(pr.phone, ''), '\D', '', 'g'), 10),
           coalesce(nullif(s.category, ''), nullif(s.service, '')), coalesce(nullif(s.town, ''), nullif(pr.location, '')),
           concat_ws(' · ', nullif(s.service, ''), nullif(s.display_name, '')), pr.email, 'member', pr.id
      FROM public.profiles pr
      LEFT JOIN LATERAL (SELECT sp.* FROM public.service_profiles sp WHERE sp.user_id = pr.id ORDER BY sp.published DESC LIMIT 1) s ON true
  ), matched AS (
    SELECT e.* FROM everyone e
     WHERE (SELECT bool_and(strpos(lower(concat_ws(' ', e.name, e.phone, e.category, e.town, e.detail, e.email)), w) > 0) FROM unnest(words) w)
  )
  SELECT m.name, m.phone, m.category, m.town, nullif(m.detail, ''), m.email, m.source, m.uid, count(*) OVER ()
    FROM matched m
   ORDER BY (m.source = 'member') DESC, lower(m.name), m.phone
   LIMIT least(greatest(coalesce(_limit, 200), 1), 500);
END $function$;

REVOKE ALL ON FUNCTION public.admin_search_contacts(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_search_contacts(text, integer) TO authenticated;

-- The poster/banner/share setting is shown to everyone, like the other home settings.
DROP POLICY IF EXISTS "settings readable" ON public.app_settings;
CREATE POLICY "settings readable" ON public.app_settings FOR SELECT
  USING (key = ANY (ARRAY['home_controls', 'payment_scanner_image', 'youtube_url', 'home_announcements', 'membership_plans',
                          'user_dashboard_script', 'competition_promo']) OR public.has_role(auth.uid(), 'admin'::app_role));

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('site-posters', 'site-posters', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

DROP POLICY IF EXISTS site_posters_admin_insert ON storage.objects;
DROP POLICY IF EXISTS site_posters_admin_update ON storage.objects;
DROP POLICY IF EXISTS site_posters_admin_delete ON storage.objects;
DROP POLICY IF EXISTS site_posters_admin_select ON storage.objects;
CREATE POLICY site_posters_admin_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'site-posters' AND public.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY site_posters_admin_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'site-posters' AND public.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY site_posters_admin_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'site-posters' AND public.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY site_posters_admin_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'site-posters' AND public.has_role(auth.uid(), 'admin'::app_role));

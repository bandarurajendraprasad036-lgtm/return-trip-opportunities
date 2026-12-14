-- Bells no longer send the admin a notice each time. The admin opens a small
-- "User Bell Notifications" box instead, which lists who rang. Posts and messages still notify.

DROP TRIGGER IF EXISTS admin_post_bell_notice ON public.post_bell_interests;
DROP TRIGGER IF EXISTS admin_vehicle_bell_notice ON public.vehicle_bell_demands;
DROP TRIGGER IF EXISTS admin_work_bell_notice ON public.free_work_interests;

UPDATE public.admin_activity_notices SET is_read = true
WHERE message = 'ప్రకటనకు గంట నమోదైంది' AND NOT is_read;

-- Who rang, newest first, across post, vehicle and work bells. Admins only.
CREATE OR REPLACE FUNCTION public.admin_recent_bells(_limit integer DEFAULT 100)
RETURNS TABLE(id uuid, kind text, actor_id uuid, full_name text, phone text, photo text, detail text, section text, post_id uuid, trip_date date, rang_at timestamp with time zone)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  RETURN QUERY
  WITH bells AS (
    SELECT b.id, 'post'::text kind, b.user_id, concat_ws(' · ', nullif(b.need, ''), nullif(b.area, '')) detail,
           coalesce(b.section, '') section, b.post_id, p.trip_date, b.created_at rang_at
    FROM public.post_bell_interests b LEFT JOIN public.posts p ON p.id = b.post_id
    UNION ALL
    SELECT d.id, 'vehicle', d.user_id,
           concat_ws(' · ', nullif(concat_ws(' → ', nullif(d.from_place, ''), nullif(d.to_place, '')), ''), nullif(d.vehicle_type, '')),
           coalesce(d.category, ''), d.post_id, d.trip_date, d.rang_at
    FROM public.vehicle_bell_demands d
    UNION ALL
    SELECT f.id, 'work', f.user_id, concat_ws(' · ', nullif(f.category, ''), nullif(f.area, '')),
           coalesce(f.section, ''),
           CASE WHEN f.source = 'post' AND f.entry_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN f.entry_id::uuid END,
           NULL::date, f.created_at
    FROM public.free_work_interests f
  )
  SELECT x.id, x.kind, x.user_id, coalesce(pr.full_name, ''), coalesce(pr.phone, ''),
         CASE WHEN coalesce(pr.photo_path, '') <> '' THEN pr.photo_path WHEN pr.public_photo ~ '^https://' THEN pr.public_photo ELSE '' END,
         x.detail, x.section, x.post_id, x.trip_date, x.rang_at
  FROM bells x LEFT JOIN public.profiles pr ON pr.id = x.user_id
  ORDER BY x.rang_at DESC
  LIMIT least(greatest(coalesce(_limit, 100), 1), 300);
END $function$;
REVOKE ALL ON FUNCTION public.admin_recent_bells(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_recent_bells(integer) TO authenticated, service_role;

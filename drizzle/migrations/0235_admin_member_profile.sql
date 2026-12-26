-- Admin: one member's full profile (work / business section, categories, vehicle, routes, service listing).
CREATE OR REPLACE FUNCTION public.admin_member_profile(_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY' USING ERRCODE = '42501'; END IF;
  RETURN (SELECT jsonb_build_object(
    'full_name', p.full_name, 'phone', p.phone, 'email', p.email, 'location', p.location, 'gender', p.gender,
    'work_category', p.work_category, 'vehicle_number', p.vehicle_number, 'regular_tons', p.regular_tons,
    'created_at', p.created_at,
    'member_kind', a.member_kind, 'occupation', a.occupation, 'category', a.category, 'categories', to_jsonb(coalesce(a.categories, '{}'::text[])),
    'completed_at', a.completed_at,
    'service', (SELECT jsonb_build_object('display_name', s.display_name, 'service', s.service, 'category', s.category, 'town', s.town, 'bio', s.bio, 'published', s.published)
                FROM public.service_profiles s WHERE s.user_id = p.id),
    'routes', coalesce((SELECT jsonb_agg(jsonb_build_object('from', r.from_place, 'to', r.to_place, 'vehicle', r.vehicle_type, 'tons', r.capacity_tons, 'enabled', r.enabled) ORDER BY r.created_at)
                FROM public.vehicle_route_preferences r WHERE r.user_id = p.id), '[]'::jsonb))
    FROM public.profiles p LEFT JOIN public.account_programs a ON a.user_id = p.id WHERE p.id = _user);
END $function$;
REVOKE EXECUTE ON FUNCTION public.admin_member_profile(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_member_profile(uuid) TO authenticated;

-- Category bell: one ring notifies up to 10 matching people (same town + category, other side of the section).
CREATE OR REPLACE FUNCTION public.mark_free_work_category_bell(_entry uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE e public.free_work_entries;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  SELECT * INTO e FROM public.free_work_entries WHERE id = _entry AND user_id = auth.uid();
  IF e.id IS NULL THEN RAISE EXCEPTION 'OWN_ENTRY_REQUIRED'; END IF;
  INSERT INTO public.free_work_interests (entry_id, source, user_id, section, category, area)
  VALUES (e.id::text, 'category', auth.uid(), e.section, e.category, e.area) ON CONFLICT DO NOTHING;
  IF char_length(coalesce(trim(e.category), '')) >= 2 AND char_length(coalesce(trim(e.area), '')) >= 2 THEN
    INSERT INTO public.free_work_notice_queue (user_id, entry_id, source)
    SELECT t.user_id, e.id::text || ':' || auth.uid()::text, 'bell'
    FROM (
      SELECT DISTINCT c.user_id FROM (
        SELECT s.user_id FROM public.service_profiles s
        WHERE e.section = 'service-wanted' AND s.published
          AND public.free_work_area_key(s.town) = public.free_work_area_key(e.area)
          AND public.free_work_category(coalesce(nullif(s.category, ''), s.service)) = public.free_work_category(e.category)
        UNION
        SELECT o.user_id FROM public.free_work_entries o
        WHERE o.section = public.free_work_opposite(e.section) AND o.created_at > now() - interval '1 month'
          AND public.free_work_area_key(o.area) = public.free_work_area_key(e.area)
          AND public.free_work_category(o.category) = public.free_work_category(e.category)
      ) c
      WHERE c.user_id <> auth.uid() AND public.account_allowed(c.user_id)
    ) t
    ORDER BY random() LIMIT 10
    ON CONFLICT DO NOTHING;
  END IF;
  IF e.section = 'service-wanted' AND char_length(coalesce(trim(e.category), '')) >= 2 AND char_length(coalesce(trim(e.area), '')) >= 2
    AND NOT EXISTS (SELECT 1 FROM public.village_contact_pool(e.area, 'service', e.category)) THEN
    PERFORM public.start_community_ask(auth.uid(), e.area, 'service', e.category);
  END IF;
END $function$;

-- Only someone this bell actually notified gets the ringer's name and number.
CREATE OR REPLACE FUNCTION public.bell_notice_contact(_notification uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object('name', coalesce(nullif(trim(p.full_name), ''), 'Gayatri One సభ్యులు'),
    'phone', CASE WHEN NOT coalesce(p.hide_phone, false) AND p.phone ~ '^[6-9][0-9]{9}$' THEN p.phone END)
  FROM public.free_work_notice_queue q
  JOIN public.profiles p ON p.id::text = split_part(q.entry_id, ':', 2)
  WHERE auth.uid() IS NOT NULL AND q.notification_id = _notification AND q.user_id = auth.uid() AND q.source = 'bell'
    AND public.account_allowed(auth.uid()) AND public.account_allowed(p.id)
  LIMIT 1
$function$;
REVOKE EXECUTE ON FUNCTION public.bell_notice_contact(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bell_notice_contact(uuid) TO authenticated;

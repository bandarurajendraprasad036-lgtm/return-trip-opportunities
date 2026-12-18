-- A "service wanted" bell (e.g. Mason) in an area with no saved numbers now asks the community, like an empty number search.
-- The request also reaches members whose service profile or posts are in that area, plus the admins,
-- and the person who asked gets a notice that the request went out (the 3 numbers appear under it as they arrive).

CREATE OR REPLACE FUNCTION public.community_asked_message(_category text, _sent integer)
 RETURNS text LANGUAGE sql IMMUTABLE AS $function$
  SELECT format('మీ ప్రాంతంలో %s నంబర్లు ఇంకా లేవు. మీ ప్రాంతంలోని %s మంది గాయత్రి వన్ సభ్యులను అడిగాము. 3 నంబర్లు రాగానే మళ్ళీ గంట మోగుతుంది.', _category, _sent)
$function$;

CREATE OR REPLACE FUNCTION public.start_community_ask(_me uuid, _town text, _kind text, _category text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE key_ text := public.free_work_area_key(_town); existing public.community_asks; ask uuid; requester_name text; sent integer := 0;
BEGIN
  IF _me IS NULL OR NOT public.account_allowed(_me) OR char_length(coalesce(key_, '')) < 2 THEN RETURN NULL; END IF;
  SELECT * INTO existing FROM public.community_asks
  WHERE requester = _me AND area_key = key_ AND kind = _kind AND lower(category) = lower(_category) AND created_at > now() - interval '24 hours'
  ORDER BY created_at DESC LIMIT 1;
  IF existing.id IS NOT NULL THEN RETURN jsonb_build_object('ask', existing.id, 'notified', existing.notified, 'existing', true); END IF;
  IF (SELECT count(*) FROM public.community_asks WHERE requester = _me AND created_at > now() - interval '24 hours') >= 5 THEN
    RETURN jsonb_build_object('limited', true);
  END IF;
  SELECT coalesce(nullif(trim(full_name), ''), 'ఒక సభ్యుడు') INTO requester_name FROM public.profiles WHERE id = _me;
  INSERT INTO public.community_asks (requester, town, area_key, kind, category)
  VALUES (_me, left(_town, 80), key_, _kind, left(_category, 40)) RETURNING id INTO ask;

  WITH audience AS (
    SELECT pr.id FROM public.profiles pr WHERE public.free_work_area_key(pr.location) = key_
    UNION SELECT s.user_id FROM public.service_profiles s WHERE s.published AND public.free_work_area_key(s.town) = key_
    UNION SELECT e.user_id FROM public.free_work_entries e WHERE public.free_work_area_key(e.area) = key_
    UNION SELECT r.user_id FROM public.user_roles r WHERE r.role = 'admin'
  ), picked AS (
    SELECT a.id FROM audience a
    WHERE a.id IS NOT NULL AND a.id <> _me AND public.account_allowed(a.id)
      AND NOT EXISTS (SELECT 1 FROM public.community_notice_mutes m WHERE m.user_id = a.id)
    LIMIT 300
  )
  INSERT INTO public.notifications (user_id, message, community_ask)
  SELECT p.id, public.community_ask_message(left(_town, 80), coalesce(requester_name, 'ఒక సభ్యుడు'), left(_category, 40)), ask FROM picked p;
  GET DIAGNOSTICS sent = ROW_COUNT;
  UPDATE public.community_asks SET notified = sent WHERE id = ask;
  INSERT INTO public.notifications (user_id, message, community_ready) VALUES (_me, public.community_asked_message(left(_category, 40), sent), ask);
  RETURN jsonb_build_object('ask', ask, 'notified', sent, 'existing', false);
END $function$;
REVOKE EXECUTE ON FUNCTION public.start_community_ask(uuid, text, text, text) FROM PUBLIC, anon, authenticated;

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
  IF e.section = 'service-wanted' AND char_length(coalesce(trim(e.category), '')) >= 2 AND char_length(coalesce(trim(e.area), '')) >= 2
    AND NOT EXISTS (SELECT 1 FROM public.village_contact_pool(e.area, 'service', e.category)) THEN
    PERFORM public.start_community_ask(auth.uid(), e.area, 'service', e.category);
  END IF;
END $function$;

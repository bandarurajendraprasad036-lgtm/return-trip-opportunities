-- Return-vehicle alerts are free for every account's first month; afterwards the normal subscription rule applies automatically.

CREATE OR REPLACE FUNCTION public.route_alert_access(_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_paid_bell(_user)
    OR (public.account_allowed(_user) AND EXISTS (SELECT 1 FROM public.profiles WHERE id = _user AND created_at > now() - interval '1 month'))
$$;
REVOKE ALL ON FUNCTION public.route_alert_access(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.route_alert_access(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.dispatch_approximate_route_alerts() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE q public.approximate_route_alerts; p public.posts; notice uuid; total integer := 0; previous text := coalesce(current_setting('app.bell_notice', true), '');
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'SERVICE_ONLY'; END IF;
  FOR q IN SELECT * FROM public.approximate_route_alerts WHERE processed_at IS NULL ORDER BY created_at LIMIT 100 FOR UPDATE SKIP LOCKED LOOP
    SELECT * INTO p FROM public.posts WHERE id = q.post_id;
    IF p.id IS NULL OR NOT public.post_listing_visible(p) OR NOT public.route_alert_access(q.user_id) OR NOT public.bell_route_within_radius(p.id, NULL, q.user_id)
       OR NOT EXISTS (SELECT 1 FROM public.vehicle_route_preferences WHERE id = q.route_id AND user_id = q.user_id AND enabled AND lower(trim(vehicle_type)) = lower(trim(p.vehicle_type))) THEN
      UPDATE public.approximate_route_alerts SET processed_at = now() WHERE id = q.id; CONTINUE;
    END IF;
    PERFORM 1 FROM public.profiles WHERE id = q.user_id FOR UPDATE;
    IF NOT public.can_notify(q.user_id) THEN CONTINUE; END IF;
    IF EXISTS (SELECT 1 FROM public.notifications WHERE user_id = q.user_id AND (post_id = p.id OR matched_post_id = p.id)) THEN
      UPDATE public.approximate_route_alerts SET processed_at = now() WHERE id = q.id; CONTINUE;
    END IF;
    PERFORM set_config('app.bell_notice', 'owner', true);
    notice := NULL;
    INSERT INTO public.notifications (user_id, post_id, message) VALUES (q.user_id, p.id, public.vehicle_bell_route(p.from_place, p.to_place)) RETURNING id INTO notice;
    IF notice IS NOT NULL THEN UPDATE public.approximate_route_alerts SET processed_at = now(), notification_id = notice WHERE id = q.id; total := total + 1; END IF;
  END LOOP;
  PERFORM set_config('app.bell_notice', previous, true);
  RETURN total;
END $function$;

CREATE OR REPLACE FUNCTION public.notification_delivery_allowed(_user uuid, _notice uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT (auth.uid() = _user OR auth.role() = 'service_role')
    AND (public.paid_alert_ready(_user) OR public.route_alert_access(_user) OR EXISTS (SELECT 1 FROM public.free_work_notice_queue WHERE user_id = _user AND notification_id = _notice))
    AND EXISTS (SELECT 1 FROM public.notifications n WHERE n.id = _notice AND n.user_id = _user
      AND (n.chat_message_id IS NULL OR EXISTS (SELECT 1 FROM public.messages m WHERE m.id = n.chat_message_id AND m.receiver_id = _user AND public.account_allowed(m.sender_id) AND public.account_allowed(m.receiver_id)))
      AND (NOT n.vehicle_bell OR (public.route_alert_access(_user) AND public.bell_route_within_radius(n.post_id, n.bell_demand, n.bell_actor)))
      AND (NOT EXISTS (SELECT 1 FROM public.posts p WHERE p.id IN (n.post_id, n.matched_post_id) AND p.module = 'vehicle')
        OR (public.route_alert_access(_user) AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id IN (n.post_id, n.matched_post_id) AND p.module = 'vehicle' AND public.bell_route_within_radius(p.id, NULL, _user)))));
$function$;

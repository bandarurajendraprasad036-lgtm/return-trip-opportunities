-- Strict bell rule: a notice rings (in the app and on the phone) ONLY when it is a real match
-- (vehicle bell, matched post, 25% route alert, bell on the member's own post) or an explicit admin bell alert.
-- Everything else (general messages, awards, referrals, reviews...) is a silent screen notice.
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS admin_bell boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.admin_broadcast(_message text)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE p record; sent integer:=0; BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  IF length(trim(_message))<1 OR length(_message)>1000 THEN RAISE EXCEPTION 'INVALID_MESSAGE'; END IF;
  FOR p IN SELECT id FROM public.profiles WHERE public.can_notify(id) LOOP
    INSERT INTO public.notifications(user_id,message,admin_bell) VALUES(p.id,trim(_message),true); sent:=sent+1;
  END LOOP;
  RETURN sent;
END $function$;

CREATE OR REPLACE FUNCTION public.notice_sound(_notice uuid)
 RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN n.id IS NULL THEN 'silent'
    WHEN n.admin_bell THEN 'force'
    WHEN NOT (n.vehicle_bell OR n.return_route_post IS NOT NULL OR n.matched_post_id IS NOT NULL OR n.post_id IS NOT NULL) THEN 'silent'
    WHEN NOT (n.vehicle_bell OR n.return_route_post IS NOT NULL) THEN 'choice'
    WHEN public.plan_tier(n.user_id) = 'p749' THEN 'force'
    WHEN n.bell_actor IS NOT NULL AND public.plan_tier(n.bell_actor) = 'p749' THEN 'force'
    WHEN coalesce((SELECT vehicle_bell_sound FROM public.notification_preferences WHERE user_id = n.user_id), false) THEN 'choice'
    ELSE 'silent'
  END
  FROM (SELECT 1) one
  LEFT JOIN public.notifications n ON n.id = _notice AND (n.user_id = auth.uid() OR auth.role() = 'service_role')
$function$;

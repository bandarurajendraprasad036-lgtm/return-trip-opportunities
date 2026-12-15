-- Local goods vehicle bells no longer need both "from" and "to": one area/town name is enough (the member's
-- saved town when none is typed). Local trips are stored with from = to, the same rule the app uses to tell
-- local goods apart from return trips. Returns and cars still need both places.
CREATE OR REPLACE FUNCTION public.ring_vehicle_demand(_post uuid DEFAULT NULL::uuid, _category text DEFAULT NULL::text, _from text DEFAULT NULL::text, _to text DEFAULT NULL::text, _vehicle text DEFAULT NULL::text, _name_consent boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  caller uuid := auth.uid();
  p public.posts;
  target uuid;
  cat text;
  f text;
  t text;
  v text;
  raw_v text;
BEGIN PERFORM public.consume_daily_bell();
  IF auth.uid() IS NULL OR (NOT public.has_paid_bell(auth.uid()) AND NOT public.has_role(auth.uid(), 'admin')) THEN
    RAISE EXCEPTION 'SUBSCRIPTION_REQUIRED';
  END IF;
  IF NOT public.profile_ready_for_actions(auth.uid()) THEN
    RAISE EXCEPTION 'PROFILE_REQUIRED';
  END IF;
  IF caller IS NULL OR NOT public.account_allowed(caller) THEN
    RAISE EXCEPTION 'SIGN_IN_REQUIRED';
  END IF;
  IF _post IS NULL AND NOT public.vehicle_contact_access(caller) THEN
    RAISE EXCEPTION 'PAID_BELL_REQUIRED';
  END IF;
  IF _post IS NOT NULL THEN
    SELECT * INTO p FROM public.posts WHERE id = _post AND module = 'vehicle';
    IF p.id IS NULL THEN
      RAISE EXCEPTION 'POST_UNAVAILABLE';
    END IF;
    target := public.ring_post(_post);
    f := coalesce(p.from_place, '');
    t := coalesce(p.to_place, '');
    raw_v := coalesce(p.vehicle_type, '');
    v := coalesce(nullif(trim(coalesce(_vehicle, '')), ''), raw_v);
    cat := CASE
      WHEN lower(raw_v) IN ('car', 'innova', 'swift dzire', 'ertiga', 'bolero', 'suv', 'sedan', 'hatchback', 'taxi') THEN 'cars'
      WHEN lower(trim(f)) = lower(trim(t)) THEN 'goods'
      ELSE 'returns'
    END;
  ELSE
    cat := _category;
    f := trim(coalesce(_from, ''));
    t := trim(coalesce(_to, ''));
    v := trim(coalesce(_vehicle, ''));
    IF cat = 'goods' THEN
      f := coalesce(nullif(f, ''), nullif(t, ''), (SELECT nullif(trim(coalesce(pr.location, '')), '') FROM public.profiles pr WHERE pr.id = caller), '');
      t := f;
      v := coalesce(nullif(v, ''), 'లోకల్ గూడ్స్ వాహనం');
    END IF;
  END IF;
  IF cat IS NULL OR cat NOT IN ('goods', 'returns', 'cars') OR f = '' OR t = '' OR v = '' OR length(f) > 80 OR length(t) > 80 OR length(v) > 100 THEN
    RAISE EXCEPTION 'VEHICLE_ROUTE_REQUIRED';
  END IF;
  INSERT INTO public.vehicle_bell_demands(user_id, post_id, category, display_name, from_place, to_place, vehicle_type)
  VALUES (caller, _post, cat, '', f, t, v)
  ON CONFLICT DO NOTHING;
  RETURN target;
END
$function$;

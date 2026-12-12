-- Return vehicles are found from towns in between their start and end, in the travel direction, optionally on a date.

-- Position of point P along A->B (t: 0 at A, 1 at B) and its distance in km from the A-B segment.
CREATE OR REPLACE FUNCTION public.route_position(alat float8, alng float8, blat float8, blng float8, plat float8, plng float8, OUT t float8, OUT off_km float8)
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE kx float8 := 111.32 * cos(radians((alat + blat) / 2)); ky float8 := 110.57;
  vx float8 := (blng - alng) * kx; vy float8 := (blat - alat) * ky;
  px float8 := (plng - alng) * kx; py float8 := (plat - alat) * ky;
  len2 float8 := vx * vx + vy * vy; tc float8;
BEGIN
  t := CASE WHEN len2 > 0 THEN (px * vx + py * vy) / len2 ELSE 0 END;
  tc := greatest(0, least(1, t));
  off_km := sqrt((px - tc * vx) ^ 2 + (py - tc * vy) ^ 2);
END $$;

-- True when the searched trip S->T lies inside the vehicle's corridor A->B and runs the same way.
CREATE OR REPLACE FUNCTION public.route_covers_segment(alat float8, alng float8, blat float8, blng float8, slat float8, slng float8, tlat float8, tlng float8)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE s record; e record; len_km float8; width float8;
BEGIN
  IF alat IS NULL OR blat IS NULL OR slat IS NULL OR tlat IS NULL THEN RETURN false; END IF;
  len_km := sqrt(((blng - alng) * 111.32 * cos(radians((alat + blat) / 2))) ^ 2 + ((blat - alat) * 110.57) ^ 2);
  IF len_km < 5 THEN RETURN false; END IF;
  -- Roads bend away from the straight line; the corridor widens with the trip length.
  width := greatest(25, len_km * 0.12);
  s := public.route_position(alat, alng, blat, blng, slat, slng);
  e := public.route_position(alat, alng, blat, blng, tlat, tlng);
  RETURN s.off_km <= width AND e.off_km <= width AND s.t >= -0.1 AND e.t <= 1.15 AND e.t > s.t;
END $$;

-- Real road path of each vehicle post, saved by the server from the free OSRM router (flattened lat,lng pairs).
CREATE TABLE IF NOT EXISTS public.vehicle_post_paths (
  post_id uuid PRIMARY KEY REFERENCES public.posts(id) ON DELETE CASCADE,
  path float8[] NOT NULL CHECK (array_length(path, 1) BETWEEN 4 AND 2000 AND array_length(path, 1) % 2 = 0),
  km numeric, minutes integer,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.vehicle_post_paths ENABLE ROW LEVEL SECURITY;

-- Distance along the road path to the point nearest P, and how far P is from the road.
CREATE OR REPLACE FUNCTION public.path_position(_path float8[], plat float8, plng float8, OUT along_km float8, OUT off_km float8)
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE i integer; n integer := array_length(_path, 1) / 2; seg record; walked float8 := 0; seg_km float8;
BEGIN
  off_km := 'Infinity'; along_km := 0;
  FOR i IN 1 .. n - 1 LOOP
    seg := public.route_position(_path[2*i-1], _path[2*i], _path[2*i+1], _path[2*i+2], plat, plng);
    seg_km := sqrt(((_path[2*i+2] - _path[2*i]) * 111.32 * cos(radians((_path[2*i-1] + _path[2*i+1]) / 2))) ^ 2 + ((_path[2*i+1] - _path[2*i-1]) * 110.57) ^ 2);
    IF seg.off_km < off_km THEN off_km := seg.off_km; along_km := walked + greatest(0, least(1, seg.t)) * seg_km; END IF;
    walked := walked + seg_km;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.path_covers_segment(_path float8[], slat float8, slng float8, tlat float8, tlng float8)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE s record; e record;
BEGIN
  IF _path IS NULL OR slat IS NULL OR tlat IS NULL THEN RETURN false; END IF;
  s := public.path_position(_path, slat, slng);
  e := public.path_position(_path, tlat, tlng);
  RETURN s.off_km <= 20 AND e.off_km <= 25 AND e.along_km > s.along_km + 2;
END $$;

CREATE OR REPLACE FUNCTION public.vehicle_covers_segment(_post uuid, slat float8, slng float8, tlat float8, tlng float8)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN p.path IS NOT NULL THEN public.path_covers_segment(p.path, slat, slng, tlat, tlng)
    ELSE public.route_covers_segment(g.from_lat, g.from_lng, g.to_lat, g.to_lng, slat, slng, tlat, tlng) END
  FROM public.vehicle_post_points g LEFT JOIN public.vehicle_post_paths p ON p.post_id = g.post_id
  WHERE g.post_id = _post
$$;
REVOKE ALL ON FUNCTION public.vehicle_covers_segment(uuid, float8, float8, float8, float8) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.search_route_vehicles(_from_lat float8, _from_lng float8, _to_lat float8, _to_lng float8, _date date DEFAULT NULL)
RETURNS TABLE (post_id uuid, along float8)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, (public.route_position(g.from_lat, g.from_lng, g.to_lat, g.to_lng, _from_lat, _from_lng)).t
  FROM public.vehicle_post_points g JOIN public.posts p ON p.id = g.post_id
  WHERE p.module = 'vehicle' AND public.post_listing_visible(p) AND public.account_allowed(p.user_id)
    AND (_date IS NULL OR p.trip_date = _date OR (p.trip_date IS NULL AND _date = (now() AT TIME ZONE 'Asia/Kolkata')::date))
    AND public.vehicle_covers_segment(p.id, _from_lat, _from_lng, _to_lat, _to_lng)
  ORDER BY 2
  LIMIT 100
$$;
GRANT EXECUTE ON FUNCTION public.search_route_vehicles(float8, float8, float8, float8, date) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_vehicle_post_points(_post uuid, _from_lat double precision, _from_lng double precision, _to_lat double precision, _to_lng double precision)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE p public.posts; radius double precision;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  SELECT * INTO p FROM public.posts WHERE id = _post AND user_id = auth.uid() AND module = 'vehicle' FOR UPDATE;
  IF p.id IS NULL THEN RAISE EXCEPTION 'OWN_VEHICLE_POST_REQUIRED'; END IF;
  IF _from_lat IS NULL OR _from_lng IS NULL OR _to_lat IS NULL OR _to_lng IS NULL OR NOT (_from_lat BETWEEN -90 AND 90 AND _to_lat BETWEEN -90 AND 90 AND _from_lng BETWEEN -180 AND 180 AND _to_lng BETWEEN -180 AND 180) THEN
    RAISE EXCEPTION 'INVALID_COORDINATES';
  END IF;
  radius := public.straight_line_km(_from_lat, _from_lng, _to_lat, _to_lng) * 0.20;
  IF radius <= 0 THEN RAISE EXCEPTION 'DISTINCT_ENDPOINTS_REQUIRED'; END IF;
  IF EXISTS (SELECT 1 FROM public.vehicle_post_points WHERE post_id = _post) THEN RAISE EXCEPTION 'POINTS_ALREADY_REGISTERED'; END IF;
  INSERT INTO public.vehicle_post_points (post_id, user_id, from_lat, from_lng, to_lat, to_lng) VALUES (_post, auth.uid(), _from_lat, _from_lng, _to_lat, _to_lng);
  INSERT INTO public.vehicle_availability (post_id, user_id, available) VALUES (_post, auth.uid(), false) ON CONFLICT DO NOTHING;
  INSERT INTO public.approximate_route_alerts (user_id, route_id, post_id)
  SELECT r.user_id, r.id, p.id FROM public.vehicle_route_preferences r JOIN public.vehicle_route_points g ON g.route_id = r.id AND g.user_id = r.user_id
  WHERE r.enabled AND r.user_id <> p.user_id AND public.account_allowed(r.user_id)
    AND ((public.straight_line_km(_from_lat, _from_lng, g.from_lat, g.from_lng) <= radius AND public.straight_line_km(_to_lat, _to_lng, g.to_lat, g.to_lng) <= radius)
      OR public.route_covers_segment(_from_lat, _from_lng, _to_lat, _to_lng, g.from_lat, g.from_lng, g.to_lat, g.to_lng))
  ON CONFLICT (user_id, post_id) DO NOTHING;
END $function$;

-- Called by the server right after the real road path is saved, to reach saved routes along curved roads.
CREATE OR REPLACE FUNCTION public.enqueue_path_route_alerts(_post uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.posts; added integer;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'SERVICE_ONLY'; END IF;
  SELECT * INTO p FROM public.posts WHERE id = _post AND module = 'vehicle';
  IF p.id IS NULL OR NOT public.post_listing_visible(p) THEN RETURN 0; END IF;
  INSERT INTO public.approximate_route_alerts (user_id, route_id, post_id)
  SELECT r.user_id, r.id, p.id FROM public.vehicle_route_preferences r JOIN public.vehicle_route_points g ON g.route_id = r.id AND g.user_id = r.user_id
  WHERE r.enabled AND r.user_id <> p.user_id AND public.account_allowed(r.user_id)
    AND public.vehicle_covers_segment(p.id, g.from_lat, g.from_lng, g.to_lat, g.to_lng)
  ON CONFLICT (user_id, post_id) DO NOTHING;
  GET DIAGNOSTICS added = ROW_COUNT;
  RETURN added;
END $$;
REVOKE ALL ON FUNCTION public.enqueue_path_route_alerts(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_path_route_alerts(uuid) TO service_role;

-- Saved routes between towns along a vehicle's way now ring too, not only identical start/end points.
CREATE OR REPLACE FUNCTION public.bell_route_within_radius(_post uuid, _demand uuid, _actor uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v record; d public.vehicle_bell_demands; typ text; vpost uuid;
BEGIN
  IF _actor IS NULL OR NOT public.profile_ready_for_actions(_actor) THEN RETURN false; END IF;
  IF _post IS NOT NULL THEN
    vpost := _post;
    SELECT g.*, p.vehicle_type INTO v FROM public.vehicle_post_points g JOIN public.posts p ON p.id = g.post_id WHERE p.id = _post;
  ELSE
    SELECT * INTO d FROM public.vehicle_bell_demands WHERE id = _demand;
    IF d.post_id IS NOT NULL THEN
      vpost := d.post_id;
      SELECT g.*, p.vehicle_type INTO v FROM public.vehicle_post_points g JOIN public.posts p ON p.id = g.post_id WHERE p.id = d.post_id;
    ELSE
      SELECT g.*, r.vehicle_type INTO v FROM public.vehicle_route_points g JOIN public.vehicle_route_preferences r ON r.id = g.route_id AND r.user_id = g.user_id
      WHERE r.user_id = d.user_id AND r.enabled AND lower(trim(r.from_place)) = lower(trim(d.from_place)) AND lower(trim(r.to_place)) = lower(trim(d.to_place))
        AND lower(trim(r.vehicle_type)) = lower(trim(d.vehicle_type)) LIMIT 1;
    END IF;
  END IF;
  IF NOT FOUND THEN RETURN false; END IF;
  typ := lower(trim(v.vehicle_type));
  IF coalesce(typ, '') = '' THEN RETURN false; END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.vehicle_route_points g JOIN public.vehicle_route_preferences r ON r.id = g.route_id AND r.user_id = g.user_id
    JOIN public.account_programs a ON a.user_id = r.user_id
    WHERE r.user_id = _actor AND r.enabled AND a.member_kind IN ('owner', 'business') AND lower(trim(r.vehicle_type)) = typ
      AND (public.route_endpoints_match(v.from_lat, v.from_lng, v.to_lat, v.to_lng, g.from_lat, g.from_lng, g.to_lat, g.to_lng)
        OR (vpost IS NOT NULL AND public.vehicle_covers_segment(vpost, g.from_lat, g.from_lng, g.to_lat, g.to_lng))
        OR (vpost IS NULL AND public.route_covers_segment(v.from_lat, v.from_lng, v.to_lat, v.to_lng, g.from_lat, g.from_lng, g.to_lat, g.to_lng))));
END $function$;

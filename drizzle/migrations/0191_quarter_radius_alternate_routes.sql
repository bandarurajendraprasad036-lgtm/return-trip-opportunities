-- Return-vehicle matching anywhere in India, kept identical for search, the map distances, the return bell list,
-- route alerts and bell ringing:
--  1. Radius = 25% of the searched trip's aerial distance (25 km per 100 km), never below 10 km for short trips.
--  2. A vehicle matches if ANY of its road routes covers the trip: the main OSRM route plus up to 3 alternates
--     (e.g. Hyderabad → Mancherial via Karimnagar → Rayapatnam → Luxettipet, or via Peddapalli → Godavarikhani).

CREATE OR REPLACE FUNCTION public.route_match_radius_km(slat double precision, slng double precision, tlat double precision, tlng double precision)
RETURNS double precision LANGUAGE sql IMMUTABLE AS $function$
  SELECT greatest(10, 0.25 * sqrt(((tlng - slng) * 111.32 * cos(radians((slat + tlat) / 2))) ^ 2 + ((tlat - slat) * 110.57) ^ 2))
$function$;

ALTER TABLE public.vehicle_post_paths ADD COLUMN IF NOT EXISTS alternates_checked boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.vehicle_post_alt_paths (
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  rank smallint NOT NULL CHECK (rank BETWEEN 1 AND 3),
  path double precision[] NOT NULL CHECK (array_length(path, 1) >= 4 AND array_length(path, 1) % 2 = 0),
  km numeric,
  minutes integer,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, rank)
);
ALTER TABLE public.vehicle_post_alt_paths ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vehicle_post_alt_paths FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.vehicle_post_alt_paths TO service_role;

-- Every saved road route of a vehicle: the main one first, then the alternates.
CREATE OR REPLACE FUNCTION public.vehicle_paths(_post uuid)
RETURNS SETOF double precision[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT path FROM public.vehicle_post_paths WHERE post_id = _post AND path IS NOT NULL
  UNION ALL
  SELECT path FROM (SELECT path, rank FROM public.vehicle_post_alt_paths WHERE post_id = _post ORDER BY rank) alt
$function$;

CREATE OR REPLACE FUNCTION public.vehicle_covers_segment(_post uuid, slat double precision, slng double precision, tlat double precision, tlng double precision)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT CASE WHEN EXISTS (SELECT 1 FROM public.vehicle_post_paths vp WHERE vp.post_id = _post AND vp.path IS NOT NULL)
    THEN EXISTS (SELECT 1 FROM public.vehicle_paths(_post) AS r(path) WHERE public.path_covers_segment(r.path, slat, slng, tlat, tlng))
    ELSE public.route_covers_segment(g.from_lat, g.from_lng, g.to_lat, g.to_lng, slat, slng, tlat, tlng) END
  FROM public.vehicle_post_points g
  WHERE g.post_id = _post
$function$;

CREATE OR REPLACE FUNCTION public.vehicle_covers_either_way(_post uuid, slat double precision, slng double precision, tlat double precision, tlng double precision)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE g public.vehicle_post_points; route double precision[]; s record; e record; width float8; has_path boolean := false;
BEGIN
  IF public.vehicle_covers_segment(_post, slat, slng, tlat, tlng) THEN RETURN true; END IF;
  SELECT * INTO g FROM public.vehicle_post_points WHERE post_id = _post;
  IF g.post_id IS NULL THEN RETURN false; END IF;
  width := public.route_match_radius_km(slat, slng, tlat, tlng);
  FOR route IN SELECT * FROM public.vehicle_paths(_post) LOOP
    has_path := true;
    s := public.path_position(route, slat, slng);
    e := public.path_position(route, tlat, tlng);
    IF s.off_km <= width AND e.off_km <= width AND s.along_km > e.along_km + 2 THEN RETURN true; END IF;
  END LOOP;
  IF has_path THEN RETURN false; END IF;
  RETURN public.route_covers_segment(g.to_lat, g.to_lng, g.from_lat, g.from_lng, slat, slng, tlat, tlng);
END $function$;

-- Aerial km from the searched start / end to the closest matching road route of this vehicle.
CREATE OR REPLACE FUNCTION public.vehicle_route_gaps(_post uuid, slat double precision, slng double precision, tlat double precision, tlng double precision,
  OUT start_gap_km double precision, OUT end_gap_km double precision)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE g public.vehicle_post_points; route double precision[]; s record; e record; best float8 := 'Infinity';
BEGIN
  FOR route IN SELECT * FROM public.vehicle_paths(_post) LOOP
    IF NOT public.path_covers_segment(route, slat, slng, tlat, tlng) THEN CONTINUE; END IF;
    s := public.path_position(route, slat, slng);
    e := public.path_position(route, tlat, tlng);
    IF s.off_km + e.off_km < best THEN best := s.off_km + e.off_km; start_gap_km := s.off_km; end_gap_km := e.off_km; END IF;
  END LOOP;
  IF best < 'Infinity' THEN RETURN; END IF;
  SELECT * INTO g FROM public.vehicle_post_points WHERE post_id = _post;
  IF g.post_id IS NULL THEN RETURN; END IF;
  start_gap_km := (public.route_position(g.from_lat, g.from_lng, g.to_lat, g.to_lng, slat, slng)).off_km;
  end_gap_km := (public.route_position(g.from_lat, g.from_lng, g.to_lat, g.to_lng, tlat, tlng)).off_km;
END $function$;

CREATE OR REPLACE FUNCTION public.search_route_vehicles(_from_lat double precision, _from_lng double precision, _to_lat double precision, _to_lng double precision, _date date DEFAULT NULL::date)
RETURNS TABLE(post_id uuid, along double precision, start_gap_km double precision, end_gap_km double precision, radius_km double precision)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT m.id, m.along, round((m.gaps).start_gap_km::numeric, 1)::float8, round((m.gaps).end_gap_km::numeric, 1)::float8,
    round(public.route_match_radius_km(_from_lat, _from_lng, _to_lat, _to_lng)::numeric, 0)::float8
  FROM (
    SELECT p.id, (public.route_position(g.from_lat, g.from_lng, g.to_lat, g.to_lng, _from_lat, _from_lng)).t AS along,
      public.vehicle_route_gaps(p.id, _from_lat, _from_lng, _to_lat, _to_lng) AS gaps
    FROM public.vehicle_post_points g JOIN public.posts p ON p.id = g.post_id
    WHERE p.module = 'vehicle' AND public.post_listing_visible(p) AND public.account_allowed(p.user_id)
      AND (_date IS NULL OR p.trip_date = _date OR (p.trip_date IS NULL AND _date = (now() AT TIME ZONE 'Asia/Kolkata')::date))
      AND public.vehicle_covers_segment(p.id, _from_lat, _from_lng, _to_lat, _to_lng)
    ORDER BY 2
    LIMIT 100
  ) m
  ORDER BY m.along
$function$;
GRANT EXECUTE ON FUNCTION public.search_route_vehicles(double precision, double precision, double precision, double precision, date) TO anon, authenticated, service_role;

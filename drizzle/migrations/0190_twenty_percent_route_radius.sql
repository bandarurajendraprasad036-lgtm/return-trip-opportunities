-- Item 7: return-vehicle matching anywhere in India uses a radius of 20% of the searched trip's aerial
-- distance (Siddipet → Bellampalli ≈ 150 km → 30 km), kept between 10 and 100 km. Search, route alerts, bell
-- radius checks and the return bell list all use the same three coverage functions.
CREATE OR REPLACE FUNCTION public.route_match_radius_km(slat double precision, slng double precision, tlat double precision, tlng double precision)
RETURNS double precision LANGUAGE sql IMMUTABLE AS $function$
  SELECT greatest(10, least(100, 0.2 * sqrt(((tlng - slng) * 111.32 * cos(radians((slat + tlat) / 2))) ^ 2 + ((tlat - slat) * 110.57) ^ 2)))
$function$;

CREATE OR REPLACE FUNCTION public.route_covers_segment(alat double precision, alng double precision, blat double precision, blng double precision, slat double precision, slng double precision, tlat double precision, tlng double precision)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $function$
DECLARE s record; e record; len_km float8; width float8;
BEGIN
  IF alat IS NULL OR blat IS NULL OR slat IS NULL OR tlat IS NULL THEN RETURN false; END IF;
  len_km := sqrt(((blng - alng) * 111.32 * cos(radians((alat + blat) / 2))) ^ 2 + ((blat - alat) * 110.57) ^ 2);
  IF len_km < 5 THEN RETURN false; END IF;
  width := public.route_match_radius_km(slat, slng, tlat, tlng);
  s := public.route_position(alat, alng, blat, blng, slat, slng);
  e := public.route_position(alat, alng, blat, blng, tlat, tlng);
  RETURN s.off_km <= width AND e.off_km <= width AND s.t >= -(width / len_km) AND e.t > s.t;
END $function$;

CREATE OR REPLACE FUNCTION public.path_covers_segment(_path double precision[], slat double precision, slng double precision, tlat double precision, tlng double precision)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $function$
DECLARE s record; e record; width float8;
BEGIN
  IF _path IS NULL OR slat IS NULL OR tlat IS NULL THEN RETURN false; END IF;
  width := public.route_match_radius_km(slat, slng, tlat, tlng);
  s := public.path_position(_path, slat, slng);
  e := public.path_position(_path, tlat, tlng);
  RETURN s.off_km <= width AND e.off_km <= width AND e.along_km > s.along_km + 2;
END $function$;

CREATE OR REPLACE FUNCTION public.vehicle_covers_either_way(_post uuid, slat double precision, slng double precision, tlat double precision, tlng double precision)
RETURNS boolean LANGUAGE plpgsql STABLE SET search_path TO 'public' AS $function$
DECLARE g public.vehicle_post_points; path double precision[]; s record; e record; width float8;
BEGIN
  IF public.vehicle_covers_segment(_post, slat, slng, tlat, tlng) THEN RETURN true; END IF;
  SELECT * INTO g FROM public.vehicle_post_points WHERE post_id = _post;
  IF g.post_id IS NULL THEN RETURN false; END IF;
  SELECT p.path INTO path FROM public.vehicle_post_paths p WHERE p.post_id = _post;
  IF path IS NOT NULL THEN
    width := public.route_match_radius_km(slat, slng, tlat, tlng);
    s := public.path_position(path, slat, slng);
    e := public.path_position(path, tlat, tlng);
    RETURN s.off_km <= width AND e.off_km <= width AND s.along_km > e.along_km + 2;
  END IF;
  RETURN public.route_covers_segment(g.to_lat, g.to_lng, g.from_lat, g.from_lng, slat, slng, tlat, tlng);
END $function$;

-- Search results also report how far the searched start and end are from the vehicle's road (aerial km),
-- e.g. "మంచిర్యాల నుండి బెల్లంపల్లి 20 కి.మీ.".
DROP FUNCTION IF EXISTS public.search_route_vehicles(double precision, double precision, double precision, double precision, date);
CREATE FUNCTION public.search_route_vehicles(_from_lat double precision, _from_lng double precision, _to_lat double precision, _to_lng double precision, _date date DEFAULT NULL::date)
RETURNS TABLE(post_id uuid, along double precision, start_gap_km double precision, end_gap_km double precision, radius_km double precision)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT p.id, (public.route_position(g.from_lat, g.from_lng, g.to_lat, g.to_lng, _from_lat, _from_lng)).t,
    round((CASE WHEN vp.path IS NOT NULL THEN (public.path_position(vp.path, _from_lat, _from_lng)).off_km ELSE (public.route_position(g.from_lat, g.from_lng, g.to_lat, g.to_lng, _from_lat, _from_lng)).off_km END)::numeric, 1)::float8,
    round((CASE WHEN vp.path IS NOT NULL THEN (public.path_position(vp.path, _to_lat, _to_lng)).off_km ELSE (public.route_position(g.from_lat, g.from_lng, g.to_lat, g.to_lng, _to_lat, _to_lng)).off_km END)::numeric, 1)::float8,
    round(public.route_match_radius_km(_from_lat, _from_lng, _to_lat, _to_lng)::numeric, 0)::float8
  FROM public.vehicle_post_points g JOIN public.posts p ON p.id = g.post_id LEFT JOIN public.vehicle_post_paths vp ON vp.post_id = g.post_id
  WHERE p.module = 'vehicle' AND public.post_listing_visible(p) AND public.account_allowed(p.user_id)
    AND (_date IS NULL OR p.trip_date = _date OR (p.trip_date IS NULL AND _date = (now() AT TIME ZONE 'Asia/Kolkata')::date))
    AND public.vehicle_covers_segment(p.id, _from_lat, _from_lng, _to_lat, _to_lng)
  ORDER BY 2
  LIMIT 100
$function$;
GRANT EXECUTE ON FUNCTION public.search_route_vehicles(double precision, double precision, double precision, double precision, date) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.list_vehicle_bell_contacts(_section text, _area text DEFAULT ''::text)
 RETURNS TABLE(id uuid, area text, need text, rang_at timestamp with time zone, own boolean, shown boolean, full_name text, phone text, photo text, trip_date date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
WITH a AS (SELECT auth.uid() AS me, coalesce(public.has_role(auth.uid(),'admin'),false) AS admin),
r AS (
 SELECT d.*, pr.full_name AS pname, pr.phone AS pphone, pr.photo_path, pr.public_photo,
  coalesce(a.me IS NOT NULL AND d.user_id=a.me,false) is_own, a.admin,
  coalesce((a.me IS NOT NULL AND d.user_id=a.me) OR a.admin OR coalesce(pr.public_bell_consent,false),false) vis,
  NOT public.contact_field_allowed(d.user_id,'name',true) hn, NOT public.contact_field_allowed(d.user_id,'phone',true) hp, NOT public.contact_field_allowed(d.user_id,'photo',true) hph
 FROM public.vehicle_bell_demands d CROSS JOIN a LEFT JOIN public.profiles pr ON pr.id=d.user_id
 WHERE _section IN ('goods','returns','cars') AND d.category=_section AND public.account_allowed(d.user_id)
  AND (d.post_id IS NULL OR EXISTS(SELECT 1 FROM public.posts p WHERE p.id=d.post_id AND public.post_listing_visible(p)))
  AND (_section<>'goods' OR d.rang_at+interval '1 day'>now())
  AND (trim(coalesce(_area,''))='' OR lower(trim(d.from_place))=lower(trim(_area))
   -- Return bells along a return vehicle's road (20% radius of the bell's trip), e.g. Siddipet → Bellampalli
   -- for a Hyderabad → Mancherial vehicle, show for that vehicle's towns too.
   OR (_section='returns' AND EXISTS (SELECT 1 FROM public.bell_demand_points bp JOIN public.posts vp ON vp.module='vehicle'
        WHERE bp.demand_id=d.id AND public.post_listing_visible(vp)
          AND (lower(trim(vp.from_place))=lower(trim(_area)) OR lower(trim(vp.to_place))=lower(trim(_area)))
          AND public.vehicle_covers_segment(vp.id, bp.from_lat, bp.from_lng, bp.to_lat, bp.to_lng))))
), s AS (
 SELECT r.*,
  CASE WHEN r.vis AND (r.admin OR NOT r.hn) THEN coalesce(r.pname,'') ELSE '' END n,
  CASE WHEN r.vis AND (r.admin OR NOT r.hp) THEN coalesce(r.pphone,'') ELSE '' END ph,
  CASE WHEN NOT (r.vis AND (r.admin OR NOT r.hph)) THEN '' WHEN coalesce(r.photo_path,'')<>'' THEN r.photo_path WHEN r.public_photo ~ '^https://' THEN r.public_photo ELSE '' END ft
 FROM r)
SELECT s.id, s.from_place||' → '||s.to_place, s.vehicle_type, s.rang_at, s.is_own, (s.n<>'' OR s.ph<>'' OR s.ft<>''), s.n, s.ph, s.ft, s.trip_date
FROM s ORDER BY s.rang_at DESC LIMIT 200 $function$;

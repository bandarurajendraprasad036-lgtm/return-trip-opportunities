-- Return vehicles across India: a search matches a vehicle when the searched start lies on (or
-- within 30 km of) its road, and the searched end lies within 30 km of its road or destination,
-- in the travel direction. E.g. Hyderabad → Mancherial matches Siddipet → Mandamarri / Bellampalli.

CREATE OR REPLACE FUNCTION public.path_covers_segment(_path double precision[], slat double precision, slng double precision, tlat double precision, tlng double precision)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $function$
DECLARE s record; e record;
BEGIN
  IF _path IS NULL OR slat IS NULL OR tlat IS NULL THEN RETURN false; END IF;
  s := public.path_position(_path, slat, slng);
  e := public.path_position(_path, tlat, tlng);
  RETURN s.off_km <= 30 AND e.off_km <= 30 AND e.along_km > s.along_km + 2;
END $function$;

-- Without a saved road path: a corridor around the straight line, 20% of the trip length (30–60 km),
-- since roads bend away from the straight line. The end may also be up to that far past the destination.
CREATE OR REPLACE FUNCTION public.route_covers_segment(alat double precision, alng double precision, blat double precision, blng double precision, slat double precision, slng double precision, tlat double precision, tlng double precision)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $function$
DECLARE s record; e record; len_km float8; width float8;
BEGIN
  IF alat IS NULL OR blat IS NULL OR slat IS NULL OR tlat IS NULL THEN RETURN false; END IF;
  len_km := sqrt(((blng - alng) * 111.32 * cos(radians((alat + blat) / 2))) ^ 2 + ((blat - alat) * 110.57) ^ 2);
  IF len_km < 5 THEN RETURN false; END IF;
  width := least(60, greatest(30, len_km * 0.2));
  s := public.route_position(alat, alng, blat, blng, slat, slng);
  e := public.route_position(alat, alng, blat, blng, tlat, tlng);
  RETURN s.off_km <= width AND e.off_km <= width AND s.t >= -(width / len_km) AND e.t > s.t;
END $function$;

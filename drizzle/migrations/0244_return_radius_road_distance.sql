-- Applied to Supabase on 2026-12-28. The 20% matching radius uses the driver's real road distance
-- (Hyderabad → Mancherial ≈ 247 km by road → ≈ 49 km radius). Posts use vehicle_post_paths.km; bells use
-- bell_demand_points.road_km (saved from OSRM by src/lib/route-paths.server.ts). Straight line only until it is known.
alter table public.bell_demand_points add column if not exists road_km double precision check (road_km is null or (road_km > 0 and road_km < 5000));

create or replace function public.driver_radius_km(_road_km double precision, alat double precision, alng double precision, blat double precision, blng double precision)
returns double precision language sql immutable set search_path to 'public' as $$
  select greatest(10, 0.20 * coalesce(nullif(_road_km, 0), public.straight_line_km(alat, alng, blat, blng)))
$$;

create or replace function public.post_radius_km(_post uuid)
returns double precision language sql stable security definer set search_path to 'public' as $$
  select public.driver_radius_km((select vp.km::float8 from public.vehicle_post_paths vp where vp.post_id = _post), g.from_lat, g.from_lng, g.to_lat, g.to_lng)
  from public.vehicle_post_points g where g.post_id = _post
$$;

create or replace function public.path_covers_segment_within(_path double precision[], slat double precision, slng double precision, tlat double precision, tlng double precision, _width double precision)
returns boolean language plpgsql immutable as $function$
declare s record; e record;
begin
  if _path is null or slat is null or tlat is null or _width is null then return false; end if;
  s := public.path_position(_path, slat, slng);
  e := public.path_position(_path, tlat, tlng);
  return s.off_km <= _width and e.off_km <= _width and e.along_km > s.along_km + 2;
end $function$;

create or replace function public.route_covers_segment_within(alat double precision, alng double precision, blat double precision, blng double precision, slat double precision, slng double precision, tlat double precision, tlng double precision, _width double precision)
returns boolean language plpgsql immutable as $function$
declare s record; e record; len_km float8;
begin
  if alat is null or blat is null or slat is null or tlat is null or _width is null then return false; end if;
  len_km := sqrt(((blng - alng) * 111.32 * cos(radians((alat + blat) / 2))) ^ 2 + ((blat - alat) * 110.57) ^ 2);
  if len_km < 5 then return false; end if;
  s := public.route_position(alat, alng, blat, blng, slat, slng);
  e := public.route_position(alat, alng, blat, blng, tlat, tlng);
  return s.off_km <= _width and e.off_km <= _width and s.t >= -(_width / len_km) and e.t > s.t;
end $function$;

create or replace function public.vehicle_covers_segment(_post uuid, slat double precision, slng double precision, tlat double precision, tlng double precision)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select case when exists (select 1 from public.vehicle_post_paths vp where vp.post_id = _post and vp.path is not null)
    then exists (select 1 from public.vehicle_paths(_post) as r(path) where public.path_covers_segment_within(r.path, slat, slng, tlat, tlng, public.post_radius_km(_post)))
    else public.route_covers_segment_within(g.from_lat, g.from_lng, g.to_lat, g.to_lng, slat, slng, tlat, tlng, public.post_radius_km(_post)) end
  from public.vehicle_post_points g
  where g.post_id = _post
$$;

create or replace function public.vehicle_covers_either_way(_post uuid, slat double precision, slng double precision, tlat double precision, tlng double precision)
returns boolean language plpgsql stable security definer set search_path to 'public' as $function$
declare g public.vehicle_post_points; route double precision[]; s record; e record; width float8; has_path boolean := false;
begin
  if public.vehicle_covers_segment(_post, slat, slng, tlat, tlng) then return true; end if;
  select * into g from public.vehicle_post_points where post_id = _post;
  if g.post_id is null then return false; end if;
  width := public.post_radius_km(_post);
  for route in select * from public.vehicle_paths(_post) loop
    has_path := true;
    s := public.path_position(route, slat, slng);
    e := public.path_position(route, tlat, tlng);
    if s.off_km <= width and e.off_km <= width and s.along_km > e.along_km + 2 then return true; end if;
  end loop;
  if has_path then return false; end if;
  return public.route_covers_segment_within(g.to_lat, g.to_lng, g.from_lat, g.from_lng, slat, slng, tlat, tlng, width);
end $function$;

create or replace function public.vehicle_bell_near(_demand uuid, _lat double precision, _lng double precision)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select _lat is not null and _lng is not null and exists (
    select 1 from public.bell_demand_points bp
    where bp.demand_id = _demand
      and public.straight_line_km(bp.from_lat, bp.from_lng, bp.to_lat, bp.to_lng) > 0
      and least(public.straight_line_km(_lat, _lng, bp.to_lat, bp.to_lng), public.straight_line_km(_lat, _lng, bp.from_lat, bp.from_lng))
        <= 0.20 * coalesce(nullif(bp.road_km, 0), public.straight_line_km(bp.from_lat, bp.from_lng, bp.to_lat, bp.to_lng)))
$$;

create or replace function public.search_route_vehicles(_from_lat double precision, _from_lng double precision, _to_lat double precision, _to_lng double precision, _date date default null::date)
returns table(post_id uuid, along double precision, start_gap_km double precision, end_gap_km double precision, radius_km double precision)
language sql stable security definer set search_path to 'public' as $function$
  select m.id, m.along, round((m.gaps).start_gap_km::numeric, 1)::float8, round((m.gaps).end_gap_km::numeric, 1)::float8,
    round(public.post_radius_km(m.id)::numeric, 0)::float8
  from (
    select p.id, (public.route_position(g.from_lat, g.from_lng, g.to_lat, g.to_lng, _from_lat, _from_lng)).t as along,
      public.vehicle_route_gaps(p.id, _from_lat, _from_lng, _to_lat, _to_lng) as gaps
    from public.vehicle_post_points g join public.posts p on p.id = g.post_id
    where p.module = 'vehicle' and public.post_listing_visible(p) and public.account_allowed(p.user_id)
      and (_date is null or p.trip_date = _date or (p.trip_date is null and _date = (now() at time zone 'Asia/Kolkata')::date))
      and public.vehicle_covers_segment(p.id, _from_lat, _from_lng, _to_lat, _to_lng)
    order by 2
    limit 100
  ) m
  order by m.along
$function$;

revoke all on function public.post_radius_km(uuid) from public;

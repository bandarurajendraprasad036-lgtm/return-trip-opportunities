-- Applied to Supabase on 2026-12-28.
-- 1. Return vehicles match customers within 20% of the driver's own trip around its destination or start.
-- 2. Vehicle & service posts and bells expire after 72 hours (goods bells keep 1 day); jobs stay 60 days.
-- 3. Members edit (safe fields only), close and delete their own posts through owner-checked functions.

create or replace function public.vehicle_bell_near(_demand uuid, _lat double precision, _lng double precision)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select _lat is not null and _lng is not null and exists (
    select 1 from public.bell_demand_points bp
    where bp.demand_id = _demand
      and public.straight_line_km(bp.from_lat, bp.from_lng, bp.to_lat, bp.to_lng) > 0
      and least(public.straight_line_km(_lat, _lng, bp.to_lat, bp.to_lng), public.straight_line_km(_lat, _lng, bp.from_lat, bp.from_lng))
        <= 0.20 * public.straight_line_km(bp.from_lat, bp.from_lng, bp.to_lat, bp.to_lng))
$$;

create or replace function public.route_match_radius_km(slat double precision, slng double precision, tlat double precision, tlng double precision)
returns double precision language sql immutable as $$
  select greatest(10, 0.20 * sqrt(((tlng - slng) * 111.32 * cos(radians((slat + tlat) / 2))) ^ 2 + ((tlat - slat) * 110.57) ^ 2))
$$;

create or replace function public.route_covers_segment(alat double precision, alng double precision, blat double precision, blng double precision, slat double precision, slng double precision, tlat double precision, tlng double precision)
returns boolean language plpgsql immutable as $function$
declare s record; e record; len_km float8; width float8;
begin
  if alat is null or blat is null or slat is null or tlat is null then return false; end if;
  len_km := sqrt(((blng - alng) * 111.32 * cos(radians((alat + blat) / 2))) ^ 2 + ((blat - alat) * 110.57) ^ 2);
  if len_km < 5 then return false; end if;
  -- 20% of the driver's own trip (250 km → 50 km), never under 10 km.
  width := greatest(10, 0.20 * len_km);
  s := public.route_position(alat, alng, blat, blng, slat, slng);
  e := public.route_position(alat, alng, blat, blng, tlat, tlng);
  return s.off_km <= width and e.off_km <= width and s.t >= -(width / len_km) and e.t > s.t;
end $function$;

create or replace function public.post_listing_visible(p posts, _at timestamp with time zone default now())
returns boolean language sql stable set search_path to 'public' as $$
  select p.status = 'active' and (p.visible_after is null or p.visible_after <= _at) and (p.job_expires_at is null or p.job_expires_at > _at)
    and case
      when p.module = 'job' and p.service_type = 'service' then p.created_at + interval '72 hours' > _at
      when p.module = 'job' then p.created_at + interval '60 days' > _at
      when p.module = 'vehicle' then p.created_at + interval '72 hours' > _at and case
        when lower(trim(coalesce(p.vehicle_type, ''))) not in ('car', 'cars', 'కారు', 'కార్లు', 'కార్') and trim(coalesce(p.from_place, '')) <> ''
          and lower(trim(p.from_place)) = lower(trim(coalesce(p.to_place, ''))) then p.created_at + interval '1 day' > _at
        else p.trip_date is not null and p.trip_date >= (_at at time zone 'Asia/Kolkata')::date end
      else true end
$$;

create or replace function public.list_anonymous_bell_board(_section text)
returns table(id uuid, source text, area text, need text) language plpgsql stable security definer set search_path to 'public' as $function$
begin
  if _section in ('goods', 'returns', 'cars') then
    return query select d.id, 'vehicle'::text, d.from_place || ' → ' || d.to_place, d.vehicle_type from public.vehicle_bell_demands d
      where d.category = _section and public.account_allowed(d.user_id)
        and (d.post_id is null or exists (select 1 from public.posts p where p.id = d.post_id and public.post_listing_visible(p)))
        and d.rang_at + case when _section = 'goods' then interval '1 day' else interval '72 hours' end > now()
      order by d.rang_at desc;
  else
    return query select i.id, 'post'::text, i.area, i.need from public.post_bell_interests i
      where i.section = _section and public.account_allowed(i.user_id)
        and i.created_at + case when _section in ('service-providers', 'service-wanted') then interval '72 hours' else interval '60 days' end > now()
        and (not exists (select 1 from public.posts p where p.id = i.post_id) or exists (select 1 from public.posts p where p.id = i.post_id and public.post_listing_visible(p)))
      order by i.created_at desc;
    if _section = 'service-providers' then
      return query select r.id, 'service'::text, r.area, r.service from public.service_requests r
        where public.account_allowed(r.user_id) and r.created_at + interval '72 hours' > now() order by r.created_at desc;
    end if;
  end if;
end $function$;

create or replace function public.list_vehicle_bell_contacts(_section text, _area text default ''::text)
returns table(id uuid, area text, need text, rang_at timestamp with time zone, own boolean, shown boolean, full_name text, phone text, photo text, trip_date date)
language sql stable security definer set search_path to 'public' as $function$
with a as (select auth.uid() as me, coalesce(public.has_role(auth.uid(), 'admin'), false) as admin),
r as (
 select d.*, pr.full_name as pname, pr.phone as pphone, pr.photo_path, pr.public_photo,
  coalesce(a.me is not null and d.user_id = a.me, false) is_own, a.admin,
  coalesce((a.me is not null and d.user_id = a.me) or a.admin or coalesce(pr.public_bell_consent, false), false) vis,
  not public.contact_field_allowed(d.user_id, 'name', true) hn, not public.contact_field_allowed(d.user_id, 'phone', true) hp, not public.contact_field_allowed(d.user_id, 'photo', true) hph
 from public.vehicle_bell_demands d cross join a left join public.profiles pr on pr.id = d.user_id
 where _section in ('goods', 'returns', 'cars') and d.category = _section and public.account_allowed(d.user_id)
  and (d.post_id is null or exists (select 1 from public.posts p where p.id = d.post_id and public.post_listing_visible(p)))
  and d.rang_at + case when _section = 'goods' then interval '1 day' else interval '72 hours' end > now()
  and (trim(coalesce(_area, '')) = '' or lower(trim(d.from_place)) = lower(trim(_area))
   or (_section = 'returns' and exists (select 1 from public.bell_demand_points bp join public.posts vp on vp.module = 'vehicle'
        where bp.demand_id = d.id and public.post_listing_visible(vp)
          and (lower(trim(vp.from_place)) = lower(trim(_area)) or lower(trim(vp.to_place)) = lower(trim(_area)))
          and public.vehicle_covers_segment(vp.id, bp.from_lat, bp.from_lng, bp.to_lat, bp.to_lng))))
), s as (
 select r.*,
  case when r.vis and (r.admin or not r.hn) then coalesce(r.pname, '') else '' end n,
  case when r.vis and (r.admin or not r.hp) then coalesce(r.pphone, '') else '' end ph,
  case when not (r.vis and (r.admin or not r.hph)) then '' when coalesce(r.photo_path, '') <> '' then r.photo_path when r.public_photo ~ '^https://' then r.public_photo else '' end ft
 from r)
select s.id, s.from_place || ' → ' || s.to_place, s.vehicle_type, s.rang_at, s.is_own, (s.n <> '' or s.ph <> '' or s.ft <> ''), s.n, s.ph, s.ft, s.trip_date
from s order by s.rang_at desc limit 200 $function$;

create or replace function public.list_free_work(_section text, _area text default ''::text, _category text default ''::text)
returns table(id text, source text, category text, area text) language sql stable security definer set search_path to 'public' as $function$
  select e.id::text, 'entry', e.category, e.area from public.free_work_entries e
  where e.section = _section and public.account_allowed(e.user_id)
    and e.created_at + case when _section in ('service-providers', 'service-wanted') then interval '72 hours' else interval '60 days' end > now()
    and (_area = '' or public.free_work_area_matches(e.area, _area))
    and (_category = '' or public.free_work_category(e.category) = public.free_work_category(_category))
  union all
  select p.id::text, 'post', coalesce(nullif(p.skill, ''), p.category, p.title), coalesce(p.location, '') from public.posts p
  where p.module = 'job' and public.post_listing_visible(p) and public.account_allowed(p.user_id)
    and _section = case when p.service_type = 'service' then case when p.kind = 'seeker' then 'service-providers' else 'service-wanted' end
      else case when p.kind = 'seeker' then 'work-wanted' else 'work-offered' end end
    and (_area = '' or public.free_work_area_matches(p.location, _area) or p.area_scope = 'country')
    and (_category = '' or public.free_work_category(coalesce(nullif(p.skill, ''), p.category, p.title)) = public.free_work_category(_category))
  union all
  select s.user_id::text, 'provider', coalesce(nullif(s.category, ''), s.service), s.town from public.service_profiles s
  where _section = 'service-providers' and s.published and public.account_allowed(s.user_id)
    and (_area = '' or public.free_work_area_key(s.town) = public.free_work_area_key(_area))
    and (_category = '' or public.free_work_category(coalesce(nullif(s.category, ''), s.service)) = public.free_work_category(_category));
$function$;

create or replace function public.list_area_bell_board_near(_section text, _area text, _lat double precision default null, _lng double precision default null)
returns table(id uuid, source text, area text, need text) language sql stable security definer set search_path to 'public' as $$
  select b.id, b.source, b.area, b.need from public.list_anonymous_bell_board(_section) b
  where trim(coalesce(_area, '')) = ''
    or (b.source <> 'vehicle' and lower(trim(b.area)) = lower(trim(_area)))
    or (b.source = 'vehicle' and exists (select 1 from public.vehicle_bell_demands d where d.id = b.id
      and (lower(trim(d.from_place)) = lower(trim(_area)) or lower(trim(d.to_place)) = lower(trim(_area)) or public.vehicle_bell_near(d.id, _lat, _lng))))
$$;

create or replace function public.list_vehicle_bell_contacts_near(_section text, _area text default ''::text, _lat double precision default null, _lng double precision default null)
returns table(id uuid, area text, need text, rang_at timestamp with time zone, own boolean, shown boolean, full_name text, phone text, photo text, trip_date date)
language sql stable security definer set search_path to 'public' as $$
  select c.* from public.list_vehicle_bell_contacts(_section, '') c
  where trim(coalesce(_area, '')) = ''
    or exists (select 1 from public.list_vehicle_bell_contacts(_section, _area) x where x.id = c.id)
    or exists (select 1 from public.vehicle_bell_demands d where d.id = c.id and (lower(trim(d.to_place)) = lower(trim(_area)) or public.vehicle_bell_near(d.id, _lat, _lng)))
$$;

revoke all on function public.vehicle_bell_near(uuid, double precision, double precision) from public;
grant execute on function public.list_area_bell_board_near(text, text, double precision, double precision) to anon, authenticated;
grant execute on function public.list_vehicle_bell_contacts_near(text, text, double precision, double precision) to anon, authenticated;

create or replace function public.update_own_post(_post uuid, _changes jsonb)
returns void language plpgsql security definer set search_path to 'public' as $function$
declare allowed text[] := array['title', 'skill', 'location', 'salary', 'contact_phone', 'description', 'vehicle_name', 'vehicle_type', 'from_place', 'to_place', 'trip_date', 'driver_name']; k text;
begin
  if auth.uid() is null or not public.account_allowed(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  if jsonb_typeof(_changes) is distinct from 'object' then raise exception 'BAD_CHANGES'; end if;
  for k in select jsonb_object_keys(_changes) loop
    if not (k = any(allowed)) then raise exception 'FIELD_NOT_ALLOWED'; end if;
    if jsonb_typeof(_changes -> k) not in ('string', 'null') or char_length(coalesce(_changes ->> k, '')) > 1000 then raise exception 'BAD_VALUE'; end if;
  end loop;
  if (_changes ? 'contact_phone') and coalesce(_changes ->> 'contact_phone', '') !~ '^(\+?91)?[6-9][0-9]{9}$|^$' then raise exception 'BAD_PHONE'; end if;
  update public.posts set
    title = case when _changes ? 'title' then left(_changes ->> 'title', 200) else title end,
    skill = case when _changes ? 'skill' then left(_changes ->> 'skill', 200) else skill end,
    location = case when _changes ? 'location' then left(_changes ->> 'location', 200) else location end,
    salary = case when _changes ? 'salary' then left(_changes ->> 'salary', 100) else salary end,
    contact_phone = case when _changes ? 'contact_phone' then nullif(_changes ->> 'contact_phone', '') else contact_phone end,
    description = case when _changes ? 'description' then left(_changes ->> 'description', 1000) else description end,
    vehicle_name = case when _changes ? 'vehicle_name' then left(_changes ->> 'vehicle_name', 100) else vehicle_name end,
    vehicle_type = case when _changes ? 'vehicle_type' then left(_changes ->> 'vehicle_type', 100) else vehicle_type end,
    from_place = case when _changes ? 'from_place' then left(_changes ->> 'from_place', 200) else from_place end,
    to_place = case when _changes ? 'to_place' then left(_changes ->> 'to_place', 200) else to_place end,
    trip_date = case when _changes ? 'trip_date' then nullif(_changes ->> 'trip_date', '')::date else trip_date end,
    driver_name = case when _changes ? 'driver_name' then left(_changes ->> 'driver_name', 100) else driver_name end
  where id = _post and user_id = auth.uid();
  if not found then raise exception 'NOT_OWNER'; end if;
end $function$;

create or replace function public.close_own_post(_post uuid)
returns void language plpgsql security definer set search_path to 'public' as $function$
begin
  if auth.uid() is null then raise exception 'NOT_ALLOWED'; end if;
  update public.posts set status = 'closed' where id = _post and user_id = auth.uid();
  if not found then raise exception 'NOT_OWNER'; end if;
end $function$;

-- Returns 'deleted', or 'closed' when sharing evidence must keep pointing at the post.
create or replace function public.delete_own_post(_post uuid)
returns text language plpgsql security definer set search_path to 'public' as $function$
begin
  if auth.uid() is null then raise exception 'NOT_ALLOWED'; end if;
  if not exists (select 1 from public.posts where id = _post and user_id = auth.uid()) then raise exception 'NOT_OWNER'; end if;
  begin
    delete from public.posts where id = _post and user_id = auth.uid();
    return 'deleted';
  exception when foreign_key_violation then
    update public.posts set status = 'closed' where id = _post and user_id = auth.uid();
    return 'closed';
  end;
end $function$;

revoke all on function public.update_own_post(uuid, jsonb) from public, anon;
revoke all on function public.close_own_post(uuid) from public, anon;
revoke all on function public.delete_own_post(uuid) from public, anon;
grant execute on function public.update_own_post(uuid, jsonb) to authenticated;
grant execute on function public.close_own_post(uuid) to authenticated;
grant execute on function public.delete_own_post(uuid) to authenticated;

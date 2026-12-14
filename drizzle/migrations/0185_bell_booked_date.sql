-- Bell lists show the booked (future) trip date, not the day the bell was rung.
-- Bells on a post take the post's trip date; category/capacity bells take the date the ringer picked.

ALTER TABLE public.vehicle_bell_demands ADD COLUMN IF NOT EXISTS trip_date date;

UPDATE public.vehicle_bell_demands d SET trip_date = p.trip_date
FROM public.posts p WHERE p.id = d.post_id AND d.trip_date IS NULL AND p.trip_date IS NOT NULL;

CREATE OR REPLACE FUNCTION public.vehicle_bell_trip_date()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  NEW.trip_date := coalesce(
    NEW.trip_date,
    (SELECT p.trip_date FROM public.posts p WHERE p.id = NEW.post_id),
    nullif(current_setting('app.bell_trip_date', true), '')::date);
  RETURN NEW;
END $function$;

DROP TRIGGER IF EXISTS vehicle_bell_demands_trip_date ON public.vehicle_bell_demands;
CREATE TRIGGER vehicle_bell_demands_trip_date BEFORE INSERT ON public.vehicle_bell_demands
FOR EACH ROW EXECUTE FUNCTION public.vehicle_bell_trip_date();

-- Same bell as ring_vehicle_demand, for a chosen future day (today up to one year ahead).
CREATE OR REPLACE FUNCTION public.ring_vehicle_demand_on_date(_date date, _post uuid DEFAULT NULL, _category text DEFAULT NULL, _from text DEFAULT NULL, _to text DEFAULT NULL, _vehicle text DEFAULT NULL, _name_consent boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
  IF _date IS NULL OR _date < today OR _date > today + 365 THEN RAISE EXCEPTION 'INVALID_TRIP_DATE'; END IF;
  PERFORM set_config('app.bell_trip_date', _date::text, true);
  RETURN public.ring_vehicle_demand(_post, _category, _from, _to, _vehicle, _name_consent);
END $function$;
REVOKE ALL ON FUNCTION public.ring_vehicle_demand_on_date(date, uuid, text, text, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ring_vehicle_demand_on_date(date, uuid, text, text, text, text, boolean) TO authenticated, service_role;

DROP FUNCTION public.list_vehicle_bell_contacts(text, text);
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
  AND (trim(coalesce(_area,''))='' OR lower(trim(d.from_place))=lower(trim(_area)))
), s AS (
 SELECT r.*,
  CASE WHEN r.vis AND (r.admin OR NOT r.hn) THEN coalesce(r.pname,'') ELSE '' END n,
  CASE WHEN r.vis AND (r.admin OR NOT r.hp) THEN coalesce(r.pphone,'') ELSE '' END ph,
  CASE WHEN NOT (r.vis AND (r.admin OR NOT r.hph)) THEN '' WHEN coalesce(r.photo_path,'')<>'' THEN r.photo_path WHEN r.public_photo ~ '^https://' THEN r.public_photo ELSE '' END ft
 FROM r)
SELECT s.id, s.from_place||' → '||s.to_place, s.vehicle_type, s.rang_at, s.is_own, (s.n<>'' OR s.ph<>'' OR s.ft<>''), s.n, s.ph, s.ft, s.trip_date
FROM s ORDER BY s.rang_at DESC LIMIT 200 $function$;
GRANT EXECUTE ON FUNCTION public.list_vehicle_bell_contacts(text, text) TO PUBLIC, anon, authenticated, service_role;

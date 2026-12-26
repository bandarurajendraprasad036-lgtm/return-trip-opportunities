-- Profile: vehicle owners save their vehicle number; businessmen save how many tons they regularly need.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS vehicle_number text, ADD COLUMN IF NOT EXISTS regular_tons numeric(5,1);

CREATE OR REPLACE FUNCTION public.save_my_vehicle_extras(_vehicle_number text, _regular_tons numeric)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE plate text := nullif(upper(regexp_replace(coalesce(_vehicle_number, ''), '[^A-Za-z0-9]', '', 'g')), '');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'LOGIN_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF plate IS NOT NULL AND plate !~ '^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{1,4}$' THEN RAISE EXCEPTION 'BAD_VEHICLE_NUMBER' USING ERRCODE = '22023'; END IF;
  IF _regular_tons IS NOT NULL AND (_regular_tons <= 0 OR _regular_tons > 100) THEN RAISE EXCEPTION 'BAD_TONS' USING ERRCODE = '22023'; END IF;
  UPDATE public.profiles SET vehicle_number = plate, regular_tons = round(_regular_tons, 1) WHERE id = auth.uid();
  RETURN FOUND;
END $function$;
REVOKE EXECUTE ON FUNCTION public.save_my_vehicle_extras(text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_my_vehicle_extras(text, numeric) TO authenticated;

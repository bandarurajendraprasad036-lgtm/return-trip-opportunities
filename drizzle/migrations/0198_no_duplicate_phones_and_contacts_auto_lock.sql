-- 1) The same mobile number is never stored twice: numbers are normalised to 10 digits (public.mobile10 strips
--    +91, 91, 0, spaces and dashes) and duplicates are skipped. Registered profiles already had this rule.
CREATE UNIQUE INDEX IF NOT EXISTS provider_contacts_mobile_unique ON public.provider_contacts (public.mobile10(mobile)) WHERE length(public.mobile10(mobile)) = 10;
CREATE UNIQUE INDEX IF NOT EXISTS village_listings_mobile_unique ON public.village_listings (public.mobile10(phone)) WHERE length(public.mobile10(phone)) = 10;

CREATE OR REPLACE FUNCTION public.submit_provider_contacts(_rows jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE batch uuid; r jsonb; n integer; BEGIN
 IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
 IF jsonb_typeof(_rows)<>'array' THEN RAISE EXCEPTION 'INVALID_CONTACTS'; END IF;
 n:=jsonb_array_length(_rows); IF n<20 OR n>500 THEN RAISE EXCEPTION 'MINIMUM_TWENTY_CONTACTS'; END IF;
 INSERT INTO public.provider_contact_batches(user_id) VALUES(auth.uid()) RETURNING id INTO batch;
 FOR r IN SELECT value FROM jsonb_array_elements(_rows) LOOP
 IF length(trim(coalesce(r->>'town','')))<2 OR length(r->>'town')>80 OR length(trim(coalesce(r->>'service','')))<2 OR length(r->>'service')>100 THEN RAISE EXCEPTION 'CONTACT_CONSENT_AND_DETAILS_REQUIRED'; END IF;
 -- A number already saved (in this list or by anyone before) is skipped, never stored again.
 INSERT INTO public.provider_contacts(batch_id,user_id,town,service,mobile,consent_confirmed)
 VALUES(batch,auth.uid(),trim(r->>'town'),trim(r->>'service'),public.mobile10(r->>'mobile'),coalesce((r->>'consent')::boolean,false))
 ON CONFLICT DO NOTHING;
 END LOOP; RETURN batch; END $function$;

-- Returns how many NEW numbers were saved; a number already listed anywhere is skipped.
CREATE OR REPLACE FUNCTION public.admin_add_village_listings(_rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r jsonb; added integer := 0; hit integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  IF jsonb_typeof(_rows) <> 'array' OR jsonb_array_length(_rows) > 50 THEN RAISE EXCEPTION 'MAX_50_ROWS'; END IF;
  FOR r IN SELECT * FROM jsonb_array_elements(_rows) LOOP
    INSERT INTO public.village_listings (town, kind, category, name, phone, vehicle_type, consent, created_by)
    VALUES (trim(r->>'town'), r->>'kind', trim(r->>'category'), trim(r->>'name'), public.mobile10(r->>'phone'), nullif(trim(coalesce(r->>'vehicle_type', '')), ''), (r->>'consent')::boolean, auth.uid())
    ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS hit = ROW_COUNT;
    added := added + hit;
  END LOOP;
  RETURN added;
END $function$;

-- 2) Contacts picker & .vcf upload switch locks itself OFF the moment any device imports contacts, so the
--    buttons disappear everywhere until the admin turns it ON again. Members can only switch it OFF, never ON.
CREATE OR REPLACE FUNCTION public.lock_bulk_contacts()
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  UPDATE public.app_settings SET value = '{"enabled":false}', updated_at = now()
   WHERE key = 'bulk_contact_sync' AND value <> '{"enabled":false}';
  RETURN true;
END $function$;
REVOKE ALL ON FUNCTION public.lock_bulk_contacts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lock_bulk_contacts() TO authenticated;

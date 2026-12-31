-- Applied to production on 2026-12-31 (record only).
-- Gmail login with an optional mobile number: the same number may be on more than one account (owner's decision);
-- ringing the bell always succeeds and is saved even with a duplicate / invalid number; allowing notifications on a
-- phone counts as ringing the bell; login is Gmail only.
DROP INDEX IF EXISTS public.profiles_mobile_unique;

CREATE OR REPLACE FUNCTION public.guard_unique_profile_mobile()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE normalized text; confirmed boolean; BEGIN
IF TG_OP='UPDATE' AND NEW.phone IS NOT DISTINCT FROM OLD.phone THEN RETURN NEW; END IF;
normalized:=right(regexp_replace(coalesce(NEW.phone,''),'[^0-9]','','g'),10);
IF normalized='' THEN IF TG_OP='UPDATE' AND coalesce(OLD.phone,'')<>'' THEN RAISE EXCEPTION 'VERIFIED_PHONE_REQUIRED'; END IF; RETURN NEW; END IF;
IF normalized !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'VALID_MOBILE_REQUIRED'; END IF;
SELECT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=NEW.id AND (
  (u.phone_confirmed_at IS NOT NULL AND right(regexp_replace(u.phone,'[^0-9]','','g'),10)=normalized)
  OR (TG_OP='INSERT' AND lower(u.email)=normalized||'@phone.returnconnect.app')
  OR EXISTS(SELECT 1 FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google')
  OR (u.email_confirmed_at IS NOT NULL AND lower(coalesce(u.email,'')) NOT LIKE '%@phone.returnconnect.app')
  OR EXISTS(SELECT 1 FROM public.phone_verifications v WHERE v.user_id=u.id AND v.phone=normalized))) INTO confirmed;
IF NOT confirmed THEN RAISE EXCEPTION 'VERIFIED_PHONE_REQUIRED'; END IF;
IF TG_OP='UPDATE' AND coalesce(OLD.phone,'')<>'' THEN
  IF EXISTS(SELECT 1 FROM public.profile_phone_changes WHERE user_id=NEW.id) THEN RAISE EXCEPTION 'PHONE_CHANGE_ALREADY_USED'; END IF;
  INSERT INTO public.profile_phone_changes(user_id) VALUES(NEW.id);
END IF;
NEW.phone:=normalized; RETURN NEW; END $function$;

CREATE OR REPLACE FUNCTION public.record_my_bell(_mobile text DEFAULT NULL::text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE me uuid := auth.uid(); current_mobile text; typed text := public.mobile10(coalesce(_mobile, ''));
BEGIN
  IF me IS NULL OR NOT public.account_allowed(me) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  UPDATE public.profiles SET bell_activated_at = coalesce(bell_activated_at, now()) WHERE id = me;
  SELECT public.mobile10(phone) INTO current_mobile FROM public.profiles WHERE id = me;
  IF (current_mobile IS NULL OR current_mobile !~ '^[6-9][0-9]{9}$') AND typed ~ '^[6-9][0-9]{9}$' THEN
    BEGIN
      UPDATE public.profiles SET phone = typed WHERE id = me;
      current_mobile := typed;
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
  END IF;
  RETURN jsonb_build_object('mobile', current_mobile, 'verified', public.mobile_verified(me));
END $function$;

CREATE OR REPLACE FUNCTION public.check_my_new_mobile(_phone text)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
IF _phone !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'VALID_MOBILE_REQUIRED'; END IF;
IF NOT public.my_phone_change_available() THEN RAISE EXCEPTION 'PHONE_CHANGE_ALREADY_USED'; END IF;
RETURN true; END $function$;

CREATE OR REPLACE FUNCTION public.push_device_rings_bell()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ BEGIN
  UPDATE public.profiles SET bell_activated_at = now() WHERE id = NEW.user_id AND bell_activated_at IS NULL;
  RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.push_device_rings_bell() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS push_device_rings_bell ON public.push_devices;
CREATE TRIGGER push_device_rings_bell AFTER INSERT OR UPDATE ON public.push_devices FOR EACH ROW EXECUTE FUNCTION public.push_device_rings_bell();
UPDATE public.profiles p SET bell_activated_at = now() WHERE p.bell_activated_at IS NULL AND EXISTS (SELECT 1 FROM public.push_devices d WHERE d.user_id = p.id);

UPDATE public.app_settings SET value = '{"enable_google_login":true,"enable_otp_login":false,"enable_whatsapp_otp_login":false,"enable_whatsapp_member_login":false}', updated_at = now() WHERE key = 'login_config';

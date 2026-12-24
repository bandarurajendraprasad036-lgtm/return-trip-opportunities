-- 1) Profile save after Google / SMS login: the mobile trigger only trusted accounts with a Supabase "google"
--    identity, so members signed in through the Firebase Google popup (an email account created by the server)
--    got VERIFIED_PHONE_REQUIRED and saw "not saved". Now trusted as well:
--      * any confirmed email account (Google via popup or redirect, admin) — the number stays unique;
--      * a number this account already proved (phone_verifications).
--    WhatsApp/SMS-only accounts changing to a different number still need a code. Uniqueness, the one-time
--    change rule and the "locked during review" rule are unchanged.
CREATE OR REPLACE FUNCTION public.guard_unique_profile_mobile()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE normalized text; confirmed boolean; BEGIN
IF TG_OP='UPDATE' AND NEW.phone IS NOT DISTINCT FROM OLD.phone THEN RETURN NEW; END IF;
normalized:=right(regexp_replace(coalesce(NEW.phone,''),'[^0-9]','','g'),10);
IF normalized='' THEN IF TG_OP='UPDATE' AND coalesce(OLD.phone,'')<>'' THEN RAISE EXCEPTION 'VERIFIED_PHONE_REQUIRED'; END IF; RETURN NEW; END IF;
IF normalized !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'VALID_MOBILE_REQUIRED'; END IF;
PERFORM pg_advisory_xact_lock(hashtextextended(normalized,0));
IF EXISTS(SELECT 1 FROM public.profiles p WHERE p.id<>NEW.id AND right(regexp_replace(p.phone,'[^0-9]','','g'),10)=normalized) THEN RAISE EXCEPTION 'MOBILE_ALREADY_REGISTERED'; END IF;
SELECT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=NEW.id AND (
    (u.phone_confirmed_at IS NOT NULL AND right(regexp_replace(u.phone,'[^0-9]','','g'),10)=normalized)
 OR (TG_OP='INSERT' AND lower(u.email)=normalized||'@phone.returnconnect.app')
 OR EXISTS(SELECT 1 FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google')
 OR (u.email_confirmed_at IS NOT NULL AND lower(coalesce(u.email,'')) NOT LIKE '%@phone.returnconnect.app')
 OR EXISTS(SELECT 1 FROM public.phone_verifications v WHERE v.user_id=u.id AND v.phone=normalized)
)) INTO confirmed;
IF NOT confirmed THEN RAISE EXCEPTION 'VERIFIED_PHONE_REQUIRED'; END IF;
IF TG_OP='UPDATE' AND coalesce(OLD.phone,'')<>'' THEN
 IF EXISTS(SELECT 1 FROM public.profile_phone_changes WHERE user_id=NEW.id) THEN RAISE EXCEPTION 'PHONE_CHANGE_ALREADY_USED'; END IF;
 INSERT INTO public.profile_phone_changes(user_id) VALUES(NEW.id);
END IF;
NEW.phone:=normalized;RETURN NEW;END $function$;

-- 2) Gender on the profile (saved together with mobile and name).
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS gender text;
DO $$ BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_gender_valid CHECK (gender IS NULL OR gender IN ('male', 'female', 'other'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3) Every login / profile problem, one row per event (the red bell groups them; this keeps each person's details).
CREATE TABLE IF NOT EXISTS public.login_issue_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  stage text NOT NULL CHECK (stage IN ('whatsapp_otp', 'google', 'firebase_sms', 'profile_save', 'session')),
  code text NOT NULL CHECK (char_length(code) BETWEEN 1 AND 80),
  phone text CHECK (phone IS NULL OR phone ~ '^[0-9]{10}$'),
  email text CHECK (email IS NULL OR char_length(email) <= 200),
  user_id uuid,
  host text CHECK (host IS NULL OR char_length(host) <= 80),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_issue_log_created_idx ON public.login_issue_log (created_at DESC);
ALTER TABLE public.login_issue_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS login_issue_log_admin_read ON public.login_issue_log;
CREATE POLICY login_issue_log_admin_read ON public.login_issue_log FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
REVOKE ALL ON public.login_issue_log FROM anon, authenticated;
GRANT SELECT ON public.login_issue_log TO authenticated;

-- 4) The admin's red bell updates the moment an alert is raised (no waiting for the next refresh).
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_alerts;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;

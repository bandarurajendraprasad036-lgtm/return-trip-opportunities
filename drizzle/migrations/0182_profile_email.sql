-- The admin sees each member's Gmail next to their mobile number for verification.
-- profiles is readable only by the owner and the admin, so the address is not exposed to other members.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email text;

-- Mobile-only accounts use an internal placeholder address; only real addresses are copied.
UPDATE public.profiles p SET email = lower(u.email)
FROM auth.users u
WHERE u.id = p.id AND p.email IS NULL AND u.email IS NOT NULL AND u.email NOT LIKE '%@phone.returnconnect.app';

-- Only the server (sign-in) or the admin sets the address; a member cannot put someone else's Gmail on their profile.
CREATE OR REPLACE FUNCTION public.guard_profile_email() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email AND current_user = 'authenticated' AND NOT public.has_role(auth.uid(), 'admin') THEN
    NEW.email := OLD.email;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_profile_email ON public.profiles;
CREATE TRIGGER guard_profile_email BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_profile_email();

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  INSERT INTO public.profiles (id, full_name, phone, location, email) VALUES (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    right(regexp_replace(coalesce(new.raw_user_meta_data->>'phone', new.phone, ''), '\D', '', 'g'), 10),
    coalesce(new.raw_user_meta_data->>'location', ''),
    CASE WHEN new.email IS NULL OR new.email LIKE '%@phone.returnconnect.app' THEN NULL ELSE lower(new.email) END
  );
  INSERT INTO public.user_roles (user_id, role) VALUES (new.id, 'user');
  IF lower(coalesce(new.email, '')) = 'bandarurajendraprasad036@gmail.com' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (new.id, 'admin');
  END IF;
  RETURN new;
END;
$function$;

-- Applied to Supabase on 2026-12-30.
-- Simple 3-step profile: only "మీరు ఎవరు?" (role, with 1-5 works for a provider), the 10-digit mobile and the final
-- bell tap are required. Name and town are optional: a blank one keeps the value already saved (e.g. the Google name).
-- The mobile rule, role and category checks are unchanged, so every protected action still needs a verified number.
CREATE OR REPLACE FUNCTION public.complete_account_profile(_name text, _location text, _occupation text, _category text, _kind text, _categories text[] DEFAULT NULL)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE started timestamptz; first_award boolean; extras text[]; all_categories text[];
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  IF length(trim(coalesce(_name, ''))) > 80 OR length(trim(coalesce(_location, ''))) > 80 OR length(trim(_occupation)) NOT BETWEEN 1 AND 100
     OR length(trim(_category)) NOT BETWEEN 1 AND 100 OR _kind NOT IN ('seeker', 'employer', 'owner', 'business', 'service')
     OR coalesce(cardinality(_categories), 0) > 10 THEN
    RAISE EXCEPTION 'PROFILE_REQUIRED';
  END IF;
  -- Main category first, then up to 4 more distinct ones in the order picked.
  extras := ARRAY(
    SELECT s.c FROM (
      SELECT DISTINCT ON (lower(trim(u.x))) trim(u.x) c, u.ord
        FROM unnest(coalesce(_categories, '{}'::text[])) WITH ORDINALITY u(x, ord)
       WHERE length(trim(u.x)) BETWEEN 1 AND 100 AND lower(trim(u.x)) <> lower(trim(_category))
       ORDER BY lower(trim(u.x)), u.ord
    ) s ORDER BY s.ord LIMIT 4);
  all_categories := ARRAY[trim(_category)] || extras;
  PERFORM 1 FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'PROFILE_REQUIRED'; END IF;
  SELECT completed_at INTO started FROM public.account_programs WHERE user_id = auth.uid();
  first_award := started IS NULL;
  UPDATE public.profiles
     SET full_name = coalesce(nullif(trim(_name), ''), full_name),
         location = coalesce(nullif(trim(_location), ''), location)
   WHERE id = auth.uid();
  INSERT INTO public.account_programs (user_id, occupation, category, categories, member_kind)
  VALUES (auth.uid(), trim(_occupation), trim(_category), all_categories, _kind)
  ON CONFLICT (user_id) DO UPDATE SET occupation = EXCLUDED.occupation, category = EXCLUDED.category,
    categories = EXCLUDED.categories, member_kind = EXCLUDED.member_kind
  RETURNING completed_at INTO started;
  IF first_award THEN
    INSERT INTO public.reward_wallets (user_id, points) VALUES (auth.uid(), 265)
    ON CONFLICT (user_id) DO UPDATE SET points = public.reward_wallets.points + 265;
  END IF;
  RETURN started;
END $function$;
REVOKE ALL ON FUNCTION public.complete_account_profile(text, text, text, text, text, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_account_profile(text, text, text, text, text, text[]) TO authenticated, service_role;

-- Same as 0156 without the name / town conditions.
CREATE OR REPLACE FUNCTION public.profile_ready_for_actions(_user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT _user IS NOT NULL AND public.account_allowed(_user) AND (public.has_role(_user,'admin') OR EXISTS(SELECT 1 FROM public.profiles p JOIN public.account_programs a ON a.user_id=p.id JOIN auth.users u ON u.id=p.id WHERE p.id=_user AND p.phone ~ '^[6-9][0-9]{9}$' AND length(trim(a.occupation))>0 AND length(trim(a.category))>0 AND length(trim(a.member_kind))>0 AND ((u.phone_confirmed_at IS NOT NULL AND right(regexp_replace(u.phone,'[^0-9]','','g'),10)=p.phone) OR lower(u.email)=p.phone||'@phone.returnconnect.app' OR EXISTS(SELECT 1 FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google')))); $$;

-- The WhatsApp profile name of everyone who messages 917995799088, kept with their number (server-only table).
ALTER TABLE public.whatsapp_inbound ADD COLUMN IF NOT EXISTS sender_name text CHECK (sender_name IS NULL OR char_length(sender_name) <= 120);

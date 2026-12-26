-- Applied to Supabase. 10 + 3 referral lock for village contact numbers.
CREATE TABLE IF NOT EXISTS public.viral_referral_state (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  stage smallint NOT NULL DEFAULT 0,
  unlocked_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.viral_referral_numbers (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mobile text NOT NULL CHECK (mobile ~ '^[6-9][0-9]{9}$'),
  existed boolean NOT NULL,
  invited_at timestamptz,
  invite_ok boolean,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, mobile)
);
CREATE INDEX IF NOT EXISTS viral_referral_numbers_mobile_idx ON public.viral_referral_numbers (mobile);
ALTER TABLE public.viral_referral_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.viral_referral_numbers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS viral_state_own_read ON public.viral_referral_state;
CREATE POLICY viral_state_own_read ON public.viral_referral_state FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS viral_numbers_admin_read ON public.viral_referral_numbers;
CREATE POLICY viral_numbers_admin_read ON public.viral_referral_numbers FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
REVOKE INSERT, UPDATE, DELETE ON public.viral_referral_state, public.viral_referral_numbers FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.viral_number_known(_mobile text, _except uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles p WHERE right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 10) = _mobile)
      OR EXISTS (SELECT 1 FROM public.viral_referral_numbers v WHERE v.mobile = _mobile AND v.user_id <> _except)
$$;
REVOKE ALL ON FUNCTION public.viral_number_known(text, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.viral_unlocked(_user uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT _user IS NOT NULL AND (public.has_role(_user, 'admin')
    OR EXISTS (SELECT 1 FROM public.viral_referral_state s WHERE s.user_id = _user AND s.unlocked_at IS NOT NULL))
$$;

CREATE OR REPLACE FUNCTION public.my_viral_referral_status()
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT jsonb_build_object('signed_in', auth.uid() IS NOT NULL, 'unlocked', public.viral_unlocked(auth.uid()),
    'stage', coalesce((SELECT stage FROM public.viral_referral_state WHERE user_id = auth.uid()), 0),
    'given', (SELECT count(*) FROM public.viral_referral_numbers WHERE user_id = auth.uid()))
$$;

CREATE OR REPLACE FUNCTION public.submit_viral_referrals(_mobiles text[])
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE me uuid := auth.uid(); st public.viral_referral_state; own text; list text[]; m text; known text[] := '{}'; need int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'LOGIN_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF NOT public.account_allowed(me) THEN RAISE EXCEPTION 'ACCOUNT_BLOCKED' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.viral_referral_state (user_id) VALUES (me) ON CONFLICT DO NOTHING;
  SELECT * INTO st FROM public.viral_referral_state WHERE user_id = me FOR UPDATE;
  IF st.unlocked_at IS NOT NULL THEN RETURN jsonb_build_object('status', 'unlocked'); END IF;
  own := right(regexp_replace(coalesce((SELECT phone FROM public.profiles WHERE id = me), ''), '\D', '', 'g'), 10);
  SELECT coalesce(array_agg(DISTINCT x), '{}') INTO list FROM (
    SELECT right(regexp_replace(coalesce(v, ''), '\D', '', 'g'), 10) x FROM unnest(coalesce(_mobiles, '{}')) v) s
  WHERE x ~ '^[6-9][0-9]{9}$' AND x <> own
    AND NOT EXISTS (SELECT 1 FROM public.viral_referral_numbers r WHERE r.user_id = me AND r.mobile = x);
  need := CASE WHEN st.stage = 0 THEN 10 ELSE 3 END;
  IF coalesce(array_length(list, 1), 0) < need THEN
    RETURN jsonb_build_object('status', 'need_numbers', 'need', need, 'valid', coalesce(array_length(list, 1), 0));
  END IF;
  IF st.stage = 0 THEN
    FOREACH m IN ARRAY list LOOP
      IF public.viral_number_known(m, me) THEN known := known || m; END IF;
      INSERT INTO public.viral_referral_numbers (user_id, mobile, existed) VALUES (me, m, m = ANY(known)) ON CONFLICT DO NOTHING;
    END LOOP;
    IF array_length(known, 1) > 0 THEN
      UPDATE public.viral_referral_state SET stage = 1, updated_at = now() WHERE user_id = me;
      RETURN jsonb_build_object('status', 'need_more', 'existing', array_length(known, 1), 'need', 3);
    END IF;
  ELSE
    FOREACH m IN ARRAY list LOOP
      IF public.viral_number_known(m, me) THEN known := known || m; END IF;
    END LOOP;
    IF array_length(known, 1) > 0 THEN
      RETURN jsonb_build_object('status', 'still_existing', 'numbers', to_jsonb(known), 'need', 3);
    END IF;
    INSERT INTO public.viral_referral_numbers (user_id, mobile, existed) SELECT me, x, false FROM unnest(list) x ON CONFLICT DO NOTHING;
  END IF;
  UPDATE public.viral_referral_state SET stage = 2, unlocked_at = now(), updated_at = now() WHERE user_id = me;
  RETURN jsonb_build_object('status', 'unlocked',
    'invites', (SELECT count(*) FROM public.viral_referral_numbers WHERE user_id = me AND NOT existed));
END $$;
REVOKE ALL ON FUNCTION public.submit_viral_referrals(text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_viral_referrals(text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_viral_referral_status() TO anon, authenticated;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname = 'reveal_village_contacts_core') THEN
    ALTER FUNCTION public.reveal_village_contacts(text, text, text, text, boolean) RENAME TO reveal_village_contacts_core;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.reveal_village_contacts_core(text, text, text, text, boolean) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.reveal_village_contacts(_town text, _kind text, _category text DEFAULT NULL::text, _section text DEFAULT NULL::text, _next boolean DEFAULT false)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r jsonb := public.reveal_village_contacts_core(_town, _kind, _category, _section, _next);
BEGIN
  IF public.viral_unlocked(auth.uid()) THEN RETURN r || jsonb_build_object('viral_locked', false); END IF;
  RETURN r || jsonb_build_object('viral_locked', true, 'contacts',
    coalesce((SELECT jsonb_agg(c || jsonb_build_object('phone', NULL, 'locked', (c->>'phone') IS NOT NULL)) FROM jsonb_array_elements(coalesce(r->'contacts', '[]')) c), '[]'::jsonb));
END $$;
GRANT EXECUTE ON FUNCTION public.reveal_village_contacts(text, text, text, text, boolean) TO anon, authenticated;

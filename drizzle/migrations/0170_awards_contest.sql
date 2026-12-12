-- Telugu awards contest: one mobile per account, verified-only counting, device check, custom referral codes.

CREATE OR REPLACE FUNCTION public.mobile10(_phone text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$ SELECT nullif(right(regexp_replace(coalesce(_phone, ''), '\D', '', 'g'), 10), '') $$;

-- However many Gmail accounts a person opens, a 10-digit mobile number can belong to only one of them.
CREATE UNIQUE INDEX IF NOT EXISTS profiles_mobile_unique ON public.profiles (public.mobile10(phone))
  WHERE length(public.mobile10(phone)) = 10;

-- A number counts as verified only after an SMS code confirmed it, or an admin approved the number request.
CREATE OR REPLACE FUNCTION public.mobile_verified(_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id = p.id
    WHERE p.id = _uid AND length(public.mobile10(p.phone)) = 10
      AND u.phone_confirmed_at IS NOT NULL AND public.mobile10(u.phone) = public.mobile10(p.phone)
  ) OR EXISTS (
    SELECT 1 FROM public.profiles p JOIN public.phone_entry_requests r ON r.account_id = p.id AND r.status = 'approved'
    WHERE p.id = _uid AND r.phone = public.mobile10(p.phone)
  )
$$;
REVOKE ALL ON FUNCTION public.mobile_verified(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mobile_verified(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.my_mobile_verified() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT public.mobile_verified(auth.uid()) $$;
GRANT EXECUTE ON FUNCTION public.my_mobile_verified() TO authenticated;

CREATE TABLE IF NOT EXISTS public.award_entries (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('influencer','politician','teacher','lecturer','service_provider','driver_owner','woman_achiever','businessman','farmer','student','community_builder','other')),
  profession text CHECK (profession IS NULL OR char_length(profession) BETWEEN 2 AND 60),
  state text NOT NULL CHECK (state IN ('TG','AP','OTHER')),
  town text CHECK (town IS NULL OR char_length(town) <= 80),
  about text CHECK (about IS NULL OR char_length(about) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (category <> 'other' OR profession IS NOT NULL)
);
ALTER TABLE public.award_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS award_entries_own_read ON public.award_entries;
CREATE POLICY award_entries_own_read ON public.award_entries FOR SELECT TO authenticated USING (user_id = auth.uid());
-- Entries are written through save_my_award_entry so field checks and the deadline apply.

CREATE TABLE IF NOT EXISTS public.award_votes (
  voter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category text NOT NULL,
  nominee_id uuid NOT NULL REFERENCES public.award_entries(user_id) ON DELETE CASCADE,
  voter_mobile text NOT NULL CHECK (char_length(voter_mobile) = 10),
  device_id text NOT NULL CHECK (char_length(device_id) BETWEEN 16 AND 80),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (voter_id, category),
  CONSTRAINT award_votes_mobile_once UNIQUE (voter_mobile, category),
  CONSTRAINT award_votes_device_once UNIQUE (device_id, category)
);
CREATE INDEX IF NOT EXISTS award_votes_nominee ON public.award_votes (nominee_id, category);
ALTER TABLE public.award_votes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS award_votes_own_read ON public.award_votes;
CREATE POLICY award_votes_own_read ON public.award_votes FOR SELECT TO authenticated USING (voter_id = auth.uid());

CREATE OR REPLACE FUNCTION public.award_deadline() RETURNS timestamptz
LANGUAGE sql IMMUTABLE AS $$ SELECT '2027-03-31 23:59:59+05:30'::timestamptz $$;

CREATE OR REPLACE FUNCTION public.save_my_award_entry(_category text, _state text, _profession text DEFAULT NULL, _town text DEFAULT NULL, _about text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE previous text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  IF now() > public.award_deadline() THEN RAISE EXCEPTION 'CONTEST_CLOSED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND length(public.mobile10(phone)) = 10) THEN RAISE EXCEPTION 'MOBILE_REQUIRED'; END IF;
  SELECT category INTO previous FROM public.award_entries WHERE user_id = auth.uid() FOR UPDATE;
  -- Moving to another category would carry votes cast for the old one; those votes are released instead.
  IF previous IS NOT NULL AND previous <> _category THEN DELETE FROM public.award_votes WHERE nominee_id = auth.uid(); END IF;
  INSERT INTO public.award_entries (user_id, category, state, profession, town, about)
  VALUES (auth.uid(), _category, _state,
    CASE WHEN _category = 'other' THEN nullif(trim(_profession), '') END,
    nullif(trim(_town), ''), nullif(trim(_about), ''))
  ON CONFLICT (user_id) DO UPDATE SET category = EXCLUDED.category, state = EXCLUDED.state, profession = EXCLUDED.profession,
    town = EXCLUDED.town, about = EXCLUDED.about, updated_at = now();
END $$;
GRANT EXECUTE ON FUNCTION public.save_my_award_entry(text, text, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.remove_my_award_entry() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$ DELETE FROM public.award_entries WHERE user_id = auth.uid() $$;
GRANT EXECUTE ON FUNCTION public.remove_my_award_entry() TO authenticated;

CREATE OR REPLACE FUNCTION public.cast_award_vote(_nominee uuid, _device text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE entry public.award_entries; mobile text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  IF now() > public.award_deadline() THEN RAISE EXCEPTION 'CONTEST_CLOSED'; END IF;
  IF _device IS NULL OR char_length(_device) NOT BETWEEN 16 AND 80 THEN RAISE EXCEPTION 'DEVICE_REQUIRED'; END IF;
  SELECT public.mobile10(phone) INTO mobile FROM public.profiles WHERE id = auth.uid();
  IF mobile IS NULL OR length(mobile) <> 10 THEN RAISE EXCEPTION 'MOBILE_REQUIRED'; END IF;
  SELECT * INTO entry FROM public.award_entries WHERE user_id = _nominee;
  IF entry.user_id IS NULL OR NOT public.account_allowed(entry.user_id) THEN RAISE EXCEPTION 'NOMINEE_NOT_FOUND'; END IF;
  IF entry.user_id = auth.uid() THEN RAISE EXCEPTION 'SELF_VOTE'; END IF;
  IF EXISTS (SELECT 1 FROM public.award_votes WHERE category = entry.category AND voter_id = auth.uid()) THEN RAISE EXCEPTION 'ALREADY_VOTED'; END IF;
  IF EXISTS (SELECT 1 FROM public.award_votes WHERE category = entry.category AND voter_mobile = mobile) THEN RAISE EXCEPTION 'MOBILE_USED'; END IF;
  IF EXISTS (SELECT 1 FROM public.award_votes WHERE category = entry.category AND device_id = _device) THEN RAISE EXCEPTION 'DEVICE_USED'; END IF;
  INSERT INTO public.award_votes (voter_id, category, nominee_id, voter_mobile, device_id)
  VALUES (auth.uid(), entry.category, entry.user_id, mobile, _device);
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'ALREADY_VOTED';
END $$;
GRANT EXECUTE ON FUNCTION public.cast_award_vote(uuid, text) TO authenticated;

-- Only verified mobiles count: votes from verified voters plus verified, bell-activated referral joins.
CREATE OR REPLACE FUNCTION public.award_scores() RETURNS TABLE (user_id uuid, category text, state text, votes integer, referrals integer, score integer, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH v AS (
    SELECT nominee_id, category, count(*)::int n FROM public.award_votes
    WHERE created_at <= public.award_deadline() AND public.mobile_verified(voter_id)
    GROUP BY nominee_id, category
  ), r AS (
    SELECT j.referrer_id, count(*)::int n FROM public.referral_vip_joins j JOIN public.profiles p ON p.id = j.joined_user
    WHERE p.bell_activated_at IS NOT NULL AND public.mobile_verified(j.joined_user)
    GROUP BY j.referrer_id
  )
  SELECT e.user_id, e.category, e.state, coalesce(v.n, 0), coalesce(r.n, 0), coalesce(v.n, 0) + coalesce(r.n, 0), e.created_at
  FROM public.award_entries e
  LEFT JOIN v ON v.nominee_id = e.user_id AND v.category = e.category
  LEFT JOIN r ON r.referrer_id = e.user_id
  WHERE public.account_allowed(e.user_id)
$$;
REVOKE ALL ON FUNCTION public.award_scores() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.award_photo_path(_uid uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN NOT coalesce(p.hide_photo, false) AND p.photo_path LIKE p.id::text || '/%' THEN p.photo_path ELSE '' END
  FROM public.profiles p WHERE p.id = _uid
$$;
REVOKE ALL ON FUNCTION public.award_photo_path(uuid) FROM PUBLIC, anon, authenticated;

-- Ranked board for one category, optionally within one state; the caller's own place is returned too.
CREATE OR REPLACE FUNCTION public.award_board(_category text, _state text DEFAULT 'ALL') RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH ranked AS (
    SELECT s.*, row_number() OVER (ORDER BY s.score DESC, s.created_at ASC)::int place
    FROM public.award_scores() s
    WHERE s.category = _category AND (_state = 'ALL' OR s.state = _state)
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM ranked),
    'rows', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'user_id', r.user_id, 'rank', r.place, 'score', r.score, 'votes', r.votes, 'referrals', r.referrals, 'state', r.state,
        'name', coalesce(nullif(trim(p.full_name), ''), 'గాయత్రి సభ్యులు'), 'town', coalesce(e.town, p.location, ''),
        'profession', e.profession, 'photo_path', public.award_photo_path(r.user_id)) ORDER BY r.place)
      FROM ranked r JOIN public.profiles p ON p.id = r.user_id JOIN public.award_entries e ON e.user_id = r.user_id
      WHERE r.place <= 20), '[]'::jsonb),
    'me', (SELECT jsonb_build_object('rank', r.place, 'score', r.score, 'votes', r.votes, 'referrals', r.referrals)
      FROM ranked r WHERE r.user_id = auth.uid())
  )
$$;
GRANT EXECUTE ON FUNCTION public.award_board(text, text) TO anon, authenticated;

-- Leader of every category in every state, for the live summary.
CREATE OR REPLACE FUNCTION public.award_leaders() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH ranked AS (
    SELECT s.*, row_number() OVER (PARTITION BY s.state, s.category ORDER BY s.score DESC, s.created_at ASC) place,
      count(*) OVER (PARTITION BY s.state, s.category) entries
    FROM public.award_scores() s
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('state', r.state, 'category', r.category, 'user_id', r.user_id, 'score', r.score,
    'entries', r.entries, 'name', coalesce(nullif(trim(p.full_name), ''), 'గాయత్రి సభ్యులు'))), '[]'::jsonb)
  FROM ranked r JOIN public.profiles p ON p.id = r.user_id WHERE r.place = 1
$$;
GRANT EXECUTE ON FUNCTION public.award_leaders() TO anon, authenticated;

-- Public contest profile. The mobile number is never part of it.
CREATE OR REPLACE FUNCTION public.award_profile(_uid uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH s AS (SELECT * FROM public.award_scores() WHERE user_id = _uid),
  place AS (
    SELECT x.place FROM (SELECT a.user_id, row_number() OVER (ORDER BY a.score DESC, a.created_at ASC) place
      FROM public.award_scores() a WHERE a.category = (SELECT category FROM s)) x WHERE x.user_id = _uid
  )
  SELECT jsonb_build_object('user_id', e.user_id, 'name', coalesce(nullif(trim(p.full_name), ''), 'గాయత్రి సభ్యులు'),
    'category', e.category, 'profession', e.profession, 'state', e.state, 'town', coalesce(e.town, p.location, ''),
    'about', e.about, 'joined_at', p.created_at, 'entered_at', e.created_at,
    'votes', s.votes, 'referrals', s.referrals, 'score', s.score, 'rank', (SELECT place FROM place),
    'referral_code', p.referral_code, 'photo_path', public.award_photo_path(e.user_id),
    'service', (SELECT jsonb_build_object('name', sp.display_name, 'service', sp.service, 'town', sp.town, 'bio', sp.bio)
      FROM public.service_profiles sp WHERE sp.user_id = e.user_id AND sp.published))
  FROM public.award_entries e JOIN public.profiles p ON p.id = e.user_id JOIN s ON s.user_id = e.user_id
  WHERE e.user_id = _uid
$$;
GRANT EXECUTE ON FUNCTION public.award_profile(uuid) TO anon, authenticated;

-- Custom referral codes. Old codes stay valid so links already shared keep working.
CREATE TABLE IF NOT EXISTS public.referral_code_aliases (
  code text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.referral_code_aliases ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.normalize_referral_code(_code text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$ SELECT upper(regexp_replace(coalesce(_code, ''), '\s', '', 'g')) $$;

CREATE OR REPLACE FUNCTION public.referral_code_available(_code text) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE wanted text := public.normalize_referral_code(_code);
BEGIN
  IF wanted !~ '^[A-Z][A-Z0-9]{2,11}$' THEN RETURN 'INVALID'; END IF;
  IF wanted LIKE 'G1%' OR wanted IN ('ADMIN','GAYATRI','GAYATRIONE','SUPPORT','OFFICIAL','TEST','NULL') THEN RETURN 'RESERVED'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.referral_code = wanted AND p.id IS DISTINCT FROM auth.uid())
     OR EXISTS (SELECT 1 FROM public.referral_code_aliases a WHERE a.code = wanted AND a.user_id IS DISTINCT FROM auth.uid()) THEN RETURN 'TAKEN'; END IF;
  RETURN 'OK';
END $$;
GRANT EXECUTE ON FUNCTION public.referral_code_available(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_my_referral_code(_code text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE wanted text := public.normalize_referral_code(_code); current_code text; status text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND length(public.mobile10(phone)) = 10) THEN RAISE EXCEPTION 'MOBILE_REQUIRED'; END IF;
  PERFORM pg_advisory_xact_lock(781106);
  SELECT referral_code INTO current_code FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  -- The own-choice code is a one-time pick; changing it again would break links people already shared.
  IF current_code IS NOT NULL AND current_code !~ '^G1[0-9A-F]{32}$' THEN RAISE EXCEPTION 'CODE_ALREADY_CHOSEN'; END IF;
  status := public.referral_code_available(wanted);
  IF status <> 'OK' THEN RAISE EXCEPTION 'CODE_%', status; END IF;
  IF current_code IS NOT NULL THEN
    INSERT INTO public.referral_code_aliases (code, user_id) VALUES (current_code, auth.uid()) ON CONFLICT DO NOTHING;
  END IF;
  PERFORM set_config('app.trusted', '1', true);
  UPDATE public.profiles SET referral_code = wanted WHERE id = auth.uid();
  PERFORM set_config('app.trusted', '', true);
  RETURN wanted;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'CODE_TAKEN';
END $$;
GRANT EXECUTE ON FUNCTION public.set_my_referral_code(text) TO authenticated;

-- Referral lookups accept both the chosen code and the earlier automatic code.
CREATE OR REPLACE FUNCTION public.apply_referral(_code text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE me public.profiles; ref public.profiles; wanted text := public.normalize_referral_code(_code); BEGIN IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RETURN false; END IF; PERFORM pg_advisory_xact_lock(781105); SELECT * INTO me FROM public.profiles WHERE id=auth.uid() FOR UPDATE; IF me.id IS NULL OR EXISTS(SELECT 1 FROM public.referral_vip_joins WHERE joined_user=me.id) THEN RETURN false; END IF; SELECT * INTO ref FROM public.profiles WHERE referral_code=wanted OR id=(SELECT user_id FROM public.referral_code_aliases WHERE code=wanted) LIMIT 1; IF ref.id IS NULL OR ref.id=me.id OR NOT public.account_allowed(ref.id) THEN RETURN false; END IF; IF EXISTS(WITH RECURSIVE ancestors(id) AS (SELECT ref.id UNION SELECT j.referrer_id FROM public.referral_vip_joins j JOIN ancestors a ON j.joined_user=a.id) SELECT 1 FROM ancestors WHERE id=me.id) THEN RETURN false; END IF; INSERT INTO public.referral_vip_campaign(id) VALUES(true) ON CONFLICT DO NOTHING; INSERT INTO public.referral_vip_joins(joined_user,referrer_id) VALUES(me.id,ref.id); PERFORM set_config('app.trusted','1',true); UPDATE public.profiles SET referred_by=ref.id,referred_at=now() WHERE id=me.id; PERFORM set_config('app.trusted','',true); PERFORM public.ensure_my_referral_code(); PERFORM public.refresh_referral_vip_notices(); RETURN true; END $function$;

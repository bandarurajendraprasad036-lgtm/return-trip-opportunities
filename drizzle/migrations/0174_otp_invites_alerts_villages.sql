-- Firebase SMS OTP verification, WhatsApp profession invites, admin system alerts,
-- admin-editable award categories, village seed listings, voter names, rank gap and daily leader notices.

-- 1. Mobile numbers verified by a Firebase SMS code (written only by the server after checking Google's signed token).
CREATE TABLE IF NOT EXISTS public.phone_verifications (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  phone text NOT NULL UNIQUE CHECK (phone ~ '^[6-9][0-9]{9}$'),
  provider text NOT NULL DEFAULT 'firebase',
  verified_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.phone_verifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS phone_verifications_own_read ON public.phone_verifications;
CREATE POLICY phone_verifications_own_read ON public.phone_verifications FOR SELECT TO authenticated USING (user_id = auth.uid());

-- Every SMS code request, so the 10,000/month free quota can be watched and abuse rate-limited.
CREATE TABLE IF NOT EXISTS public.otp_requests (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  phone text NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('login', 'register', 'vote')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS otp_requests_month ON public.otp_requests (created_at);
CREATE INDEX IF NOT EXISTS otp_requests_phone ON public.otp_requests (phone, created_at);
ALTER TABLE public.otp_requests ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.mobile_verified(_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p JOIN public.phone_verifications v ON v.user_id = p.id
    WHERE p.id = _uid AND v.phone = public.mobile10(p.phone)
  ) OR EXISTS (
    SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id = p.id
    WHERE p.id = _uid AND length(public.mobile10(p.phone)) = 10
      AND u.phone_confirmed_at IS NOT NULL AND public.mobile10(u.phone) = public.mobile10(p.phone)
  ) OR EXISTS (
    SELECT 1 FROM public.profiles p JOIN public.phone_entry_requests r ON r.account_id = p.id AND r.status = 'approved'
    WHERE p.id = _uid AND r.phone = public.mobile10(p.phone)
  )
$$;

-- 2. Admin system alerts (red bell). One open row per problem; repeats raise its count.
CREATE TABLE IF NOT EXISTS public.admin_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('otp_quota', 'otp_failure', 'whatsapp', 'payment', 'database', 'auth', 'push', 'service')),
  dedupe_key text NOT NULL,
  message_te text NOT NULL,
  message_en text NOT NULL,
  details text,
  occurrences integer NOT NULL DEFAULT 1,
  first_at timestamptz NOT NULL DEFAULT now(),
  last_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid
);
CREATE UNIQUE INDEX IF NOT EXISTS admin_alerts_open_key ON public.admin_alerts (dedupe_key) WHERE resolved_at IS NULL;
ALTER TABLE public.admin_alerts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS admin_alerts_admin_read ON public.admin_alerts;
CREATE POLICY admin_alerts_admin_read ON public.admin_alerts FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.raise_admin_alert(_kind text, _key text, _te text, _en text, _details text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE aid uuid;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND current_setting('app.alert_trusted', true) IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'SERVICE_ONLY'; END IF;
  UPDATE public.admin_alerts SET occurrences = occurrences + 1, last_at = now(), details = coalesce(left(_details, 2000), details)
  WHERE dedupe_key = _key AND resolved_at IS NULL RETURNING id INTO aid;
  IF aid IS NULL THEN
    INSERT INTO public.admin_alerts (kind, dedupe_key, message_te, message_en, details) VALUES (_kind, _key, left(_te, 500), left(_en, 500), left(_details, 2000))
    ON CONFLICT (dedupe_key) WHERE resolved_at IS NULL DO UPDATE SET occurrences = public.admin_alerts.occurrences + 1, last_at = now()
    RETURNING id INTO aid;
  END IF;
  RETURN aid;
END $$;
REVOKE ALL ON FUNCTION public.raise_admin_alert(text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.raise_admin_alert(text, text, text, text, text) TO service_role;

-- Browsers may report only a fixed set of problems, at most 10 per hour per account.
CREATE TABLE IF NOT EXISTS public.client_alert_reports (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL, kind text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.client_alert_reports ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.report_client_alert(_kind text, _code text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE te text; en text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  IF (SELECT count(*) FROM public.client_alert_reports WHERE user_id = auth.uid() AND created_at > now() - interval '1 hour') >= 10 THEN RETURN; END IF;
  CASE
    WHEN _kind = 'otp_quota' THEN te := 'Firebase SMS OTP ఉచిత కోటా అయిపోయింది — కోడ్‌లు వెళ్లడం లేదు'; en := 'Firebase SMS OTP quota exceeded — codes are not being sent';
    WHEN _kind = 'otp_failure' THEN te := 'SMS OTP కోడ్ పంపడం విఫలమవుతోంది'; en := 'SMS OTP sending is failing';
    WHEN _kind = 'auth' THEN te := 'లాగిన్ / ఖాతా లోపం వస్తోంది'; en := 'Login / account errors are occurring';
    WHEN _kind = 'whatsapp' THEN te := 'వాట్సాప్ ఆహ్వానం తెరవడం విఫలమైంది'; en := 'WhatsApp invite could not be opened';
    ELSE RETURN;
  END CASE;
  INSERT INTO public.client_alert_reports (user_id, kind) VALUES (auth.uid(), _kind);
  PERFORM set_config('app.alert_trusted', '1', true);
  PERFORM public.raise_admin_alert(_kind, _kind || ':' || left(regexp_replace(coalesce(_code, ''), '[^a-z0-9/_-]', '', 'gi'), 60), te, en, left(coalesce(_code, ''), 200));
  PERFORM set_config('app.alert_trusted', '', true);
END $$;
GRANT EXECUTE ON FUNCTION public.report_client_alert(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.resolve_admin_alert(_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  UPDATE public.admin_alerts SET resolved_at = now(), resolved_by = auth.uid() WHERE id = _id AND resolved_at IS NULL;
END $$;
GRANT EXECUTE ON FUNCTION public.resolve_admin_alert(uuid) TO authenticated;

-- OTP request gate: rate limits plus the 80% / 100% monthly quota alerts.
CREATE OR REPLACE FUNCTION public.request_otp_slot(_phone text, _purpose text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE month_used integer; limit_month integer := 10000; mob text := public.mobile10(_phone);
BEGIN
  IF mob IS NULL OR mob !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'VALID_MOBILE_REQUIRED'; END IF;
  IF _purpose NOT IN ('login', 'register', 'vote') THEN RAISE EXCEPTION 'BAD_PURPOSE'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.id IS DISTINCT FROM auth.uid() AND public.mobile10(p.phone) = mob) THEN RAISE EXCEPTION 'MOBILE_ALREADY_REGISTERED'; END IF;
  IF (SELECT count(*) FROM public.otp_requests WHERE otp_requests.phone = mob AND created_at > now() - interval '1 day') >= 5
     OR (auth.uid() IS NOT NULL AND (SELECT count(*) FROM public.otp_requests WHERE user_id = auth.uid() AND created_at > now() - interval '1 day') >= 5) THEN
    RAISE EXCEPTION 'OTP_DAILY_LIMIT';
  END IF;
  SELECT count(*) INTO month_used FROM public.otp_requests WHERE created_at >= date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata';
  PERFORM set_config('app.alert_trusted', '1', true);
  IF month_used >= limit_month THEN
    PERFORM public.raise_admin_alert('otp_quota', 'otp_quota:100:' || to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM'),
      'ఈ నెల Firebase SMS OTP 10,000 ఉచిత కోటా అయిపోయింది', 'Monthly Firebase SMS OTP free quota (10,000) is used up', month_used || ' codes requested this month');
    PERFORM set_config('app.alert_trusted', '', true);
    RAISE EXCEPTION 'OTP_QUOTA_EXCEEDED';
  ELSIF month_used >= limit_month * 0.8 THEN
    PERFORM public.raise_admin_alert('otp_quota', 'otp_quota:80:' || to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM'),
      'Firebase SMS OTP ఉచిత కోటాలో 80% వాడేశారు', 'Firebase SMS OTP free quota is 80% used', month_used || ' of 10,000 codes requested this month');
  END IF;
  PERFORM set_config('app.alert_trusted', '', true);
  INSERT INTO public.otp_requests (user_id, phone, purpose) VALUES (auth.uid(), mob, _purpose);
  RETURN jsonb_build_object('month_used', month_used + 1, 'limit', limit_month);
END $$;
GRANT EXECUTE ON FUNCTION public.request_otp_slot(text, text) TO anon, authenticated;

-- 3. WhatsApp profession invites. The invite never logs anyone in by itself (see join page).
CREATE TABLE IF NOT EXISTS public.invites (
  code text PRIMARY KEY CHECK (code ~ '^[a-z0-9]{10}$'),
  inviter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  phone text NOT NULL CHECK (phone ~ '^[6-9][0-9]{9}$'),
  profession text NOT NULL CHECK (char_length(profession) BETWEEN 2 AND 40),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 days',
  claimed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  claimed_at timestamptz
);
CREATE INDEX IF NOT EXISTS invites_inviter ON public.invites (inviter_id, created_at);
ALTER TABLE public.invites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS invites_own_read ON public.invites;
CREATE POLICY invites_own_read ON public.invites FOR SELECT TO authenticated USING (inviter_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.create_invite(_phone text, _profession text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c text; mob text := public.mobile10(_phone); admin boolean := public.has_role(auth.uid(), 'admin');
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  IF mob IS NULL OR mob !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'VALID_MOBILE_REQUIRED'; END IF;
  IF char_length(trim(coalesce(_profession, ''))) NOT BETWEEN 2 AND 40 THEN RAISE EXCEPTION 'PROFESSION_REQUIRED'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles p WHERE public.mobile10(p.phone) = mob) THEN RAISE EXCEPTION 'ALREADY_MEMBER'; END IF;
  IF NOT admin AND (SELECT count(*) FROM public.invites WHERE inviter_id = auth.uid() AND created_at > now() - interval '1 day') >= 20 THEN RAISE EXCEPTION 'INVITE_DAILY_LIMIT'; END IF;
  SELECT code INTO c FROM public.invites WHERE inviter_id = auth.uid() AND invites.phone = mob AND claimed_by IS NULL AND expires_at > now() LIMIT 1;
  IF c IS NOT NULL THEN
    UPDATE public.invites SET profession = trim(_profession) WHERE code = c;
    RETURN c;
  END IF;
  c := lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  INSERT INTO public.invites (code, inviter_id, phone, profession) VALUES (c, auth.uid(), mob, trim(_profession));
  RETURN c;
END $$;
GRANT EXECUTE ON FUNCTION public.create_invite(text, text) TO authenticated;

-- Public preview of an invite: profession, inviter's first name, last 4 digits only.
CREATE OR REPLACE FUNCTION public.invite_preview(_code text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('profession', i.profession, 'inviter', split_part(coalesce(nullif(trim(p.full_name), ''), 'గాయత్రి సభ్యులు'), ' ', 1),
    'phone_tail', right(i.phone, 4), 'claimed', i.claimed_by IS NOT NULL, 'expired', i.expires_at <= now(), 'referral_code', p.referral_code)
  FROM public.invites i JOIN public.profiles p ON p.id = i.inviter_id WHERE i.code = lower(trim(_code))
$$;
GRANT EXECUTE ON FUNCTION public.invite_preview(text) TO anon, authenticated;

-- After the invited person signs in, the invite fills their number (unverified) and profession and credits the inviter.
CREATE OR REPLACE FUNCTION public.claim_invite(_code text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i public.invites; me public.profiles; ref_code text; phone_set boolean := false;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  SELECT * INTO i FROM public.invites WHERE code = lower(trim(_code)) FOR UPDATE;
  IF i.code IS NULL THEN RAISE EXCEPTION 'INVITE_NOT_FOUND'; END IF;
  IF i.claimed_by IS NOT NULL AND i.claimed_by <> auth.uid() THEN RAISE EXCEPTION 'INVITE_USED'; END IF;
  IF i.expires_at <= now() AND i.claimed_by IS NULL THEN RAISE EXCEPTION 'INVITE_EXPIRED'; END IF;
  IF i.inviter_id = auth.uid() THEN RAISE EXCEPTION 'OWN_INVITE'; END IF;
  SELECT * INTO me FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF coalesce(public.mobile10(me.phone), '') = '' AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE public.mobile10(phone) = i.phone) THEN
    UPDATE public.profiles SET phone = i.phone WHERE id = auth.uid();
    phone_set := true;
  END IF;
  UPDATE public.invites SET claimed_by = auth.uid(), claimed_at = coalesce(claimed_at, now()) WHERE code = i.code;
  SELECT referral_code INTO ref_code FROM public.profiles WHERE id = i.inviter_id;
  IF ref_code IS NOT NULL THEN PERFORM public.apply_referral(ref_code); END IF;
  RETURN jsonb_build_object('profession', i.profession, 'phone_set', phone_set, 'phone_matches', public.mobile10(coalesce((SELECT phone FROM public.profiles WHERE id = auth.uid()), '')) = i.phone);
END $$;
GRANT EXECUTE ON FUNCTION public.claim_invite(text) TO authenticated;

-- 4. Award categories editable by the admin (the 12 starting ones are seeded).
CREATE TABLE IF NOT EXISTS public.award_categories (
  key text PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  label text NOT NULL CHECK (char_length(label) BETWEEN 2 AND 60),
  note text CHECK (note IS NULL OR char_length(note) <= 80),
  sort integer NOT NULL DEFAULT 100,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.award_categories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS award_categories_public_read ON public.award_categories;
CREATE POLICY award_categories_public_read ON public.award_categories FOR SELECT TO anon, authenticated USING (active OR public.has_role(auth.uid(), 'admin'));
INSERT INTO public.award_categories (key, label, note, sort) VALUES
  ('influencer', 'Best Influencer', NULL, 1), ('politician', 'Best Politician', NULL, 2), ('teacher', 'Best Teacher', NULL, 3),
  ('lecturer', 'Best Lecturer', NULL, 4), ('service_provider', 'Best Service Provider', 'Plumber / Electrician / Mechanic / Carpenter', 5),
  ('driver_owner', 'Best Driver & Vehicle Owner', NULL, 6), ('woman_achiever', 'Best Woman Achiever', NULL, 7), ('businessman', 'Best Businessman', NULL, 8),
  ('farmer', 'Best Farmer', NULL, 9), ('student', 'Best Student', NULL, 10), ('community_builder', 'Best Community Builder', 'Top Subscribers / Referrals', 11),
  ('other', 'Other Profession', NULL, 12)
ON CONFLICT (key) DO NOTHING;
ALTER TABLE public.award_entries DROP CONSTRAINT IF EXISTS award_entries_category_check;
ALTER TABLE public.award_entries DROP CONSTRAINT IF EXISTS award_entries_category_fkey;
ALTER TABLE public.award_entries ADD CONSTRAINT award_entries_category_fkey FOREIGN KEY (category) REFERENCES public.award_categories(key) ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION public.admin_save_award_category(_key text, _label text, _note text DEFAULT NULL, _sort integer DEFAULT 100) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k text := lower(trim(_key));
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  IF k = '' OR k IS NULL THEN k := 'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10); END IF;
  INSERT INTO public.award_categories (key, label, note, sort, active) VALUES (k, trim(_label), nullif(trim(coalesce(_note, '')), ''), coalesce(_sort, 100), true)
  ON CONFLICT (key) DO UPDATE SET label = EXCLUDED.label, note = EXCLUDED.note, sort = EXCLUDED.sort, active = true;
  RETURN k;
END $$;
GRANT EXECUTE ON FUNCTION public.admin_save_award_category(text, text, text, integer) TO authenticated;

-- Categories with entries are hidden rather than deleted, so nobody's votes disappear.
CREATE OR REPLACE FUNCTION public.admin_delete_award_category(_key text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  IF _key = 'other' THEN RAISE EXCEPTION 'CATEGORY_REQUIRED'; END IF;
  IF EXISTS (SELECT 1 FROM public.award_entries WHERE category = _key) THEN
    UPDATE public.award_categories SET active = false WHERE key = _key; RETURN 'hidden';
  END IF;
  DELETE FROM public.award_categories WHERE key = _key; RETURN 'deleted';
END $$;
GRANT EXECUTE ON FUNCTION public.admin_delete_award_category(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_my_award_entry(_category text, _state text, _profession text DEFAULT NULL, _town text DEFAULT NULL, _about text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE previous text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  IF now() > public.award_deadline() THEN RAISE EXCEPTION 'CONTEST_CLOSED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.award_categories WHERE key = _category AND active) THEN RAISE EXCEPTION 'CATEGORY_REQUIRED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND length(public.mobile10(phone)) = 10) THEN RAISE EXCEPTION 'MOBILE_REQUIRED'; END IF;
  SELECT category INTO previous FROM public.award_entries WHERE user_id = auth.uid() FOR UPDATE;
  IF previous IS NOT NULL AND previous <> _category THEN DELETE FROM public.award_votes WHERE nominee_id = auth.uid(); END IF;
  INSERT INTO public.award_entries (user_id, category, state, profession, town, about)
  VALUES (auth.uid(), _category, _state, CASE WHEN _category = 'other' THEN nullif(trim(_profession), '') END, nullif(trim(_town), ''), nullif(trim(_about), ''))
  ON CONFLICT (user_id) DO UPDATE SET category = EXCLUDED.category, state = EXCLUDED.state, profession = EXCLUDED.profession,
    town = EXCLUDED.town, about = EXCLUDED.about, updated_at = now();
END $$;

-- Voting needs a verified mobile up front, so a recorded vote is a counted vote.
CREATE OR REPLACE FUNCTION public.cast_award_vote(_nominee uuid, _device text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE entry public.award_entries; mobile text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  IF now() > public.award_deadline() THEN RAISE EXCEPTION 'CONTEST_CLOSED'; END IF;
  IF _device IS NULL OR char_length(_device) NOT BETWEEN 16 AND 80 THEN RAISE EXCEPTION 'DEVICE_REQUIRED'; END IF;
  SELECT public.mobile10(phone) INTO mobile FROM public.profiles WHERE id = auth.uid();
  IF mobile IS NULL OR length(mobile) <> 10 THEN RAISE EXCEPTION 'MOBILE_REQUIRED'; END IF;
  IF NOT public.mobile_verified(auth.uid()) THEN RAISE EXCEPTION 'MOBILE_NOT_VERIFIED'; END IF;
  SELECT * INTO entry FROM public.award_entries WHERE user_id = _nominee;
  IF entry.user_id IS NULL OR NOT public.account_allowed(entry.user_id) THEN RAISE EXCEPTION 'NOMINEE_NOT_FOUND'; END IF;
  IF entry.user_id = auth.uid() THEN RAISE EXCEPTION 'SELF_VOTE'; END IF;
  IF EXISTS (SELECT 1 FROM public.award_votes WHERE category = entry.category AND voter_id = auth.uid()) THEN RAISE EXCEPTION 'ALREADY_VOTED'; END IF;
  IF EXISTS (SELECT 1 FROM public.award_votes WHERE category = entry.category AND voter_mobile = mobile) THEN RAISE EXCEPTION 'MOBILE_USED'; END IF;
  IF EXISTS (SELECT 1 FROM public.award_votes WHERE category = entry.category AND device_id = _device) THEN RAISE EXCEPTION 'DEVICE_USED'; END IF;
  INSERT INTO public.award_votes (voter_id, category, nominee_id, voter_mobile, device_id) VALUES (auth.uid(), entry.category, entry.user_id, mobile, _device);
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'ALREADY_VOTED';
END $$;

-- Names of verified voters only; mobile numbers are never returned.
CREATE OR REPLACE FUNCTION public.award_voters(_nominee uuid) RETURNS TABLE (name text, voted_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN coalesce(p.hide_name, false) OR nullif(trim(p.full_name), '') IS NULL THEN 'గాయత్రి సభ్యులు' ELSE trim(p.full_name) END, v.created_at
  FROM public.award_votes v JOIN public.profiles p ON p.id = v.voter_id
  WHERE v.nominee_id = _nominee AND public.mobile_verified(v.voter_id)
  ORDER BY v.created_at DESC LIMIT 100
$$;
GRANT EXECUTE ON FUNCTION public.award_voters(uuid) TO anon, authenticated;

-- Overall leader (highest score across every category) for the Victory Box and the daily notice.
CREATE OR REPLACE FUNCTION public.award_overall_leader() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('user_id', s.user_id, 'score', s.score, 'category', s.category, 'state', s.state,
    'name', coalesce(nullif(trim(p.full_name), ''), 'గాయత్రి సభ్యులు'))
  FROM public.award_scores() s JOIN public.profiles p ON p.id = s.user_id
  WHERE s.score > 0 ORDER BY s.score DESC, s.created_at ASC LIMIT 1
$$;
GRANT EXECUTE ON FUNCTION public.award_overall_leader() TO anon, authenticated;

-- The caller's place in their category and the exact gap to the person just above.
CREATE OR REPLACE FUNCTION public.award_my_gap() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH me AS (SELECT category FROM public.award_entries WHERE user_id = auth.uid()),
  ranked AS (
    SELECT s.user_id, s.score, s.votes, s.referrals, row_number() OVER (ORDER BY s.score DESC, s.created_at ASC)::int place
    FROM public.award_scores() s WHERE s.category = (SELECT category FROM me)
  )
  SELECT jsonb_build_object('category', (SELECT category FROM me), 'rank', r.place, 'score', r.score, 'votes', r.votes, 'referrals', r.referrals,
    'total', (SELECT count(*) FROM ranked), 'gap', (SELECT a.score - r.score FROM ranked a WHERE a.place = r.place - 1))
  FROM ranked r WHERE r.user_id = auth.uid()
$$;
GRANT EXECUTE ON FUNCTION public.award_my_gap() TO authenticated;

CREATE TABLE IF NOT EXISTS public.award_notice_log (
  user_id uuid NOT NULL, kind text NOT NULL, day date NOT NULL, detail text,
  PRIMARY KEY (user_id, kind, day)
);
ALTER TABLE public.award_notice_log ENABLE ROW LEVEL SECURITY;

-- Rank 2-5 in a category: one notice a day when someone just above is within reach.
CREATE OR REPLACE FUNCTION public.dispatch_award_gap_notices() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; today date := (now() AT TIME ZONE 'Asia/Kolkata')::date; sent integer := 0; label text;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'SERVICE_ONLY'; END IF;
  FOR r IN
    WITH ranked AS (
      SELECT s.user_id, s.category, s.score, row_number() OVER (PARTITION BY s.category ORDER BY s.score DESC, s.created_at ASC)::int place
      FROM public.award_scores() s
    )
    SELECT b.user_id, b.category, a.score - b.score AS gap FROM ranked b JOIN ranked a ON a.category = b.category AND a.place = b.place - 1
    WHERE b.place BETWEEN 2 AND 5 AND a.score > 0
  LOOP
    IF EXISTS (SELECT 1 FROM public.award_notice_log WHERE user_id = r.user_id AND kind = 'gap' AND day = today) THEN CONTINUE; END IF;
    SELECT c.label INTO label FROM public.award_categories c WHERE c.key = r.category;
    INSERT INTO public.award_notice_log (user_id, kind, day, detail) VALUES (r.user_id, 'gap', today, r.gap::text);
    INSERT INTO public.notifications (user_id, message) VALUES (r.user_id,
      '🔥 ' || coalesce(label, r.category) || ' లో మీరు మీ ముందున్న ప్రత్యర్థి కంటే కేవలం ' || r.gap || ' ఓట్ల తేడాతో మాత్రమే వెనుకబడి ఉన్నారు! మరో ' || (r.gap + 1) || ' ఓట్లు సాధిస్తే మీరు పై స్థానానికి చేరుకుంటారు.');
    sent := sent + 1;
  END LOOP;
  RETURN sent;
END $$;
REVOKE ALL ON FUNCTION public.dispatch_award_gap_notices() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_award_gap_notices() TO service_role;

-- Once a day after 10 AM: tell members who leads overall (respecting each member's daily notice limit).
CREATE OR REPLACE FUNCTION public.dispatch_award_daily_leader() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE leader jsonb := public.award_overall_leader(); today date := (now() AT TIME ZONE 'Asia/Kolkata')::date; msg text; sent integer := 0; u record;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'SERVICE_ONLY'; END IF;
  IF leader IS NULL OR extract(hour FROM now() AT TIME ZONE 'Asia/Kolkata') < 10 THEN RETURN 0; END IF;
  msg := '🏆 గాయత్రి వన్ అవార్డు విన్నింగ్‌లో ' || (leader->>'name') || ' ముందు వరుసలో ఉన్నారు!';
  FOR u IN
    SELECT p.id FROM public.profiles p
    WHERE public.account_allowed(p.id) AND NOT EXISTS (SELECT 1 FROM public.award_notice_log l WHERE l.user_id = p.id AND l.kind = 'leader' AND l.day = today)
    ORDER BY p.created_at LIMIT 500
  LOOP
    INSERT INTO public.award_notice_log (user_id, kind, day, detail) VALUES (u.id, 'leader', today, leader->>'user_id');
    IF public.can_notify(u.id) THEN INSERT INTO public.notifications (user_id, message) VALUES (u.id, msg); sent := sent + 1; END IF;
  END LOOP;
  RETURN sent;
END $$;
REVOKE ALL ON FUNCTION public.dispatch_award_daily_leader() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_award_daily_leader() TO service_role;

-- 5. Village seed listings: the admin onboards the first local drivers and service providers of a village.
CREATE TABLE IF NOT EXISTS public.village_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  town text NOT NULL CHECK (char_length(town) BETWEEN 2 AND 80),
  kind text NOT NULL CHECK (kind IN ('vehicle', 'service')),
  category text NOT NULL CHECK (char_length(category) BETWEEN 2 AND 40),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  phone text NOT NULL CHECK (phone ~ '^[6-9][0-9]{9}$'),
  vehicle_type text CHECK (vehicle_type IS NULL OR char_length(vehicle_type) <= 40),
  consent boolean NOT NULL CHECK (consent),
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (town, kind, phone)
);
CREATE INDEX IF NOT EXISTS village_listings_town ON public.village_listings (lower(town), kind) WHERE active;
ALTER TABLE public.village_listings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS village_listings_admin_read ON public.village_listings;
CREATE POLICY village_listings_admin_read ON public.village_listings FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.admin_add_village_listings(_rows jsonb) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r jsonb; added integer := 0;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  IF jsonb_typeof(_rows) <> 'array' OR jsonb_array_length(_rows) > 50 THEN RAISE EXCEPTION 'MAX_50_ROWS'; END IF;
  FOR r IN SELECT * FROM jsonb_array_elements(_rows) LOOP
    INSERT INTO public.village_listings (town, kind, category, name, phone, vehicle_type, consent, created_by)
    VALUES (trim(r->>'town'), r->>'kind', trim(r->>'category'), trim(r->>'name'), public.mobile10(r->>'phone'), nullif(trim(coalesce(r->>'vehicle_type', '')), ''), (r->>'consent')::boolean, auth.uid())
    ON CONFLICT (town, kind, phone) DO UPDATE SET category = EXCLUDED.category, name = EXCLUDED.name, vehicle_type = EXCLUDED.vehicle_type, active = true;
    added := added + 1;
  END LOOP;
  RETURN added;
END $$;
GRANT EXECUTE ON FUNCTION public.admin_add_village_listings(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_remove_village_listing(_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  UPDATE public.village_listings SET active = false WHERE id = _id;
END $$;
GRANT EXECUTE ON FUNCTION public.admin_remove_village_listing(uuid) TO authenticated;

-- Top local vehicle owners and service providers of a village, for visitors without login.
-- Admin-onboarded people agreed to be listed with their number; app members are reached via the in-app bell.
CREATE OR REPLACE FUNCTION public.village_top(_town text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH t AS (SELECT public.free_work_area_key(_town) k)
  SELECT jsonb_build_object(
    'vehicles', coalesce((SELECT jsonb_agg(x) FROM (
      SELECT jsonb_build_object('id', v.id, 'source', 'listing', 'name', v.name, 'category', v.category, 'vehicle_type', v.vehicle_type, 'phone', v.phone) x
      FROM public.village_listings v, t WHERE v.active AND v.kind = 'vehicle' AND public.free_work_area_key(v.town) = t.k
      ORDER BY v.created_at LIMIT 15) a), '[]'::jsonb),
    'services', coalesce((SELECT jsonb_agg(x) FROM (
      SELECT x FROM (
        SELECT jsonb_build_object('id', v.id::text, 'source', 'listing', 'name', v.name, 'category', v.category, 'phone', v.phone) x, v.created_at at, 1 o
        FROM public.village_listings v, t WHERE v.active AND v.kind = 'service' AND public.free_work_area_key(v.town) = t.k
        UNION ALL
        SELECT jsonb_build_object('id', s.user_id::text, 'source', 'member', 'name', coalesce(nullif(trim(s.display_name), ''), 'సర్వీస్ ప్రొవైడర్'), 'category', coalesce(nullif(s.category, ''), s.service)), s.updated_at, 0
        FROM public.service_profiles s, t WHERE s.published AND public.account_allowed(s.user_id) AND public.free_work_area_key(s.town) = t.k
      ) u ORDER BY o, at LIMIT 15) b), '[]'::jsonb)
  )
$$;
GRANT EXECUTE ON FUNCTION public.village_top(text) TO anon, authenticated;

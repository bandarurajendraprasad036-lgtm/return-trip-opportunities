-- 1. Universal competition boxes (any contest: teams, schools, hotels, people) with options, live votes and
--    member suggestions the admin approves. Seeded with the IPL fan vote as box #1.
-- 2. Bell + mobile fallback: the ring is saved for the account on the server, and a typed 10-digit mobile is
--    saved when the account has none yet, so a late OTP or a failed save never loses the ring or the vote.
-- 3. Votes count with the typed mobile (1 mobile = 1 vote per box / category); `mobile_verified` records
--    whether that mobile was OTP-verified when the vote was cast.
-- 4. Admin "new members": anyone who rang shows as rang, with notifications and OTP shown separately.

CREATE TABLE IF NOT EXISTS public.competition_boxes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  note text CHECK (note IS NULL OR char_length(note) <= 300),
  sort integer NOT NULL DEFAULT 100,
  active boolean NOT NULL DEFAULT true,
  allow_suggestions boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.competition_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  box_id uuid NOT NULL REFERENCES public.competition_boxes(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 80),
  sort integer NOT NULL DEFAULT 100,
  status text NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending')),
  suggested_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS competition_options_box_label ON public.competition_options (box_id, lower(label));

CREATE TABLE IF NOT EXISTS public.competition_votes (
  box_id uuid NOT NULL REFERENCES public.competition_boxes(id) ON DELETE CASCADE,
  option_id uuid NOT NULL REFERENCES public.competition_options(id) ON DELETE CASCADE,
  voter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  voter_mobile text NOT NULL CHECK (char_length(voter_mobile) = 10),
  device_id text NOT NULL CHECK (char_length(device_id) BETWEEN 16 AND 80),
  mobile_verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (box_id, voter_id),
  UNIQUE (box_id, voter_mobile),
  UNIQUE (box_id, device_id)
);
CREATE INDEX IF NOT EXISTS competition_votes_option ON public.competition_votes (option_id);

-- Everything goes through the functions below; no direct table access.
ALTER TABLE public.competition_boxes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competition_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competition_votes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.competition_boxes, public.competition_options, public.competition_votes FROM anon, authenticated;

ALTER TABLE public.award_votes ADD COLUMN IF NOT EXISTS mobile_verified boolean NOT NULL DEFAULT true;
ALTER TABLE public.award_votes ALTER COLUMN mobile_verified SET DEFAULT false;

INSERT INTO public.competition_boxes (title, note, sort, allow_suggestions)
SELECT '🏏 మీ ఫేవరెట్ IPL టీమ్ ఏది? — నువ్వా నేనా! (Fan Voting)', 'మీ టీమ్‌కు ఓటు వేయండి — ఏ టీమ్ ముందంజలో ఉందో లైవ్‌లో చూడండి.', 1, false
WHERE NOT EXISTS (SELECT 1 FROM public.competition_boxes WHERE title LIKE '%IPL%');

INSERT INTO public.competition_options (box_id, label, sort)
SELECT b.id, t.label, t.sort
FROM public.competition_boxes b
CROSS JOIN (VALUES
  ('🧡 SRH (సన్‌రైజర్స్ హైదరాబాద్)', 1), ('❤️ RCB (రాయల్ ఛాలెంజర్స్ బెంగళూరు)', 2), ('💛 CSK (చెన్నై సూపర్ కింగ్స్)', 3),
  ('💙 MI (ముంబై ఇండియన్స్)', 4), ('💜 KKR (కోల్‌కతా నైట్ రైడర్స్)', 5), ('🩵 GT (గుజరాత్ టైటాన్స్)', 6),
  ('💗 RR (రాజస్థాన్ రాయల్స్)', 7), ('🔵 DC (ఢిల్లీ క్యాపిటల్స్)', 8), ('🟢 LSG (లక్నో సూపర్ జెయింట్స్)', 9), ('🔴 PBKS (పంజాబ్ కింగ్స్)', 10)
) AS t(label, sort)
WHERE b.title LIKE '%IPL%'
ON CONFLICT DO NOTHING;

-- Boxes for members/guests: approved options with live counts and %, plus the caller's own vote per box.
CREATE OR REPLACE FUNCTION public.competition_board()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id, 'title', b.title, 'note', b.note, 'allow_suggestions', b.allow_suggestions,
    'total', (SELECT count(*) FROM public.competition_votes v WHERE v.box_id = b.id),
    'my_vote', (SELECT v.option_id FROM public.competition_votes v WHERE v.box_id = b.id AND v.voter_id = auth.uid()),
    'options', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label, 'votes', o.votes,
        'pct', CASE WHEN o.total > 0 THEN round(o.votes * 100.0 / o.total, 1) ELSE 0 END) ORDER BY o.votes DESC, o.sort, o.label), '[]'::jsonb)
      FROM (SELECT x.id, x.label, x.sort,
          (SELECT count(*) FROM public.competition_votes v WHERE v.option_id = x.id) AS votes,
          (SELECT count(*) FROM public.competition_votes v WHERE v.box_id = b.id) AS total
        FROM public.competition_options x WHERE x.box_id = b.id AND x.status = 'approved') o)
  ) ORDER BY b.sort, b.created_at), '[]'::jsonb)
  FROM public.competition_boxes b WHERE b.active
$function$;

CREATE OR REPLACE FUNCTION public.cast_competition_vote(_option uuid, _device text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE opt public.competition_options; mobile text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  IF _device IS NULL OR char_length(_device) NOT BETWEEN 16 AND 80 THEN RAISE EXCEPTION 'DEVICE_REQUIRED'; END IF;
  SELECT public.mobile10(phone) INTO mobile FROM public.profiles WHERE id = auth.uid();
  IF mobile IS NULL OR mobile !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'MOBILE_REQUIRED'; END IF;
  SELECT o.* INTO opt FROM public.competition_options o JOIN public.competition_boxes b ON b.id = o.box_id
  WHERE o.id = _option AND o.status = 'approved' AND b.active;
  IF opt.id IS NULL THEN RAISE EXCEPTION 'OPTION_NOT_FOUND'; END IF;
  IF EXISTS (SELECT 1 FROM public.competition_votes WHERE box_id = opt.box_id AND voter_id = auth.uid()) THEN RAISE EXCEPTION 'ALREADY_VOTED'; END IF;
  IF EXISTS (SELECT 1 FROM public.competition_votes WHERE box_id = opt.box_id AND voter_mobile = mobile) THEN RAISE EXCEPTION 'MOBILE_USED'; END IF;
  IF EXISTS (SELECT 1 FROM public.competition_votes WHERE box_id = opt.box_id AND device_id = _device) THEN RAISE EXCEPTION 'DEVICE_USED'; END IF;
  INSERT INTO public.competition_votes (box_id, option_id, voter_id, voter_mobile, device_id, mobile_verified)
  VALUES (opt.box_id, opt.id, auth.uid(), mobile, _device, public.mobile_verified(auth.uid()));
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'ALREADY_VOTED';
END $function$;

-- Member suggests a name/option; it joins the box once the admin approves it.
CREATE OR REPLACE FUNCTION public.suggest_competition_option(_box uuid, _label text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE clean text := left(trim(regexp_replace(coalesce(_label, ''), '\s+', ' ', 'g')), 80);
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  IF char_length(clean) < 2 THEN RAISE EXCEPTION 'LABEL_REQUIRED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.competition_boxes WHERE id = _box AND active AND allow_suggestions) THEN RAISE EXCEPTION 'SUGGESTIONS_CLOSED'; END IF;
  IF (SELECT count(*) FROM public.competition_options WHERE suggested_by = auth.uid() AND status = 'pending') >= 3 THEN RAISE EXCEPTION 'TOO_MANY_SUGGESTIONS'; END IF;
  INSERT INTO public.competition_options (box_id, label, sort, status, suggested_by) VALUES (_box, clean, 1000, 'pending', auth.uid());
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'ALREADY_LISTED';
END $function$;

-- Admin: every box (also hidden ones) with every option (also pending suggestions) and vote counts.
CREATE OR REPLACE FUNCTION public.admin_competition_boxes()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id, 'title', b.title, 'note', b.note, 'sort', b.sort, 'active', b.active, 'allow_suggestions', b.allow_suggestions,
    'total', (SELECT count(*) FROM public.competition_votes v WHERE v.box_id = b.id),
    'unverified', (SELECT count(*) FROM public.competition_votes v WHERE v.box_id = b.id AND NOT v.mobile_verified),
    'options', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label, 'sort', o.sort, 'status', o.status,
        'suggested_by', coalesce(nullif(trim(p.full_name), ''), public.mobile10(p.phone), ''),
        'votes', (SELECT count(*) FROM public.competition_votes v WHERE v.option_id = o.id)) ORDER BY o.status DESC, o.sort, o.label), '[]'::jsonb)
      FROM public.competition_options o LEFT JOIN public.profiles p ON p.id = o.suggested_by WHERE o.box_id = b.id)
  ) ORDER BY b.sort, b.created_at), '[]'::jsonb) FROM public.competition_boxes b);
END $function$;

CREATE OR REPLACE FUNCTION public.admin_save_competition_box(_id uuid, _title text, _note text, _sort integer, _active boolean, _allow_suggestions boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE saved uuid;
  clean_title text := left(trim(coalesce(_title, '')), 120);
  clean_note text := nullif(left(trim(coalesce(_note, '')), 300), '');
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  IF char_length(clean_title) < 2 THEN RAISE EXCEPTION 'TITLE_REQUIRED'; END IF;
  IF _id IS NULL THEN
    INSERT INTO public.competition_boxes (title, note, sort, active, allow_suggestions)
    VALUES (clean_title, clean_note, least(greatest(coalesce(_sort, 100), 1), 9999), coalesce(_active, true), coalesce(_allow_suggestions, false))
    RETURNING id INTO saved;
  ELSE
    UPDATE public.competition_boxes SET title = clean_title, note = clean_note, sort = least(greatest(coalesce(_sort, 100), 1), 9999),
      active = coalesce(_active, true), allow_suggestions = coalesce(_allow_suggestions, false)
    WHERE id = _id RETURNING id INTO saved;
    IF saved IS NULL THEN RAISE EXCEPTION 'BOX_NOT_FOUND'; END IF;
  END IF;
  RETURN saved;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_delete_competition_box(_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  DELETE FROM public.competition_boxes WHERE id = _id;
END $function$;

-- Admin adds (no _id) or edits an option; admin-saved options are approved straight away.
CREATE OR REPLACE FUNCTION public.admin_save_competition_option(_id uuid, _box uuid, _label text, _sort integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE saved uuid; clean text := left(trim(coalesce(_label, '')), 80);
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  IF char_length(clean) < 1 THEN RAISE EXCEPTION 'LABEL_REQUIRED'; END IF;
  IF _id IS NULL THEN
    INSERT INTO public.competition_options (box_id, label, sort) VALUES (_box, clean, least(greatest(coalesce(_sort, 100), 1), 9999)) RETURNING id INTO saved;
  ELSE
    UPDATE public.competition_options SET label = clean, sort = least(greatest(coalesce(_sort, 100), 1), 9999), status = 'approved'
    WHERE id = _id RETURNING id INTO saved;
    IF saved IS NULL THEN RAISE EXCEPTION 'OPTION_NOT_FOUND'; END IF;
  END IF;
  RETURN saved;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'ALREADY_LISTED';
END $function$;

-- Approve a member's suggestion, or reject it (removed). Deleting an option also removes its votes.
CREATE OR REPLACE FUNCTION public.admin_review_competition_option(_id uuid, _approve boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  IF _approve THEN UPDATE public.competition_options SET status = 'approved', sort = least(sort, 999) WHERE id = _id;
  ELSE DELETE FROM public.competition_options WHERE id = _id; END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_delete_competition_option(_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  DELETE FROM public.competition_options WHERE id = _id;
END $function$;

-- The ring is saved on the server for the signed-in account. A typed mobile is saved when the account has none
-- (never replaces a saved number, never takes another account's number), so votes can count right away.
CREATE OR REPLACE FUNCTION public.record_my_bell(_mobile text DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE me uuid := auth.uid(); current_mobile text; typed text := public.mobile10(coalesce(_mobile, ''));
BEGIN
  IF me IS NULL OR NOT public.account_allowed(me) THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'; END IF;
  SELECT public.mobile10(phone) INTO current_mobile FROM public.profiles WHERE id = me;
  IF (current_mobile IS NULL OR current_mobile !~ '^[6-9][0-9]{9}$') AND nullif(trim(coalesce(_mobile, '')), '') IS NOT NULL THEN
    IF typed IS NULL OR typed !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'MOBILE_INVALID'; END IF;
    IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.id <> me AND public.mobile10(p.phone) = typed) THEN RAISE EXCEPTION 'MOBILE_ALREADY_REGISTERED'; END IF;
    UPDATE public.profiles SET phone = typed WHERE id = me;
    current_mobile := typed;
  END IF;
  UPDATE public.profiles SET bell_activated_at = coalesce(bell_activated_at, now()) WHERE id = me;
  RETURN jsonb_build_object('mobile', current_mobile, 'verified', public.mobile_verified(me));
END $function$;

-- Award votes: the account's saved mobile counts (1 mobile + 1 phone = 1 vote per category), OTP or not.
CREATE OR REPLACE FUNCTION public.cast_award_vote(_nominee uuid, _device text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  INSERT INTO public.award_votes (voter_id, category, nominee_id, voter_mobile, device_id, mobile_verified)
  VALUES (auth.uid(), entry.category, entry.user_id, mobile, _device, public.mobile_verified(auth.uid()));
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'ALREADY_VOTED';
END $function$;

-- Admin "new members": bell = rang (saved ring, main bell run or push on); push and OTP shown separately.
DROP FUNCTION IF EXISTS public.admin_new_members(integer);
CREATE FUNCTION public.admin_new_members(_days integer DEFAULT 30)
 RETURNS TABLE(user_id uuid, full_name text, email text, phone text, town text, joined_at timestamp with time zone, method text, bell boolean, stage text, last_update_day date, last_update_kind text, opted_out boolean, bell_at timestamp with time zone, push boolean, mobile_verified boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(_days, 30), 365)));
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN RAISE EXCEPTION 'ADMIN_ONLY' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  WITH members AS (
    SELECT p.id, p.full_name, p.email, public.mobile10(p.phone) mobile, p.location, p.created_at,
           coalesce(p.bell_activated_at, (SELECT r.requested_at FROM public.main_bell_runs r WHERE r.user_id = p.id)) rang_at,
           public.push_active(p.id) push_on
      FROM public.profiles p WHERE p.created_at >= since
  )
  SELECT m.id, coalesce(m.full_name, ''), m.email, coalesce(m.mobile, ''), coalesce(nullif(m.location, ''), o.town, ''), m.created_at,
         CASE WHEN m.email IS NOT NULL THEN 'gmail' WHEN o.started_at IS NOT NULL AND o.started_at <= m.created_at + interval '5 minutes' THEN 'whatsapp' ELSE 'mobile' END,
         (m.rang_at IS NOT NULL OR m.push_on), coalesce(o.stage, 'registered'), o.last_sent_day, o.last_kind,
         EXISTS (SELECT 1 FROM public.whatsapp_opt_outs x WHERE public.mobile10(x.phone) = m.mobile),
         m.rang_at, m.push_on, public.mobile_verified(m.id)
    FROM members m
    LEFT JOIN public.whatsapp_onboarding o ON o.phone = m.mobile
  UNION ALL
  SELECT NULL::uuid, '', NULL::text, o.phone, coalesce(o.town, ''), o.started_at, 'whatsapp', false, o.stage, o.last_sent_day, o.last_kind,
         EXISTS (SELECT 1 FROM public.whatsapp_opt_outs x WHERE public.mobile10(x.phone) = o.phone),
         NULL::timestamptz, false, false
    FROM public.whatsapp_onboarding o
   WHERE o.started_at >= since
     AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE public.mobile10(p.phone) = o.phone OR p.id = o.user_id)
  ORDER BY 6 DESC
  LIMIT 500;
END $function$;

REVOKE ALL ON FUNCTION public.admin_new_members(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_new_members(integer) TO authenticated;
REVOKE ALL ON FUNCTION public.competition_board() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.competition_board() TO anon, authenticated;
REVOKE ALL ON FUNCTION public.cast_competition_vote(uuid, text), public.suggest_competition_option(uuid, text), public.record_my_bell(text),
  public.admin_competition_boxes(), public.admin_save_competition_box(uuid, text, text, integer, boolean, boolean), public.admin_delete_competition_box(uuid),
  public.admin_save_competition_option(uuid, uuid, text, integer), public.admin_review_competition_option(uuid, boolean), public.admin_delete_competition_option(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cast_competition_vote(uuid, text), public.suggest_competition_option(uuid, text), public.record_my_bell(text),
  public.admin_competition_boxes(), public.admin_save_competition_box(uuid, text, text, integer, boolean, boolean), public.admin_delete_competition_box(uuid),
  public.admin_save_competition_option(uuid, uuid, text, integer), public.admin_review_competition_option(uuid, boolean), public.admin_delete_competition_option(uuid)
  TO authenticated;

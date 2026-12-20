-- Prize money ON/OFF + amount text for every competition box and every award category (OFF by default).
-- OFF: no prize label anywhere. Votes always count the same either way.

ALTER TABLE public.competition_boxes ADD COLUMN IF NOT EXISTS prize_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.competition_boxes ADD COLUMN IF NOT EXISTS prize_text text CHECK (prize_text IS NULL OR char_length(prize_text) <= 200);
ALTER TABLE public.award_categories ADD COLUMN IF NOT EXISTS prize_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.award_categories ADD COLUMN IF NOT EXISTS prize_text text CHECK (prize_text IS NULL OR char_length(prize_text) <= 200);

-- Members/guests only ever receive the prize text while its switch is ON.
CREATE OR REPLACE FUNCTION public.competition_board()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id, 'title', b.title, 'note', b.note, 'allow_suggestions', b.allow_suggestions,
    'prize', CASE WHEN b.prize_enabled THEN nullif(trim(coalesce(b.prize_text, '')), '') END,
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
    'prize_enabled', b.prize_enabled, 'prize_text', b.prize_text,
    'total', (SELECT count(*) FROM public.competition_votes v WHERE v.box_id = b.id),
    'unverified', (SELECT count(*) FROM public.competition_votes v WHERE v.box_id = b.id AND NOT v.mobile_verified),
    'options', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label, 'sort', o.sort, 'status', o.status,
        'suggested_by', coalesce(nullif(trim(p.full_name), ''), public.mobile10(p.phone), ''),
        'votes', (SELECT count(*) FROM public.competition_votes v WHERE v.option_id = o.id)) ORDER BY o.status DESC, o.sort, o.label), '[]'::jsonb)
      FROM public.competition_options o LEFT JOIN public.profiles p ON p.id = o.suggested_by WHERE o.box_id = b.id)
  ) ORDER BY b.sort, b.created_at), '[]'::jsonb) FROM public.competition_boxes b);
END $function$;

-- Prize switch + amount for one box or one award category.
CREATE OR REPLACE FUNCTION public.admin_set_competition_prize(_kind text, _id text, _enabled boolean, _text text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE clean text := nullif(left(trim(coalesce(_text, '')), 200), '');
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  IF coalesce(_enabled, false) AND clean IS NULL THEN RAISE EXCEPTION 'PRIZE_TEXT_REQUIRED'; END IF;
  IF _kind = 'box' THEN
    UPDATE public.competition_boxes SET prize_enabled = coalesce(_enabled, false), prize_text = clean WHERE id = _id::uuid;
  ELSIF _kind = 'category' THEN
    UPDATE public.award_categories SET prize_enabled = coalesce(_enabled, false), prize_text = clean WHERE key = _id;
  ELSE RAISE EXCEPTION 'KIND_INVALID'; END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
END $function$;

REVOKE ALL ON FUNCTION public.admin_set_competition_prize(text, text, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_competition_prize(text, text, boolean, text) TO authenticated;

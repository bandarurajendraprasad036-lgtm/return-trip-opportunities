-- Number requests: the owner's wording for the ask, and the 3 answered numbers open only after the asker
-- shares the Gayatri One image (the share tap is the proof, as for record_contact_share).

CREATE OR REPLACE FUNCTION public.community_ask_message(_town text, _name text, _category text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT format('%s అనే వ్యక్తి %s ప్రాంతంలో %s నంబర్ అడిగారు, కాబట్టి మీ దగ్గర ఉంటే దయచేసి ఇవ్వగలరు. పక్కన ఉన్న + నొక్కితే మీ ఫోన్ కాంటాక్ట్ లిస్ట్ ఓపెన్ అవుతుంది — అక్కడి నుండి నంబర్ పంపండి. మీరు పంపిన నంబర్ మా ద్వారా వారికి చేరుతుంది. ఇలాంటి నోటిఫికేషన్లు వద్దనుకుంటే కింద Mute బటన్ నొక్కండి.', _name, _town, _category)
$function$;

CREATE OR REPLACE FUNCTION public.community_ready_message(_category text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT format('ఇదిగో మీరు అడిగిన %s 3 నంబర్లు దొరికాయి! మన గాయత్రి వన్ ఇమేజ్ షేర్ చేయగానే నంబర్లు కనిపిస్తాయి.', _category)
$function$;

ALTER TABLE public.community_asks ADD COLUMN IF NOT EXISTS unlocked_at timestamptz;

-- The asker sees how many numbers arrived; the numbers themselves only after the image share.
CREATE OR REPLACE FUNCTION public.my_community_ask_numbers(_ask uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object('town', a.town, 'category', a.category, 'kind', a.kind, 'ready', a.ready_at IS NOT NULL,
    'locked', a.unlocked_at IS NULL,
    'count', (SELECT count(*) FROM (SELECT 1 FROM public.community_ask_answers WHERE ask_id = a.id AND delivered LIMIT 3) c),
    'contacts', CASE WHEN a.unlocked_at IS NULL THEN '[]'::jsonb ELSE coalesce((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'phone', x.phone) ORDER BY x.created_at)
      FROM (SELECT * FROM public.community_ask_answers WHERE ask_id = a.id AND delivered ORDER BY created_at LIMIT 3) x), '[]'::jsonb) END)
  FROM public.community_asks a WHERE a.id = _ask AND a.requester = auth.uid() AND auth.uid() IS NOT NULL
$function$;

CREATE OR REPLACE FUNCTION public.unlock_community_ask_numbers(_ask uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'LOGIN_REQUIRED' USING ERRCODE = '42501'; END IF;
  UPDATE public.community_asks SET unlocked_at = coalesce(unlocked_at, now())
  WHERE id = _ask AND requester = auth.uid() AND ready_at IS NOT NULL;
  RETURN FOUND;
END $function$;
REVOKE EXECUTE ON FUNCTION public.unlock_community_ask_numbers(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unlock_community_ask_numbers(uuid) TO authenticated;

-- Requests still waiting get the new wording too.
UPDATE public.notifications n
SET message = public.community_ask_message(a.town, public.community_display_name(a.requester), a.category)
FROM public.community_asks a
WHERE n.community_ask = a.id AND a.ready_at IS NULL AND a.created_at > now() - interval '7 days';

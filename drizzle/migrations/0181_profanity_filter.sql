-- Strict abusive / vulgar word filter (English, Telugu script, Tenglish). Generated from src/lib/profanity.ts;
-- src/test/profanity.test.ts checks both lists match. Text is lowercased, invisible characters removed, look-alike
-- symbols mapped (@->a, 0->o, 1->i, $->s ...), and repeated letters squeezed, so "f.u.c.k", "fuuuck" and "lanj@" are caught.
CREATE OR REPLACE FUNCTION public.text_has_profanity(_text text) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public' AS $function$
DECLARE raw text; latin text; spaced text; compact text;
BEGIN
  raw := translate(lower(coalesce(_text, '')), chr(8203) || chr(8204) || chr(8205) || chr(65279), '');
  IF btrim(raw) = '' THEN RETURN false; END IF;
  IF raw ~ '(లంజ|దెంగ|పూకు|పుకు|మొడ్డ|సుల్లి|కొజ్జ|ఎర్రిపూక|ఎర్రిపుక)' THEN RETURN true; END IF;
  latin := regexp_replace(translate(raw, '0134578@$!|', 'oieastbasii'), '(.)\1+', '\1', 'g');
  spaced := ' ' || regexp_replace(latin, '[^a-z]+', ' ', 'g') || ' ';
  IF spaced ~ ' (bastard|bastards|bitch|bitches|cock|cunt|dick|denga|dengu|gandu|harami|koja|moda|nude|nudes|poku|porn|puku|pusy|randi|shit|slut|suli|whore) ' THEN RETURN true; END IF;
  IF spaced ~ ' (ashol|bhenchod|behenchod|bhosd|bulshit|chutiy|dengar|dengey|dengut|eripok|eripuk|fuck|lanja|lanjo|madarchod|motherfuck)' THEN RETURN true; END IF;
  compact := regexp_replace(latin, '[^a-z]+', '', 'g');
  RETURN compact ~ '(behenchod|bhenchod|bhosdik|chutiya|eripok|eripuk|fuck|lanjakod|lanjamund|madarchod|motherfuck)';
END $function$;

-- Posts: keep the existing word and extremism list, and add the strict filter.
CREATE OR REPLACE FUNCTION public.post_text_prohibited(_text text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $function$
  SELECT lower(coalesce(_text,'')) ~ '(^|[^a-z0-9_])(fuck|bitch|bastard|asshole|motherfucker|madarchod|behenchod|bhenchod|chutiya|randi|gandu|harami|lanja|lanjakodaka|dengu|dengey|pooku|modda|sulli)([^a-z0-9_]|$)|లంజ|దెంగ|పూకు|మొడ్డ|సుల్లి|promote terrorism|join isis|terror attack planning|ఉగ్రదాడి ప్రణాళిక|ఉగ్రవాదాన్ని ప్రోత్సహించ|దేశాన్ని నాశనం చేయండి|భారత్ ముర్దాబాద్'
    OR public.text_has_profanity(_text)
$function$;

-- Reels, reel battles and comments: same, keeping the existing list.
CREATE OR REPLACE FUNCTION public.guard_social_content() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE t text;
BEGIN
  t := lower(coalesce(to_jsonb(NEW)->>'caption','') || ' ' || coalesce(to_jsonb(NEW)->>'title','') || ' ' || coalesce(to_jsonb(NEW)->>'body',''));
  IF t ~ '(fuck|bitch|bastard|asshole|motherfucker|madarchod|behenchod|bhenchod|chutiya|gandu|harami|lanja|dengey|pooku|modda|sulli|లంజ|దెంగ|పూకు|మొడ్డ|సుల్లి|లంజకొడుకు|bomb blast|maoist attack)'
    OR public.text_has_profanity(t) THEN
    RAISE EXCEPTION 'BAD_CONTENT';
  END IF;
  RETURN NEW;
END $function$;

-- Profiles, service listings, work entries and user-added categories. Only fields that changed are checked, so a
-- member with an old flagged value can still update other details.
CREATE OR REPLACE FUNCTION public.guard_user_text() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE col text; new_value text;
BEGIN
  FOREACH col IN ARRAY TG_ARGV LOOP
    new_value := to_jsonb(NEW) ->> col;
    IF TG_OP = 'UPDATE' AND new_value IS NOT DISTINCT FROM (to_jsonb(OLD) ->> col) THEN CONTINUE; END IF;
    IF public.text_has_profanity(new_value) THEN RAISE EXCEPTION 'BAD_CONTENT'; END IF;
  END LOOP;
  RETURN NEW;
END $function$;

DROP TRIGGER IF EXISTS a_profiles_user_text ON public.profiles;
CREATE TRIGGER a_profiles_user_text BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_user_text('full_name', 'location', 'public_brand');
DROP TRIGGER IF EXISTS a_service_profiles_user_text ON public.service_profiles;
CREATE TRIGGER a_service_profiles_user_text BEFORE INSERT OR UPDATE ON public.service_profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_user_text('display_name', 'service', 'bio', 'town', 'category');
DROP TRIGGER IF EXISTS a_free_work_entries_user_text ON public.free_work_entries;
CREATE TRIGGER a_free_work_entries_user_text BEFORE INSERT OR UPDATE ON public.free_work_entries
  FOR EACH ROW EXECUTE FUNCTION public.guard_user_text('category', 'area');
DROP TRIGGER IF EXISTS a_discovery_categories_user_text ON public.discovery_categories;
CREATE TRIGGER a_discovery_categories_user_text BEFORE INSERT OR UPDATE ON public.discovery_categories
  FOR EACH ROW EXECUTE FUNCTION public.guard_user_text('name');

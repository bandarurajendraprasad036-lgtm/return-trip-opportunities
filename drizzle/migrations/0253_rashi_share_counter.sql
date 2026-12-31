-- Applied to production on 2026-12-31 (record only).
-- 2027 rashi phalalu share counter: users see only the total (admin ON/OFF); admins see the full list.
CREATE TABLE IF NOT EXISTS public.rashi_shares (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  rashi smallint NOT NULL CHECK (rashi BETWEEN 0 AND 11),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rashi_shares_user_idx ON public.rashi_shares (user_id, rashi, created_at DESC);
ALTER TABLE public.rashi_shares ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rashi_shares FROM anon, authenticated;
GRANT SELECT ON public.rashi_shares TO authenticated;
DROP POLICY IF EXISTS "rashi shares admin read" ON public.rashi_shares;
CREATE POLICY "rashi shares admin read" ON public.rashi_shares FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE OR REPLACE FUNCTION public.record_rashi_share(_rashi integer)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE me uuid := auth.uid();
BEGIN
  IF _rashi IS NULL OR _rashi < 0 OR _rashi > 11 THEN RAISE EXCEPTION 'INVALID_RASHI'; END IF;
  IF me IS NOT NULL AND EXISTS (SELECT 1 FROM public.rashi_shares WHERE user_id = me AND rashi = _rashi AND created_at > now() - interval '30 seconds') THEN RETURN; END IF;
  INSERT INTO public.rashi_shares (rashi, user_id) VALUES (_rashi, me);
END $function$;
REVOKE ALL ON FUNCTION public.record_rashi_share(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_rashi_share(integer) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.rashi_share_count()
 RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN coalesce((SELECT lower(trim(value)) FROM public.app_settings WHERE key = 'rashi_share_counter'), 'on') = 'off'
    THEN NULL ELSE (SELECT count(*) FROM public.rashi_shares) END
$function$;
REVOKE ALL ON FUNCTION public.rashi_share_count() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rashi_share_count() TO anon, authenticated;

INSERT INTO public.app_settings (key, value, updated_at) VALUES ('rashi_share_counter', 'on', now()) ON CONFLICT (key) DO NOTHING;

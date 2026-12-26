-- Applied to Supabase. WhatsApp OTP / logout alerts also push a bell notification to every admin (max once per 5 min per problem).
CREATE OR REPLACE FUNCTION public.raise_admin_alert(_kind text, _key text, _te text, _en text, _details text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE aid uuid; previous timestamptz; fresh boolean := false;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND current_setting('app.alert_trusted', true) IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'SERVICE_ONLY'; END IF;
  SELECT last_at INTO previous FROM public.admin_alerts WHERE dedupe_key = _key AND resolved_at IS NULL;
  UPDATE public.admin_alerts SET occurrences = occurrences + 1, last_at = now(), details = coalesce(left(_details, 2000), details),
    message_te = CASE WHEN _kind = 'whatsapp' THEN left(_te, 500) ELSE message_te END,
    message_en = CASE WHEN _kind = 'whatsapp' THEN left(_en, 500) ELSE message_en END
  WHERE dedupe_key = _key AND resolved_at IS NULL RETURNING id INTO aid;
  IF aid IS NULL THEN
    fresh := true;
    INSERT INTO public.admin_alerts (kind, dedupe_key, message_te, message_en, details) VALUES (_kind, _key, left(_te, 500), left(_en, 500), left(_details, 2000))
    ON CONFLICT (dedupe_key) WHERE resolved_at IS NULL DO UPDATE SET occurrences = public.admin_alerts.occurrences + 1, last_at = now()
    RETURNING id INTO aid;
  END IF;
  IF _kind = 'whatsapp' AND (fresh OR previous IS NULL OR previous < now() - interval '5 minutes') THEN
    INSERT INTO public.notifications (user_id, message, admin_bell)
    SELECT r.user_id, left(_te, 500), true FROM public.user_roles r WHERE r.role = 'admin';
  END IF;
  RETURN aid;
END $function$;

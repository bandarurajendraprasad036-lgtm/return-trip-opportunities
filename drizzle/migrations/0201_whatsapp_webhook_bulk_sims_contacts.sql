-- 1) Incoming WhatsApp messages on the Main Promotion SIM (WaSender webhook): each message once (retries skipped),
--    "OK" confirmations recorded, NO / STOP go straight to whatsapp_opt_outs (done by the webhook).
CREATE TABLE IF NOT EXISTS public.whatsapp_inbound (
  message_id text PRIMARY KEY,
  phone text NOT NULL,
  body text NOT NULL DEFAULT '',
  reply_kind text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS whatsapp_inbound_phone_idx ON public.whatsapp_inbound (phone, created_at DESC);
ALTER TABLE public.whatsapp_inbound ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS whatsapp_inbound_admin_read ON public.whatsapp_inbound;
CREATE POLICY whatsapp_inbound_admin_read ON public.whatsapp_inbound FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE IF NOT EXISTS public.whatsapp_confirmations (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  phone text NOT NULL,
  message_id text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS whatsapp_confirmations_phone_idx ON public.whatsapp_confirmations (phone, created_at DESC);
ALTER TABLE public.whatsapp_confirmations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS whatsapp_confirmations_admin_read ON public.whatsapp_confirmations;
CREATE POLICY whatsapp_confirmations_admin_read ON public.whatsapp_confirmations FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

ALTER TABLE public.daily_work_alert_log ADD COLUMN IF NOT EXISTS confirmed_at timestamptz;

-- 2) Category-based contacts saved by the admin or members (single, paste, contact picker, .vcf).
--    One row per 10-digit number across the whole app: a number already saved is always skipped.
CREATE TABLE IF NOT EXISTS public.saved_contacts (
  phone text PRIMARY KEY CHECK (phone ~ '^[6-9][0-9]{9}$'),
  category text NOT NULL CHECK (category IN ('vehicle_drivers', 'lorry_owners', 'car_auto_owners', 'want_work', 'give_work', 'service_providers', 'businesses')),
  source text NOT NULL CHECK (source IN ('single', 'paste', 'picker', 'vcf', 'provider')),
  added_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS saved_contacts_category_idx ON public.saved_contacts (category);
CREATE INDEX IF NOT EXISTS saved_contacts_added_by_idx ON public.saved_contacts (added_by, created_at DESC);
ALTER TABLE public.saved_contacts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS saved_contacts_admin_read ON public.saved_contacts;
CREATE POLICY saved_contacts_admin_read ON public.saved_contacts FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS saved_contacts_own_read ON public.saved_contacts;
CREATE POLICY saved_contacts_own_read ON public.saved_contacts FOR SELECT TO authenticated USING (added_by = auth.uid());

-- Saves numbers under one category; returns how many were new, duplicates (already saved or repeated) and invalid.
-- Members: up to 500 numbers per call and 2000 per day. Admins: up to 5000 per call.
CREATE OR REPLACE FUNCTION public.save_contacts(_phones text[], _category text, _source text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE me uuid := auth.uid(); admin boolean; total int := coalesce(array_length(_phones, 1), 0);
  valid text[]; valid_all int; saved int := 0; today_count int; per_call int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'LOGIN_REQUIRED' USING ERRCODE = '28000'; END IF;
  IF _category NOT IN ('vehicle_drivers', 'lorry_owners', 'car_auto_owners', 'want_work', 'give_work', 'service_providers', 'businesses') THEN RAISE EXCEPTION 'INVALID_CATEGORY' USING ERRCODE = '22023'; END IF;
  IF _source NOT IN ('single', 'paste', 'picker', 'vcf', 'provider') THEN RAISE EXCEPTION 'INVALID_SOURCE' USING ERRCODE = '22023'; END IF;
  admin := public.has_role(me, 'admin');
  per_call := CASE WHEN admin THEN 5000 ELSE 500 END;
  IF total > per_call THEN RAISE EXCEPTION 'TOO_MANY_NUMBERS' USING ERRCODE = '22023'; END IF;
  IF NOT admin THEN
    SELECT count(*) INTO today_count FROM public.saved_contacts WHERE added_by = me AND created_at > now() - interval '1 day';
    IF today_count + total > 2000 THEN RAISE EXCEPTION 'DAILY_LIMIT' USING ERRCODE = '22023'; END IF;
  END IF;
  SELECT array_agg(DISTINCT m) INTO valid FROM (SELECT public.mobile10(p) m FROM unnest(_phones) p) x WHERE m ~ '^[6-9][0-9]{9}$';
  WITH inserted AS (
    INSERT INTO public.saved_contacts (phone, category, source, added_by)
    SELECT m, _category, _source, me FROM unnest(coalesce(valid, '{}')) m
    ON CONFLICT (phone) DO NOTHING RETURNING 1
  ) SELECT count(*) INTO saved FROM inserted;
  -- Duplicates = valid numbers that were repeated in the list or already saved earlier.
  SELECT count(*) INTO valid_all FROM unnest(_phones) p WHERE public.mobile10(p) ~ '^[6-9][0-9]{9}$';
  RETURN jsonb_build_object('saved', saved, 'duplicates', valid_all - saved, 'invalid', total - valid_all);
END $function$;
REVOKE ALL ON FUNCTION public.save_contacts(text[], text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_contacts(text[], text, text) TO authenticated;

-- Admin: per-category counts for the contacts panel.
CREATE OR REPLACE FUNCTION public.admin_saved_contact_counts()
 RETURNS TABLE(category text, total bigint)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT s.category, count(*) FROM public.saved_contacts s WHERE public.has_role(auth.uid(), 'admin') GROUP BY s.category;
$$;
REVOKE ALL ON FUNCTION public.admin_saved_contact_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_saved_contact_counts() TO authenticated;

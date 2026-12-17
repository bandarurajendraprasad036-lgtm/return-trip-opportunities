-- 8-option WhatsApp menu registration, referral numbers (one invitation each), 8 AM vehicle post reminder,
-- payment help alerts. Nothing existing is removed.

-- 1. Which menu option (1-8) a person chose; the town question then registers them in that category.
ALTER TABLE public.whatsapp_onboarding
  ADD COLUMN IF NOT EXISTS menu_choice text CHECK (menu_choice ~ '^[1-8]$'),
  ADD COLUMN IF NOT EXISTS referral_asked_at timestamptz;

-- 2. Numbers that registered people sent us. Each number is invited once, ever; it is never shown in search.
CREATE TABLE IF NOT EXISTS public.whatsapp_referrals (
  phone text PRIMARY KEY CHECK (phone ~ '^[6-9][0-9]{9}$'),
  referred_by text NOT NULL CHECK (referred_by ~ '^[6-9][0-9]{9}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  invited_at timestamptz,
  invite_ok boolean
);
ALTER TABLE public.whatsapp_referrals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin reads whatsapp referrals" ON public.whatsapp_referrals;
CREATE POLICY "admin reads whatsapp referrals" ON public.whatsapp_referrals FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));
CREATE INDEX IF NOT EXISTS whatsapp_referrals_pending ON public.whatsapp_referrals (created_at) WHERE invited_at IS NULL;
CREATE INDEX IF NOT EXISTS whatsapp_referrals_by ON public.whatsapp_referrals (referred_by, created_at);

-- Counts new vs already-known numbers and saves the new ones (at most 10 new per person per day).
CREATE OR REPLACE FUNCTION public.save_whatsapp_referrals(_referrer text, _phones text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE today_start timestamptz := ((now() AT TIME ZONE 'Asia/Kolkata')::date)::timestamp AT TIME ZONE 'Asia/Kolkata';
  room integer; phone_ text; new_count integer := 0; duplicate_count integer := 0; limited integer := 0;
BEGIN
  IF _referrer !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'INVALID_REFERRER'; END IF;
  room := greatest(0, 10 - (SELECT count(*) FROM public.whatsapp_referrals r WHERE r.referred_by = _referrer AND r.created_at >= today_start));
  FOR phone_ IN SELECT DISTINCT p FROM unnest(coalesce(_phones, '{}')) p WHERE p ~ '^[6-9][0-9]{9}$' AND p <> _referrer LIMIT 10 LOOP
    IF EXISTS (SELECT 1 FROM public.whatsapp_referrals r WHERE r.phone = phone_)
       OR EXISTS (SELECT 1 FROM public.whatsapp_opt_outs o WHERE public.mobile10(o.phone) = phone_)
       OR EXISTS (SELECT 1 FROM public.whatsapp_onboarding w WHERE w.phone = phone_)
       OR EXISTS (SELECT 1 FROM public.phone_verifications v WHERE v.phone = phone_)
       OR EXISTS (SELECT 1 FROM public.profiles p WHERE public.mobile10(p.phone) = phone_)
       OR EXISTS (SELECT 1 FROM public.saved_contacts s WHERE s.phone = phone_)
       OR EXISTS (SELECT 1 FROM public.village_listings l WHERE public.mobile10(l.phone) = phone_) THEN
      duplicate_count := duplicate_count + 1;
    ELSIF room <= 0 THEN
      limited := limited + 1;
    ELSE
      INSERT INTO public.whatsapp_referrals (phone, referred_by) VALUES (phone_, _referrer) ON CONFLICT DO NOTHING;
      IF FOUND THEN new_count := new_count + 1; room := room - 1; ELSE duplicate_count := duplicate_count + 1; END IF;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('new', new_count, 'duplicate', duplicate_count, 'limited', limited);
END $function$;
REVOKE ALL ON FUNCTION public.save_whatsapp_referrals(text, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_whatsapp_referrals(text, text[]) TO service_role;

-- Next numbers to invite (daytime only, 09:00-20:00 IST), skipping anyone who said NO meanwhile.
CREATE OR REPLACE FUNCTION public.claim_referral_invites(_size integer DEFAULT 3)
RETURNS TABLE(phone text) LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE local_time time := (now() AT TIME ZONE 'Asia/Kolkata')::time;
BEGIN
  IF local_time < time '09:00' OR local_time >= time '20:00' THEN RETURN; END IF;
  RETURN QUERY
  WITH due AS (
    SELECT r.phone FROM public.whatsapp_referrals r
     WHERE r.invited_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM public.whatsapp_opt_outs o WHERE public.mobile10(o.phone) = r.phone)
     ORDER BY r.created_at LIMIT greatest(1, least(_size, 5)) FOR UPDATE SKIP LOCKED
  )
  UPDATE public.whatsapp_referrals r SET invited_at = now() FROM due WHERE r.phone = due.phone RETURNING r.phone;
END $function$;
REVOKE ALL ON FUNCTION public.claim_referral_invites(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_referral_invites(integer) TO service_role;

-- 3. 8 AM "where are you going today?" reminder for vehicle owners, once per number per day.
CREATE TABLE IF NOT EXISTS public.vehicle_reminder_log (
  day date NOT NULL,
  phone text NOT NULL,
  user_id uuid,
  channel text,
  sent boolean,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, phone)
);
ALTER TABLE public.vehicle_reminder_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin reads vehicle reminders" ON public.vehicle_reminder_log;
CREATE POLICY "admin reads vehicle reminders" ON public.vehicle_reminder_log FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE OR REPLACE FUNCTION public.claim_vehicle_reminders(_size integer DEFAULT 10)
RETURNS TABLE(phone text, user_id uuid, push boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE local_now timestamp := now() AT TIME ZONE 'Asia/Kolkata'; today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
  IF local_now::time < time '08:00' OR local_now::time >= time '09:00' THEN RETURN; END IF;
  RETURN QUERY
  WITH owners AS (
    SELECT s.phone mobile FROM public.saved_contacts s WHERE s.category IN ('vehicle_drivers', 'lorry_owners', 'car_auto_owners')
    UNION SELECT public.mobile10(l.phone) FROM public.village_listings l WHERE l.active AND coalesce(l.vehicle_type, '') <> ''
    UNION SELECT public.mobile10(p.phone) FROM public.posts v JOIN public.profiles p ON p.id = v.user_id
           WHERE v.module = 'vehicle' AND v.created_at > now() - interval '90 days'
    UNION SELECT o.phone FROM public.whatsapp_onboarding o WHERE o.stage = 'registered' AND o.menu_choice = '3'
  ), due AS (
    SELECT w.mobile,
           (SELECT pr.id FROM public.profiles pr WHERE public.mobile10(pr.phone) = w.mobile ORDER BY pr.created_at LIMIT 1) uid
      FROM owners w
     WHERE length(w.mobile) = 10
       AND NOT EXISTS (SELECT 1 FROM public.whatsapp_opt_outs x WHERE public.mobile10(x.phone) = w.mobile)
       AND NOT EXISTS (SELECT 1 FROM public.vehicle_reminder_log g WHERE g.day = today AND g.phone = w.mobile)
     LIMIT greatest(1, least(_size, 50))
  )
  INSERT INTO public.vehicle_reminder_log AS g (day, phone, user_id)
  SELECT today, d.mobile, d.uid FROM due d
  ON CONFLICT DO NOTHING
  RETURNING g.phone, g.user_id, public.push_active(g.user_id);
END $function$;
REVOKE ALL ON FUNCTION public.claim_vehicle_reminders(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_vehicle_reminders(integer) TO service_role;

-- 4. "Need Payment Help" taps (admin is alerted on WhatsApp; at most one alert per person per 30 minutes).
CREATE TABLE IF NOT EXISTS public.payment_help_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  phone text,
  source text NOT NULL DEFAULT 'button' CHECK (source IN ('button', 'whatsapp')),
  alerted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.payment_help_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin reads payment help" ON public.payment_help_requests;
CREATE POLICY "admin reads payment help" ON public.payment_help_requests FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));
CREATE INDEX IF NOT EXISTS payment_help_recent ON public.payment_help_requests (user_id, created_at DESC);

-- Existing members could not log in with their own mobile: any account holding the number blocked the code,
-- even for a signed-out visitor logging in. Only a signed-in member claiming someone else's number is refused;
-- a signed-out visitor is refused early only when the number sits unverified on another (e.g. Gmail) account,
-- which the login itself would refuse anyway, so no SMS is wasted.
CREATE OR REPLACE FUNCTION public.request_otp_slot(_phone text, _purpose text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE month_used integer; limit_month integer := 10000; mob text := public.mobile10(_phone);
BEGIN
  IF mob IS NULL OR mob !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'VALID_MOBILE_REQUIRED'; END IF;
  IF _purpose NOT IN ('login', 'register', 'vote') THEN RAISE EXCEPTION 'BAD_PURPOSE'; END IF;
  IF auth.uid() IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.id <> auth.uid() AND public.mobile10(p.phone) = mob) THEN RAISE EXCEPTION 'MOBILE_ALREADY_REGISTERED'; END IF;
  ELSIF NOT EXISTS (SELECT 1 FROM public.phone_verifications v WHERE v.phone = mob)
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE public.mobile10(p.phone) = mob) THEN
    RAISE EXCEPTION 'MOBILE_ON_OTHER_ACCOUNT';
  END IF;
  IF (SELECT count(*) FROM public.otp_requests WHERE otp_requests.phone = mob AND created_at > now() - interval '1 day') >= 5
    OR (auth.uid() IS NOT NULL AND (SELECT count(*) FROM public.otp_requests WHERE user_id = auth.uid() AND created_at > now() - interval '1 day') >= 5) THEN
    RAISE EXCEPTION 'OTP_DAILY_LIMIT';
  END IF;
  SELECT count(*) INTO month_used FROM public.otp_requests
    WHERE created_at >= date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata';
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
END $function$;

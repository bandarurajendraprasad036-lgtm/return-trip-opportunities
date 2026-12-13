-- 1) The ₹749 package was shown on screen but every ₹749 payment screenshot was rejected by the database
--    (amount allowlists were 100/349). Accept 749 wherever 349 is accepted, and let it count as a paid bell plan.
-- 2) Home announcements, membership plan texts and the user dashboard notices are admin-edited but must be
--    readable by everyone; only the admin can still write them.

ALTER TABLE public.membership_requests DROP CONSTRAINT IF EXISTS membership_requests_amount_check;
ALTER TABLE public.membership_requests ADD CONSTRAINT membership_requests_amount_check CHECK (amount = ANY (ARRAY[80, 100, 349, 749]));

DO $migration$
DECLARE
  fixes text[][] := ARRAY[
    ARRAY['public.mark_new_vehicle_plan()', 'NEW.amount NOT IN (100,349)', 'NEW.amount NOT IN (100,349,749)'],
    ARRAY['public.register_membership_evidence(uuid,uuid,integer,text,uuid)', '_amount NOT IN (100,349)', '_amount NOT IN (100,349,749)'],
    ARRAY['public.has_paid_bell(uuid)', 'r.amount = 349', 'r.amount IN (349, 749)']
  ];
  fn text; old_def text; new_def text;
BEGIN
  FOR i IN 1 .. array_length(fixes, 1) LOOP
    fn := fixes[i][1];
    old_def := pg_get_functiondef(fn::regprocedure);
    IF position(fixes[i][2] IN old_def) = 0 THEN RAISE EXCEPTION 'expected text not found in %', fn; END IF;
    new_def := replace(old_def, fixes[i][2], fixes[i][3]);
    EXECUTE new_def;
  END LOOP;
END
$migration$;

DROP POLICY IF EXISTS "settings readable" ON public.app_settings;
CREATE POLICY "settings readable" ON public.app_settings FOR SELECT TO anon, authenticated
  USING (key = ANY (ARRAY['home_controls', 'payment_scanner_image', 'youtube_url', 'home_announcements', 'membership_plans', 'user_dashboard_script'])
    OR public.has_role(auth.uid(), 'admin'));

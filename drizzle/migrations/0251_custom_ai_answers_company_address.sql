-- Applied to production on 2026-12-31 (record only).
-- Admin "Custom AI Answers" + editable company address (home footer). The address is public-readable; custom answers
-- are read on the server only.
DROP POLICY IF EXISTS "settings readable" ON public.app_settings;
CREATE POLICY "settings readable" ON public.app_settings FOR SELECT TO public
USING ((key = ANY (ARRAY['home_controls','payment_scanner_image','youtube_url','home_announcements','membership_plans','user_dashboard_script','competition_promo','growth_offers','horoscope_offer','company_address']::text[])) OR has_role(auth.uid(), 'admin'::app_role));

INSERT INTO public.app_settings (key, value, updated_at) VALUES
  ('company_address', E'Gayatri One\nGFC complex, Near Fly over, Mancherial 7995799088', now()),
  ('custom_ai_answers', '[{"id":"founder","question":"గాయత్రి వన్ ను ఎవరు నిర్మించారు? / Owner ఎవరు? / Founder ఎవరు? / ఈ యాప్ ఎవరిది?","answer":"బండారు రాజేంద్రప్రసాద్"}]', now())
ON CONFLICT (key) DO NOTHING;

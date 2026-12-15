-- Members can only add (work wanted/offered, service providers, their bell lists); only the admin deletes.
-- Both live functions are patched in place so every other rule in them stays exactly as it was.
DO $$
DECLARE src text; patched text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO src FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'remove_my_addition';
  patched := replace(src,
    'IF NOT admin AND NOT EXISTS(SELECT 1 FROM public.my_manageable_additions() a WHERE a.id=_id AND a.source=_source AND a.section=_section) THEN RAISE EXCEPTION ''OWNER_ONLY''; END IF;',
    'IF NOT admin THEN RAISE EXCEPTION ''ADMIN_ONLY''; END IF;');
  IF patched = src THEN RAISE EXCEPTION 'remove_my_addition owner rule not found'; END IF;
  EXECUTE patched;

  SELECT pg_get_functiondef(p.oid) INTO src FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'dismiss_incoming_bell';
  patched := replace(src,
    'IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION ''SIGN_IN_REQUIRED''; END IF;',
    'IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION ''SIGN_IN_REQUIRED''; END IF;
IF NOT public.has_role(auth.uid(), ''admin'') THEN RAISE EXCEPTION ''ADMIN_ONLY''; END IF;');
  IF patched = src THEN RAISE EXCEPTION 'dismiss_incoming_bell sign-in rule not found'; END IF;
  EXECUTE patched;
END $$;

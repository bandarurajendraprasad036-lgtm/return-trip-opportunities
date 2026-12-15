-- The "I have permission to share this number" checkbox was removed from the contact forms. Numbers are no
-- longer refused without it; consent_confirmed keeps its true meaning (true only when the old checkbox was ticked).
ALTER TABLE public.provider_contacts DROP CONSTRAINT IF EXISTS provider_contacts_consent_confirmed_check;
ALTER TABLE public.provider_contacts ALTER COLUMN consent_confirmed SET DEFAULT false;

DO $$
DECLARE src text; patched text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO src FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'submit_provider_contacts';
  patched := replace(src, ' OR coalesce((r->>''consent'')::boolean,false)=false THEN RAISE EXCEPTION ''CONTACT_CONSENT_AND_DETAILS_REQUIRED''', ' THEN RAISE EXCEPTION ''CONTACT_CONSENT_AND_DETAILS_REQUIRED''');
  patched := replace(patched, 'r->>''mobile'',true);', 'r->>''mobile'',coalesce((r->>''consent'')::boolean,false));');
  IF patched = src OR position('(r->>''consent'')::boolean,false)=false' in patched) > 0 OR position('r->>''mobile'',true)' in patched) > 0 THEN
    RAISE EXCEPTION 'submit_provider_contacts consent rule not patched';
  END IF;
  EXECUTE patched;

  SELECT pg_get_functiondef(p.oid) INTO src FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'review_provider_contacts';
  patched := replace(src, 'WHERE batch_id=_id AND consent_confirmed)<20', 'WHERE batch_id=_id)<20');
  IF patched = src THEN RAISE EXCEPTION 'review_provider_contacts consent count not found'; END IF;
  EXECUTE patched;
END $$;

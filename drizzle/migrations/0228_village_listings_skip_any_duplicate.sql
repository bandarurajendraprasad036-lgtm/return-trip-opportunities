-- Village directory saves skipped only numbers already listed in the same village (town, kind, phone). A number
-- already listed anywhere else hit "village_listings_mobile_unique" and aborted the whole bulk save.
-- Every directory insert now skips any duplicate (ignore-duplicates), so all new numbers save and old ones are
-- counted as skipped. Function bodies are otherwise kept exactly as they are.
DO $migration$
DECLARE fn record; body text;
BEGIN
  FOR fn IN
    SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname IN ('admin_save_directory_contacts', 'submit_village_contact', 'accept_help_suggestion', 'admin_save_asked_number')
  LOOP
    body := pg_get_functiondef(fn.oid);
    IF position('ON CONFLICT (town, kind, phone) DO NOTHING' IN body) > 0 THEN
      EXECUTE replace(body, 'ON CONFLICT (town, kind, phone) DO NOTHING', 'ON CONFLICT DO NOTHING');
    END IF;
  END LOOP;
END $migration$;

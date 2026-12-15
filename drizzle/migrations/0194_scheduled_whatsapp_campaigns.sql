-- Admin WhatsApp messages scheduled for later (after 15 / 20 days or any date and time). api/cron-send-whatsapp.ts
-- sends due campaigns a few numbers at a time, every minute, through WasenderAPI.
CREATE TABLE IF NOT EXISTS public.scheduled_whatsapp_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 1000),
  phones text[] NOT NULL CHECK (cardinality(phones) BETWEEN 1 AND 500 AND array_to_string(phones, ',') ~ '^[6-9][0-9]{9}(,[6-9][0-9]{9})*$'),
  send_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'sending', 'sent', 'cancelled')),
  next_index integer NOT NULL DEFAULT 0,
  sent_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  skipped_count integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS scheduled_whatsapp_campaigns_due ON public.scheduled_whatsapp_campaigns (send_at) WHERE status IN ('scheduled', 'sending');
ALTER TABLE public.scheduled_whatsapp_campaigns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_read_campaigns ON public.scheduled_whatsapp_campaigns;
CREATE POLICY admin_read_campaigns ON public.scheduled_whatsapp_campaigns FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS admin_create_campaigns ON public.scheduled_whatsapp_campaigns;
CREATE POLICY admin_create_campaigns ON public.scheduled_whatsapp_campaigns FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin') AND public.account_allowed(auth.uid()) AND created_by = auth.uid()
    AND status = 'scheduled' AND next_index = 0 AND sent_count = 0 AND failed_count = 0 AND skipped_count = 0
    AND send_at > now() - interval '5 minutes' AND send_at < now() + interval '366 days');
REVOKE ALL ON public.scheduled_whatsapp_campaigns FROM anon, authenticated;
GRANT SELECT, INSERT ON public.scheduled_whatsapp_campaigns TO authenticated;
GRANT ALL ON public.scheduled_whatsapp_campaigns TO service_role;

-- Admins cancel only campaigns that have not finished; nothing else about a campaign can be changed.
CREATE OR REPLACE FUNCTION public.cancel_whatsapp_campaign(_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  UPDATE public.scheduled_whatsapp_campaigns SET status = 'cancelled', finished_at = now(), locked_until = NULL
   WHERE id = _id AND status IN ('scheduled', 'sending');
  RETURN FOUND;
END $function$;
REVOKE ALL ON FUNCTION public.cancel_whatsapp_campaign(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_whatsapp_campaign(uuid) TO authenticated;

-- Numbers that replied NO: never sent admin WhatsApp messages again.
CREATE TABLE IF NOT EXISTS public.whatsapp_opt_outs (
  phone text PRIMARY KEY CHECK (phone ~ '^[6-9][0-9]{9}$'),
  added_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.whatsapp_opt_outs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS admin_manage_opt_outs ON public.whatsapp_opt_outs;
CREATE POLICY admin_manage_opt_outs ON public.whatsapp_opt_outs FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin') AND added_by = auth.uid());
REVOKE ALL ON public.whatsapp_opt_outs FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.whatsapp_opt_outs TO authenticated;
GRANT ALL ON public.whatsapp_opt_outs TO service_role;

-- Cron only: takes the next few numbers of the earliest due campaign, so overlapping runs never send twice.
CREATE OR REPLACE FUNCTION public.claim_whatsapp_campaign_batch(_size integer)
RETURNS TABLE(campaign_id uuid, message text, phones text[], first_index integer, total integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE c public.scheduled_whatsapp_campaigns; n integer := greatest(1, least(_size, 20));
BEGIN
  SELECT * INTO c FROM public.scheduled_whatsapp_campaigns
   WHERE status IN ('scheduled', 'sending') AND send_at <= now() AND (locked_until IS NULL OR locked_until < now())
   ORDER BY send_at FOR UPDATE SKIP LOCKED LIMIT 1;
  IF c.id IS NULL THEN RETURN; END IF;
  UPDATE public.scheduled_whatsapp_campaigns
     SET status = 'sending', next_index = least(c.next_index + n, cardinality(c.phones)), locked_until = now() + interval '3 minutes'
   WHERE id = c.id;
  RETURN QUERY SELECT c.id, c.message, c.phones[c.next_index + 1 : c.next_index + n], c.next_index, cardinality(c.phones);
END $function$;

CREATE OR REPLACE FUNCTION public.finish_whatsapp_campaign_batch(_id uuid, _sent integer, _failed integer, _skipped integer)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $function$
  UPDATE public.scheduled_whatsapp_campaigns
     SET sent_count = sent_count + greatest(_sent, 0), failed_count = failed_count + greatest(_failed, 0),
         skipped_count = skipped_count + greatest(_skipped, 0), locked_until = NULL,
         status = CASE WHEN status = 'cancelled' THEN status WHEN next_index >= cardinality(phones) THEN 'sent' ELSE 'sending' END,
         finished_at = CASE WHEN status <> 'cancelled' AND next_index >= cardinality(phones) THEN now() ELSE finished_at END
   WHERE id = _id
$function$;
REVOKE ALL ON FUNCTION public.claim_whatsapp_campaign_batch(integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finish_whatsapp_campaign_batch(uuid, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_whatsapp_campaign_batch(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.finish_whatsapp_campaign_batch(uuid, integer, integer, integer) TO service_role;

-- Every minute, same authorized call as the push dispatcher (its header is copied, so no secret lives in this file).
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'gayatri-push-dispatch') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'gayatri-whatsapp-campaigns';
    PERFORM cron.schedule('gayatri-whatsapp-campaigns', '* * * * *',
      (SELECT replace(command, '/api/public/push-dispatch', '/api/cron-send-whatsapp') FROM cron.job WHERE jobname = 'gayatri-push-dispatch'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.post_live_locations (
  post_id uuid PRIMARY KEY REFERENCES public.posts(id) ON DELETE CASCADE,
  driver_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  active boolean NOT NULL DEFAULT true,
  started_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  moved_at timestamptz NOT NULL DEFAULT now(),
  stop_alerted_at timestamptz,
  start_notified boolean NOT NULL DEFAULT false
);

ALTER TABLE public.post_live_locations ENABLE ROW LEVEL SECURITY;

-- Server-owned fields cannot be forged by the client; movement is judged from stored positions.
CREATE OR REPLACE FUNCTION public.guard_post_live_location() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  IF TG_OP = 'INSERT' THEN
    NEW.started_at := now(); NEW.moved_at := now(); NEW.stop_alerted_at := NULL; NEW.start_notified := false;
  ELSE
    NEW.driver_id := OLD.driver_id; NEW.started_at := OLD.started_at; NEW.start_notified := OLD.start_notified;
    IF NEW.active AND NOT OLD.active THEN
      NEW.started_at := now(); NEW.moved_at := now(); NEW.stop_alerted_at := NULL; NEW.start_notified := false;
    ELSIF abs(NEW.latitude - OLD.latitude) > 0.0005 OR abs(NEW.longitude - OLD.longitude) > 0.0005 THEN
      NEW.moved_at := now(); NEW.stop_alerted_at := NULL;
    ELSE
      NEW.moved_at := OLD.moved_at; NEW.stop_alerted_at := OLD.stop_alerted_at;
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS guard_post_live_location ON public.post_live_locations;
CREATE TRIGGER guard_post_live_location BEFORE INSERT OR UPDATE ON public.post_live_locations
FOR EACH ROW EXECUTE FUNCTION public.guard_post_live_location();

CREATE POLICY live_location_owner_insert ON public.post_live_locations FOR INSERT TO authenticated
WITH CHECK (
  driver_id = auth.uid() AND public.account_allowed(auth.uid())
  AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.user_id = auth.uid() AND p.module = 'vehicle' AND p.status = 'active')
);

CREATE POLICY live_location_owner_update ON public.post_live_locations FOR UPDATE TO authenticated
USING (driver_id = auth.uid())
WITH CHECK (
  driver_id = auth.uid() AND public.account_allowed(auth.uid())
  AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.user_id = auth.uid() AND p.module = 'vehicle')
);

CREATE POLICY live_location_owner_delete ON public.post_live_locations FOR DELETE TO authenticated
USING (driver_id = auth.uid());

-- Only the owner, customers who contacted this vehicle post, and admins can see the position.
CREATE POLICY live_location_read ON public.post_live_locations FOR SELECT TO authenticated
USING (
  public.account_allowed(auth.uid()) AND (
    driver_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
    OR EXISTS (SELECT 1 FROM public.post_chat_pairs c WHERE c.post_id = post_live_locations.post_id AND c.member_id = auth.uid())
  )
);

REVOKE ALL ON public.post_live_locations FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.post_live_locations TO authenticated;
GRANT ALL ON public.post_live_locations TO service_role;

CREATE INDEX IF NOT EXISTS post_live_locations_active_idx ON public.post_live_locations (active, moved_at);

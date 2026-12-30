-- Applied to Supabase on 2026-12-30.
-- "మా సంస్థతో చాట్ చేయండి": a signed-in member's messages, the AI's answers and the admin's own replies are kept as one
-- thread per member. Only the member and admins can read it; every write goes through the server (service role), so a
-- member can never write an "AI" or "admin" line. The admin's bell for a new member message (Bell ON / OFF in
-- app_settings key org_chat_bell) carries org_chat_member, so tapping it opens that member's chat in the admin panel.
CREATE TABLE IF NOT EXISTS public.org_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender text NOT NULL CHECK (sender IN ('member', 'ai', 'admin')),
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 3000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS org_chat_messages_member_time ON public.org_chat_messages (member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS org_chat_messages_time ON public.org_chat_messages (created_at DESC);

ALTER TABLE public.org_chat_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "org chat readable by member and admins" ON public.org_chat_messages;
CREATE POLICY "org chat readable by member and admins" ON public.org_chat_messages
  FOR SELECT TO authenticated
  USING (member_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
REVOKE ALL ON public.org_chat_messages FROM anon, authenticated;
GRANT SELECT ON public.org_chat_messages TO authenticated;

ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS org_chat_member uuid REFERENCES auth.users(id) ON DELETE CASCADE;

INSERT INTO public.app_settings (key, value, updated_at) VALUES ('org_chat_bell', 'on', now()) ON CONFLICT (key) DO NOTHING;

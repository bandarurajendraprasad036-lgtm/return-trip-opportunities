-- Personal family memory for the voice assistant: short notes a member shared ("అబ్బాయి 10వ తరగతి పరీక్షలు
-- రాస్తున్నాడు") so the avatar can lovingly ask about them later. Written only by the server; members can
-- read and erase their own notes.
CREATE TABLE IF NOT EXISTS public.member_memories (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  fact text NOT NULL CHECK (char_length(fact) BETWEEN 3 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_asked_at timestamptz
);
CREATE INDEX IF NOT EXISTS member_memories_user_idx ON public.member_memories (user_id, created_at DESC);

ALTER TABLE public.member_memories ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_memories FROM anon, authenticated;
GRANT SELECT, DELETE ON public.member_memories TO authenticated;
DROP POLICY IF EXISTS member_memories_own_read ON public.member_memories;
CREATE POLICY member_memories_own_read ON public.member_memories FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS member_memories_own_delete ON public.member_memories;
CREATE POLICY member_memories_own_delete ON public.member_memories FOR DELETE TO authenticated USING (user_id = auth.uid());

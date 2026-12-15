-- One pending WhatsApp login code per mobile. Only the server (service role) reads or writes it: the code is
-- stored hashed, expires after 10 minutes, allows 5 wrong tries, and sending is limited per number.
CREATE TABLE IF NOT EXISTS public.whatsapp_login_otps (
  phone text PRIMARY KEY CHECK (phone ~ '^[6-9][0-9]{9}$'),
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  sent_at timestamptz NOT NULL DEFAULT now(),
  window_start timestamptz NOT NULL DEFAULT now(),
  window_count integer NOT NULL DEFAULT 1
);
ALTER TABLE public.whatsapp_login_otps ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_login_otps FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.whatsapp_login_otps TO service_role;

-- Applied to Supabase on 2026-12-29. One-tap WhatsApp member login: the home page's green button makes a
-- Member_XXXXXX code (and a secret only that browser keeps, stored here as a SHA-256 hash). "Hi GayatriOne Member_XXXXXX"
-- from WhatsApp confirms it with the sender's number and name (api/_member-login.ts); the browser then signs in
-- (src/lib/whatsapp-member-login.functions.ts). Single-use, 10 minutes, server-only (RLS on, no policies).
create table if not exists public.whatsapp_login_sessions (
  code text primary key check (code ~ '^Member_[A-HJ-NP-Z2-9]{6}$'),
  secret_hash text not null check (secret_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'used')),
  phone text check (phone is null or phone ~ '^[6-9][0-9]{9}$'),
  wa_name text check (wa_name is null or char_length(wa_name) <= 80),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  used_at timestamptz,
  expires_at timestamptz not null default now() + interval '10 minutes'
);
create index if not exists whatsapp_login_sessions_created_idx on public.whatsapp_login_sessions (created_at desc);
alter table public.whatsapp_login_sessions enable row level security;
revoke all on public.whatsapp_login_sessions from anon, authenticated;

-- The cached 2027 rashi forecasts were the short one-line version; they are rewritten in full (with income and expenditure).
delete from public.rashi_forecasts;

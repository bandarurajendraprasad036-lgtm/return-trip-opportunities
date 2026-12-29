-- Applied to Supabase on 2026-12-29. AI jathakam yearly membership (admin-set price, ₹30 default): one payment
-- screenshot unlocks doshas & remedies, questions, daily tithi-vara-nakshatra and marriage matching for 365 days for
-- that WhatsApp number (src/lib/horoscope-membership.functions.ts). The browser keeps a secret key; only its SHA-256
-- hash is stored. Paying again while active adds 365 days to the current end. Server-only (RLS on, no policies).
create table if not exists public.horoscope_memberships (
  id uuid primary key default gen_random_uuid(),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  price integer not null check (price >= 0),
  screenshot_path text,
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (expires_at > starts_at)
);
create index if not exists horoscope_memberships_phone_idx on public.horoscope_memberships (phone, expires_at desc);
create index if not exists horoscope_memberships_created_idx on public.horoscope_memberships (created_at desc);
alter table public.horoscope_memberships enable row level security;
revoke all on public.horoscope_memberships from anon, authenticated;

-- Applied to Supabase on 2026-12-28. Free 2027 report on the site, paid doshas & remedies, paid questions (5 per pack,
-- per chart), cached 2027 rashi forecasts for the home search bar.
alter table public.horoscope_requests drop constraint if exists horoscope_requests_access_check;
alter table public.horoscope_requests add constraint horoscope_requests_access_check check (access = any (array['free', 'free_code', 'screenshot', 'repeat']));

alter table public.horoscope_requests
  add column if not exists access_key text not null default replace(gen_random_uuid()::text, '-', ''),
  add column if not exists wa_full_sent boolean not null default false,
  add column if not exists remedies_screenshot_path text,
  add column if not exists question_credits integer not null default 0,
  add column if not exists question_packs integer not null default 0,
  add column if not exists question_screenshot_path text,
  add column if not exists qa jsonb not null default '[]'::jsonb;

alter table public.horoscope_requests drop constraint if exists horoscope_requests_question_credits_check;
alter table public.horoscope_requests add constraint horoscope_requests_question_credits_check check (question_credits between 0 and 1000 and question_packs between 0 and 200);
alter table public.horoscope_requests drop constraint if exists horoscope_requests_qa_check;
alter table public.horoscope_requests add constraint horoscope_requests_qa_check check (jsonb_typeof(qa) = 'array' and jsonb_array_length(qa) <= 200);
create unique index if not exists horoscope_requests_access_key_idx on public.horoscope_requests (access_key);

create table if not exists public.rashi_forecasts (
  year integer not null check (year between 2025 and 2100),
  rashi smallint not null check (rashi between 0 and 11),
  language text not null check (language ~ '^[a-z]{2}$'),
  forecast text not null check (char_length(forecast) between 1 and 8000),
  created_at timestamptz not null default now(),
  primary key (year, rashi, language)
);
alter table public.rashi_forecasts enable row level security;
revoke all on public.rashi_forecasts from anon, authenticated;

create table if not exists public.rashi_forecast_sends (
  id bigint generated always as identity primary key,
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  rashi smallint not null check (rashi between 0 and 11),
  ok boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists rashi_forecast_sends_phone_idx on public.rashi_forecast_sends (phone, created_at desc);
alter table public.rashi_forecast_sends enable row level security;
revoke all on public.rashi_forecast_sends from anon, authenticated;

update public.app_settings
set value = (coalesce(nullif(value, '')::jsonb, '{}'::jsonb)
  || jsonb_build_object('paymentMode', false, 'report', 30, 'questions', 20)
  || jsonb_build_object('remedies', coalesce((nullif(value, '')::jsonb ->> 'remedies')::int, 20)))::text,
  updated_at = now()
where key = 'horoscope_offer';

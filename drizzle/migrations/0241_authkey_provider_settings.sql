-- Official WhatsApp API (Authkey.io, 917995799088) replaces WaSender. Applied to Supabase on 2026-12-27.
-- Server-only settings: RLS on with no policies, so only the service role (api/) can read the API key.
create table if not exists public.whatsapp_provider_settings (
  id smallint primary key default 1 check (id = 1),
  api_key text check (api_key is null or char_length(api_key) between 8 and 200),
  otp_wid text check (otp_wid is null or otp_wid ~ '^[0-9]{1,12}$'),
  service_wid text not null default '60026' check (service_wid ~ '^[0-9]{1,12}$'),
  vehicle_wid text not null default '60025' check (vehicle_wid ~ '^[0-9]{1,12}$'),
  brand_number text not null default '917995799088' check (brand_number ~ '^91[6-9][0-9]{9}$'),
  webhook_token text check (webhook_token is null or char_length(webhook_token) between 24 and 80),
  updated_at timestamptz not null default now()
);

alter table public.whatsapp_provider_settings enable row level security;
revoke all on public.whatsapp_provider_settings from anon, authenticated;

insert into public.whatsapp_provider_settings (id) values (1) on conflict (id) do nothing;

-- The old WaSender SIM API keys lived in the publicly readable app_settings table.
delete from public.app_settings where key in ('whatsapp_bulk_sims', 'whatsapp_second_sim');

update public.admin_alerts set resolved_at = now()
where resolved_at is null and (dedupe_key like 'whatsapp:session:%' or dedupe_key like 'whatsapp:webhook-signature:%');

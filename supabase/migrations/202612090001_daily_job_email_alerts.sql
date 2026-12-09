-- Additive daily job-alert preferences and idempotent delivery history.
alter table public.wc_candidate_preferences
  add column if not exists email_alerts_enabled boolean not null default false;

create table if not exists public.wc_job_alert_deliveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.wc_profiles(id) on delete cascade,
  job_external_id text not null,
  email text not null,
  sent_at timestamptz not null default now(),
  unique (user_id, job_external_id)
);
alter table public.wc_job_alert_deliveries enable row level security;
revoke all on public.wc_job_alert_deliveries from anon, authenticated;
grant all privileges on public.wc_job_alert_deliveries to service_role;
create index if not exists wc_job_alert_deliveries_user_sent_idx
  on public.wc_job_alert_deliveries(user_id, sent_at desc);

-- Helse-app: trinn 1. Garmin-data per bruker, med radnivå-sikkerhet (RLS).
-- Kjør hele filen i Supabase: SQL Editor -> New query -> Run.

create table if not exists public.garmin_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  steps int,
  step_goal int,
  resting_hr int,
  min_hr int,
  max_hr int,
  calories_total int,
  calories_active int,
  calories_resting int,
  stress_avg int,
  body_battery_max int,
  body_battery_min int,
  body_battery_charged int,
  body_battery_drained int,
  body_battery_end int,
  intensity_moderate int,
  intensity_vigorous int,
  respiration_avg int,
  spo2_avg int,
  hydration_ml int,
  sleep_seconds int,
  sleep_deep_seconds int,
  sleep_light_seconds int,
  sleep_rem_seconds int,
  sleep_awake_seconds int,
  sleep_score int,
  sleep_start timestamptz,
  sleep_end timestamptz,
  hrv_last_night int,
  hrv_weekly_avg int,
  hrv_status text,
  raw jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

create table if not exists public.garmin_activities (
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id bigint not null,
  start_time timestamptz,
  name text,
  type_key text,
  distance_m real,
  duration_s real,
  avg_hr real,
  max_hr real,
  calories real,
  aerobic_te real,
  anaerobic_te real,
  raw jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, activity_id)
);
create index if not exists garmin_activities_start on public.garmin_activities (user_id, start_time desc);

create table if not exists public.sync_log (
  id bigserial primary key,
  user_id uuid references auth.users(id) on delete cascade,
  ran_at timestamptz not null default now(),
  ok boolean not null,
  message text
);

alter table public.garmin_daily enable row level security;
alter table public.garmin_activities enable row level security;
alter table public.sync_log enable row level security;

-- Hver bruker kan bare LESE sine egne rader. Skriving gjøres kun av synk-funksjonen (service role).
create policy "own daily" on public.garmin_daily for select using (auth.uid() = user_id);
create policy "own activities" on public.garmin_activities for select using (auth.uid() = user_id);
create policy "own sync log" on public.sync_log for select using (auth.uid() = user_id);

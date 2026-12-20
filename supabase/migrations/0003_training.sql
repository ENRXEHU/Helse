-- Trinn 3: treningsopplegg og loggførte økter.
create table if not exists public.training_plan (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  plan jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.training_plan enable row level security;
create policy "own plan select" on public.training_plan for select using (auth.uid() = user_id);
create policy "own plan insert" on public.training_plan for insert with check (auth.uid() = user_id);
create policy "own plan update" on public.training_plan for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own plan delete" on public.training_plan for delete using (auth.uid() = user_id);

create table if not exists public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  log_date date not null,
  session_key text,
  session_name text not null,
  readiness text,
  exercises jsonb not null default '[]'::jsonb,
  notes text,
  duration_min int,
  created_at timestamptz not null default now()
);
create index if not exists workout_logs_user_date on public.workout_logs (user_id, log_date desc);
alter table public.workout_logs enable row level security;
create policy "own workouts select" on public.workout_logs for select using (auth.uid() = user_id);
create policy "own workouts insert" on public.workout_logs for insert with check (auth.uid() = user_id);
create policy "own workouts update" on public.workout_logs for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own workouts delete" on public.workout_logs for delete using (auth.uid() = user_id);

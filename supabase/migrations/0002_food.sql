-- Trinn 2: matlogg, mål, norsk matvaretabell og bruksgrense for bildeanalyse.

create extension if not exists pg_trgm with schema extensions;

-- Norsk matvaretabell (Helsedirektoratet), verdier per 100 g. Fylles av scripts/import_matvaretabellen.py
create table if not exists public.foods_no (
  id text primary key,
  name text not null,
  kcal real not null,
  protein real,
  carbs real,
  fat real,
  fiber real,
  portions jsonb not null default '[]'::jsonb
);
create index if not exists foods_no_name_trgm on public.foods_no using gin (lower(name) extensions.gin_trgm_ops);
alter table public.foods_no enable row level security;
create policy "foods readable by signed-in users" on public.foods_no for select to authenticated using (true);

create table if not exists public.food_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  log_date date not null,
  eaten_at timestamptz not null default now(),
  meal text not null default 'snacks' check (meal in ('frukost','lunsj','middag','snacks')),
  name text not null,
  grams real,
  kcal real not null default 0,
  protein_g real,
  carbs_g real,
  fat_g real,
  fiber_g real,
  source text not null default 'manual',
  note text,
  created_at timestamptz not null default now()
);
create index if not exists food_log_user_date on public.food_log (user_id, log_date);
alter table public.food_log enable row level security;
create policy "own food select" on public.food_log for select using (auth.uid() = user_id);
create policy "own food insert" on public.food_log for insert with check (auth.uid() = user_id);
create policy "own food update" on public.food_log for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own food delete" on public.food_log for delete using (auth.uid() = user_id);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  kcal_goal int,
  protein_goal int,
  carbs_goal int,
  fat_goal int,
  updated_at timestamptz not null default now()
);
alter table public.user_settings enable row level security;
create policy "own settings select" on public.user_settings for select using (auth.uid() = user_id);
create policy "own settings insert" on public.user_settings for insert with check (auth.uid() = user_id);
create policy "own settings update" on public.user_settings for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Teller bildeanalyser per dag (skrives kun av edge function), brukes som kostnadsgrense.
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  calls int not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
create policy "own usage select" on public.ai_usage for select using (auth.uid() = user_id);

create or replace function public.bump_ai_usage(p_user uuid, p_limit int) returns int
language plpgsql security definer set search_path = public as $$
declare c int;
begin
  insert into ai_usage (user_id, day, calls) values (p_user, current_date, 1)
  on conflict (user_id, day) do update set calls = ai_usage.calls + 1
  returning calls into c;
  if c > p_limit then return -1; end if;
  return c;
end $$;
revoke all on function public.bump_ai_usage(uuid, int) from public, anon, authenticated;

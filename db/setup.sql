-- PRIME schema. Run once in Supabase: SQL Editor -> New query -> paste -> Run.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 40),
  created_at timestamptz not null default now());

create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  performed_on date not null,
  duration_min int not null check (duration_min between 1 and 600),
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now());
create index workouts_user_date on public.workouts (user_id, performed_on desc);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise text not null check (char_length(exercise) between 1 and 80),
  sets int not null check (sets between 1 and 50),
  reps int not null check (reps between 1 and 1000));
create index workout_sets_workout on public.workout_sets (workout_id);

alter table public.profiles enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_sets enable row level security;

create policy "own profile" on public.profiles for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy "own workouts" on public.workouts for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own sets" on public.workout_sets for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.workouts w where w.id = workout_id and w.user_id = auth.uid()));

-- Lets a signed-in user delete only their own account (cascades to all their data).
create or replace function public.delete_my_account() returns void
language sql security definer set search_path = public as $$ delete from auth.users where id = auth.uid(); $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;


-- User-owned fitness goals for the Goals page.
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  target int not null check (target between 1 and 100000),
  progress int not null default 0 check (progress >= 0 and progress <= target),
  unit text not null default 'workouts' check (char_length(unit) between 1 and 24),
  created_at timestamptz not null default now()
);
create index goals_user_created on public.goals(user_id, created_at desc);
alter table public.goals enable row level security;
create policy "own goals" on public.goals for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Run once in Supabase SQL Editor, after schema.sql
create table body_logs(id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users on delete cascade,
 kind text not null check(kind in('weight','meal','water')), value numeric check(value>0 and value<500),
 note text check(length(note)<=200), logged_on date not null default current_date, created_at timestamptz not null default now());
alter table body_logs enable row level security;
create policy own_logs on body_logs for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select,insert,delete on body_logs to authenticated;

-- Let signed-in users reach their tables (row level security still limits them to their own rows)
grant usage on schema public to authenticated;
grant select,insert,update,delete on public.profiles,public.workouts,public.workout_sets,public.goals to authenticated;

-- Run once in Supabase SQL Editor, after schema.sql
create table body_logs(id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users on delete cascade,
 kind text not null check(kind in('weight','meal','water')), value numeric check(value>0 and value<500),
 note text check(length(note)<=200), logged_on date not null default current_date, created_at timestamptz not null default now());
alter table body_logs enable row level security;
create policy own_logs on body_logs for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select,insert,delete on body_logs to authenticated;

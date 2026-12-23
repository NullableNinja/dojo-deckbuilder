-- Migration 7 (NOT applied; the lead applies it). Crash reports (docs/decisions/crash/crash-reports.md): the browser
-- files a small, anonymous report of an error the game did not handle (app/platform/crash-reporter.ts), and only for a
-- player signed in to cloud save. Safe to run again.
-- The database enforces all of it: only signed-in (not anonymous) players may INSERT, only the whitelisted columns,
-- only rows whose every field has the expected shape and size, at most 20 an hour per player and 500 an hour in all.
-- A report row never names its player: the per-player count lives in a separate table with no API access at all.
-- Nobody reads, changes or deletes a row through the API: the owner reads them in the SQL editor.
-- Automatic grants are off on this project, so every grant is written out.

create table if not exists public.client_errors (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  source      text not null check (source in ('error', 'rejection', 'render')),
  message     text not null check (char_length(message) between 1 and 500 and octet_length(message) <= 2000),
  stack       text not null default '' check (octet_length(stack) <= 2048),
  route       text not null check (route ~ '^#[a-z0-9-]{1,32}$'),
  build       text not null check (build ~ '^[A-Za-z0-9._-]{1,40}$'),
  browser     text not null check (browser ~ '^(samsung|edge|firefox|chrome|safari|other)-(android|ios|windows|mac|linux|other)$'),
  viewport    text not null check (viewport ~ '^(w360|w414|w600|w900|w1280|wide)-(portrait|landscape)$'),
  theme       text not null check (theme in ('light', 'dark', 'unknown')),
  install_id  uuid not null
);
create index if not exists client_errors_by_time on public.client_errors (created_at desc);

-- How many reports each player filed in each clock hour: the only place a player id appears, never joined to a report.
create table if not exists public.client_error_rate (
  user_id  uuid not null,
  hour     timestamptz not null,
  reports  integer not null default 0 check (reports >= 0),
  primary key (user_id, hour)
);

-- The server stamps the id and time, and caps the caller (20 an hour) and everyone (500 an hour). Security definer so
-- it can count tables clients cannot touch; nobody can call it directly. One lock for all reports keeps the global
-- count exact; reports are rare, so the wait is nothing.
create or replace function public.check_client_error() returns trigger
language plpgsql security definer set search_path = '' as $function$
declare
  me uuid := (select auth.uid());
  this_hour timestamptz := date_trunc('hour', now());
  mine integer;
begin
  if me is null or coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') <> 'false' then
    raise exception 'paper_fu_client_error_not_signed_in' using errcode = '42501';
  end if;
  new.id := gen_random_uuid();
  new.created_at := now();
  perform pg_advisory_xact_lock(hashtextextended('paper_fu_client_errors', 0));
  if (select count(*) from public.client_errors as filed where filed.created_at > now() - interval '1 hour') >= 500 then
    raise exception 'paper_fu_client_error_rate_limited' using errcode = 'P0001';
  end if;
  insert into public.client_error_rate as rate (user_id, hour, reports) values (me, this_hour, 1)
    on conflict (user_id, hour) do update set reports = rate.reports + 1
    returning rate.reports into mine;
  if mine > 20 then
    raise exception 'paper_fu_client_error_rate_limited' using errcode = 'P0001';
  end if;
  return new;
end $function$;
revoke all on function public.check_client_error() from public, anon, authenticated;

drop trigger if exists check_client_error on public.client_errors;
create trigger check_client_error before insert on public.client_errors
  for each row execute function public.check_client_error();

-- Deny by default on both tables: row-level security on and forced, everything revoked from every API role.
alter table public.client_errors enable row level security;
alter table public.client_errors force row level security;
alter table public.client_error_rate enable row level security;
alter table public.client_error_rate force row level security;
revoke all on table public.client_errors from public, anon, authenticated;
revoke all on table public.client_error_rate from public, anon, authenticated;

-- Then INSERT of the listed columns, for signed-in players only. anon gets nothing.
grant insert (source, message, stack, route, build, browser, viewport, theme, install_id)
  on table public.client_errors to authenticated;

drop policy if exists "Anyone files a crash report" on public.client_errors;
drop policy if exists "Signed-in players file crash reports" on public.client_errors;
create policy "Signed-in players file crash reports" on public.client_errors
  for insert to authenticated
  with check ((select auth.uid()) is not null and octet_length(message) <= 2000 and octet_length(stack) <= 2048);

-- The check (a trigger, security definer) counts recent reports and keeps the per-player counts. Row-level security is
-- forced, so the role running this script needs its own policies where it does not bypass it. They name only that role.
drop policy if exists "crash check counts reports" on public.client_errors;
create policy "crash check counts reports" on public.client_errors
  for select to current_user using (true);
drop policy if exists "crash check keeps counts" on public.client_error_rate;
create policy "crash check keeps counts" on public.client_error_rate
  for all to current_user using (true) with check (true);
-- No API role has a SELECT, UPDATE or DELETE grant or policy on either table: clients can never read or change them.

-- Migration 7 (NOT applied; the lead applies it). Crash reports (docs/decisions/crash/crash-reports.md): the browser
-- files a small, anonymous report of an error the game did not handle (app/platform/crash-reporter.ts). Safe to run again.
-- Clients may only INSERT, only the whitelisted columns, and only rows whose every field has the expected shape and
-- size. Nobody reads, changes or deletes a row through the API: the owner reads them in the SQL editor.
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
create index if not exists client_errors_by_install on public.client_errors (install_id, created_at desc);

-- The server stamps the time, and one install files at most 20 reports an hour (the client sends at most 5 a session).
-- Security definer so the count can read the table that clients cannot; nobody can call it directly.
create or replace function public.check_client_error() returns trigger
language plpgsql security definer set search_path = '' as $function$
begin
  new.id := gen_random_uuid();
  new.created_at := now();
  perform pg_advisory_xact_lock(hashtextextended('paper_fu_client_errors:' || new.install_id::text, 0));
  if (select count(*) from public.client_errors as filed
      where filed.install_id = new.install_id and filed.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'paper_fu_client_error_rate_limited' using errcode = 'P0001';
  end if;
  return new;
end $function$;
revoke all on function public.check_client_error() from public, anon, authenticated;

drop trigger if exists check_client_error on public.client_errors;
create trigger check_client_error before insert on public.client_errors
  for each row execute function public.check_client_error();

-- Deny by default: row-level security on and forced, everything revoked, then INSERT of the listed columns only.
alter table public.client_errors enable row level security;
alter table public.client_errors force row level security;
revoke all on table public.client_errors from public, anon, authenticated;
grant insert (source, message, stack, route, build, browser, viewport, theme, install_id)
  on table public.client_errors to anon, authenticated;

drop policy if exists "Anyone files a crash report" on public.client_errors;
create policy "Anyone files a crash report" on public.client_errors
  for insert to anon, authenticated
  with check (octet_length(message) <= 2000 and octet_length(stack) <= 2048);
-- The rate check (a trigger, security definer) counts this install's recent reports. Row-level security is forced, so
-- the role running this script needs its own read policy where it does not bypass it. It names only that role.
drop policy if exists "crash check counts reports" on public.client_errors;
create policy "crash check counts reports" on public.client_errors
  for select to current_user using (true);
-- No API role has a SELECT, UPDATE or DELETE grant or policy: clients can never read or change a report.

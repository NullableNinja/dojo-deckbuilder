-- Migration 8 (NOT applied; the lead applies it, after Migration 7). Crash report retention
-- (docs/decisions/crash/crash-reports.md): a daily job deletes reports older than 30 days and per-player hourly counts
-- older than 1 day. Safe to run again: cron.schedule with a job name replaces that job.
-- Needs the pg_cron extension: Database, Extensions, pg_cron (on). The job runs as the role that schedules it (the role
-- running this script). Row-level security is forced on both tables, so without a delete policy for that role the job
-- would delete nothing and say nothing: the two policies below name only that role. No API role gains anything.

drop policy if exists "retention deletes old reports" on public.client_errors;
create policy "retention deletes old reports" on public.client_errors
  for delete to current_user using (true);
drop policy if exists "retention deletes old counts" on public.client_error_rate;
create policy "retention deletes old counts" on public.client_error_rate
  for delete to current_user using (true);

select cron.schedule(
  'paper-fu-client-errors-retention',
  '23 4 * * *',
  $job$
    delete from public.client_errors where created_at < now() - interval '30 days';
    delete from public.client_error_rate where hour < now() - interval '1 day';
  $job$
);

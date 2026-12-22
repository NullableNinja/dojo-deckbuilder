-- Migration 8 (NOT applied; the lead applies it, after Migration 7). Crash report retention
-- (docs/decisions/crash/crash-reports.md): a daily job deletes reports older than 30 days. Safe to run again:
-- cron.schedule with a job name replaces that job.
-- Needs the pg_cron extension: Database, Extensions, pg_cron (on). The job runs as the role that schedules it, which
-- owns public.client_errors; no API role gains anything, and no grant changes.

select cron.schedule(
  'paper-fu-client-errors-retention',
  '23 4 * * *',
  $job$delete from public.client_errors where created_at < now() - interval '30 days'$job$
);

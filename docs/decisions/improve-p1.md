# Decisions: improvement process, pass 1 (December 2026)

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log.

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| IP1-B1 | Bulletin notices for closed activities | Weekly Incident, Office Pool and Department Rivalry are left off the Home Bulletin until Today opens (Clearance Level 4), by the board's own rule that a notice leading into an unopened mode is not pinned up. `bulletinActivities` takes the same gate as Today's schedule (app/today/activity-schedule.ts), so both read one rule; the mode gate's "The mode appears on Home when it opens" is now true. No locked teaser: Home already shows the progress teaser. The #home/weekly-incident deep link is unchanged. | Claude (L15 improve, pass 1) | Done |

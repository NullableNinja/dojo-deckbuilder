# Decisions: security review lane, PR #64 reconciliation (December 2026)

Same columns as `docs/owner-decisions.md`; the lead folds these rows into the main log. Security details stay generic.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| SR-11 | PR #64 (security batch 2) | Rebuilt on current main as a new branch, commit by commit, instead of merging main into the Dec 13 branch: main rewrote the service worker, the Quarterly Review, the save preview and the Rivalry since then. #64 should close in favour of this PR. | Claude (security lane) | Done |
| SR-12 | Rivalry and Bulletin day | Main's UTC day is kept (it matches the database's seasons and the "UTC" labels main added); #64's local-day version is dropped. | Claude (security lane) | Done |
| SR-13 | Save-link before/after summary | Main's own preview (groups, protected runs) already covers it; #64's version is dropped. | Claude (security lane) | Done |
| SR-14 | Quarterly Review start-week filing | Not carried over: main rebuilt the review around saved attempts keyed by week, so changing only the filing week would split save and file. Left as a follow-up for the Quarterly lane. | Claude (security lane) | Open |
| SR-15 | Service worker entry stamps | Cache names are scoped to the app's path and only this app's caches are read; #64's per-entry stamp is dropped because a same-origin script could write it too. | Claude (security lane) | Done |
| SR-16 | Job Board loss record day | A loss's retry support is keyed to the board's own day, like the win's pay, never the launch's day. | Claude (security lane) | Done |
| SR-17 | "Migration 4" | Only the parts Migration 5 did not cover go in Migration 6 (save trigger check order, ghost deck limits, 3 ghosts per player per floor). The ghost filing-day column is left out until the client reads it. Not applied: the lead applies it. | Claude (security lane) | Open: lead applies |

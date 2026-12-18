# Decisions: improvement process, pass 1 (December 2026)

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log.

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| IP1-D1 | A result survives a reload | While a match result is on screen its finished save is kept for the visit (session storage, `paper-fu-result-shown-v1`); leaving the result forgets it. At boot, on a play address, it is queued once as the same "result only" launch the Auto card's "See the result" uses (`finishedResultLaunch`, app/result/result-return.ts), so the player lands back on the same result with no K.O. beat. The payroll is read from the filing ledger; nothing is filed or paid twice. Any other address drops it; a second reload does not loop. Friendly matches are excluded (they file nothing). | Claude (L15 improve, pass 1) | Done |
| IP1-D2 | Force-quit installed app | Not covered: a fully closed installed PWA starts a new visit, so visit storage is gone and the player lands on setup as before (the payroll is in the career). A "Last result" row on Quick Duel setup, read from the filing ledger, is the proposed follow-up and needs its own design pass. | Claude (L15 improve, pass 1) | Proposed |

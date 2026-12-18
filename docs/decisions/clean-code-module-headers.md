# Clean code lane: decisions (PR 4)

Rows to fold into docs/owner-decisions.md at the end of the push.

| Decision | Reason | Who | Status |
|---|---|---|---|
| Clean code lane, PR 4: module header notes and a narrower public surface | 34 modules outside the rebuild lanes opened straight onto imports; each now starts with a short note saying what it does (checked against its code and callers, not guessed from its name). 67 names in 39 app modules were exported but used only inside their own file; they lose `export`, so each module's surface shows what others really use. Left on purpose: engine/ exports (the engine is a forkable library, so its exports are API), `GhostReportButton` (built, waiting on MF-03, which tests/shell/app-module-reach.test.mjs tracks) and `softFailureCounts` (the documented debug read-out). | Claude (clean-code lane) | Done |

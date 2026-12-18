# Clean code lane: decisions (PR 1)

Rows to fold into docs/owner-decisions.md at the end of the push.

| Decision | Reason | Who | Status |
|---|---|---|---|
| Clean code lane, PR 1: CLAUDE.md points to AGENTS.md, plus an 11-line clean-code checklist | CLAUDE.md is a thin pointer so AGENTS.md stays the one instructions file; the checklist sits in both so every session (Claude or otherwise) sees it. Its limits (60-line functions, 500-line files, silent catches) are the ones `npm run health` already measures, so the checklist and the gate agree. | Claude (clean-code lane) | Done |

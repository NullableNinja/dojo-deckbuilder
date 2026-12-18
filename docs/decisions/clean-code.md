# Clean code lane: decisions

Rows to fold into docs/owner-decisions.md at the end of the push.

| Decision | Reason | Who | Status |
|---|---|---|---|
| Clean code lane, PR 2: optional storage writes go through tryWrite / tryRemove | About 25 modules each wrapped `storage.setItem` or `removeItem` in their own silent try/catch for records the app can live without for a visit. One pair of helpers in app/platform/save-store.ts (the storage door, already in the shell bundle, so Home's first paint adds no file) now owns that one expected throw. Catches around the adapter's `getItem`, which never throws, were dead and are removed. Records that must not vanish quietly keep their own catch with softFailure. Out of scope on purpose: files that open PRs or other lanes are rewriting. | Claude (clean-code lane) | Done |
| Clean code lane, PR 1: CLAUDE.md imports AGENTS.md; the clean-code checklist lives in AGENTS.md | CLAUDE.md is the one-line import `@AGENTS.md`, so AGENTS.md stays the single source and the checklist is never duplicated. Its limits (60-line functions, 500-line files, silent catches) are the ones `npm run health` already measures, so the checklist and the gate agree. | Claude (clean-code lane) | Done |

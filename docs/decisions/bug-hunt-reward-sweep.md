# Decisions: qa/reward-idempotency-sweep (bug hunt, lane L13)

Folded into docs/owner-decisions.md by the lead at the end of the push. Details: docs/qa/bug-hunt-2026-12.md.

| ID | Decision | Why |
| --- | --- | --- |
| BH-RS-1 | The reward-door sweep is one table-driven test: each grant door filed again after a reload, on two merged devices, and as a replay | One row per door keeps the next door one line away; the same three questions for every door. |
| BH-RS-2 | A case that fails today runs as `todo` with its finding's id (RS-1), not skipped and not failing the suite | The lead asked for findings first, with no fixes yet; `todo` keeps the failure visible in every run without blocking other lanes, and drops the moment the fix lands. |

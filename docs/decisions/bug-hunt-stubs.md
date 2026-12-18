# Decisions: fix/stub-double-exchange (bug hunt, lane L13)

Folded into docs/owner-decisions.md by the lead at the end of the push. Details: docs/qa/bug-hunt-2026-12.md.

| ID | Decision | Why |
| --- | --- | --- |
| BH-STUB-1 | Each Ticket Stub exchange books to its own ledger source by its order in the career (`stub-exchange:<n>`) | Copies that make the same exchange merge to it once (the larger total of each source), so a two-way merge never exchanges the same stubs twice; leftover stubs exchange on the next settle. No new save field: the count is the number of exchange sources in the ledger. |

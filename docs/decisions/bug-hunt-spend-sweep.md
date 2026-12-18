# Decisions: qa/spend-idempotency-sweep (bug hunt, lane L13)

Folded into docs/owner-decisions.md by the lead at the end of the push. Details: docs/qa/bug-hunt-2026-12.md.

| ID | Decision | Why |
| --- | --- | --- |
| BH-SP-1 | The spend sweep is one table-driven test, the twin of the reward sweep: each spend after a reload, merged from one copy, merged from two copies, and replayed where it has a receipt | The same questions for every spend; the next spend door is one row. |
| BH-SP-2 | A spend made on two copies is expected to cost once only when both copies got the same thing (the same seeded pack or foil); different packs or different purchases each cost their own | A seeded roll makes the two spends one pack after a merge, so charging twice is a loss; two different packs are two real spends. |
| BH-SP-3 | Gold Stars are swept through cloud sync's record merge (`mergeSaves`), not the career merge | The Workshop record is its own save record; that is where a second device's spend can be lost. |
| BH-SP-4 | Failing cases run as `todo` with their finding ids (SP-1..3); no fixes in this PR | The lead asked for findings first, as in #178. The wallet-ledger design covers SP-2; SP-1 needs spends keyed by what they bought (pack serial and series), which the design does not have yet. |

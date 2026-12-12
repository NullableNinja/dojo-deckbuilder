# Fixed Second Printing interpreter examples

`second-printing-programs-2026-12-05.json` preserves the published programs and card inputs at commit ea34727. It includes the finished shared-effects starter set and the earlier Market designs. Source file hashes are embedded.

The named Phase 4 scenarios in `second-printing-game.test.mjs` test interpreter behavior using these fixed examples. They should not change meaning whenever a card designer changes a current printing. The same file still checks actual current-pack coverage against the normal loader. `second-printing-data.test.mjs` checks the current generated pack and source hash. Shared-effects rewrite checks and card trials must exercise the actual rewritten records, not this regression snapshot.

Only rewritten Market identities use the snapshot. Unmigrated cards, statuses and the starter examples continue using the current pack, preserving concurrent engine work. This is a temporary migration fixture, not a promise to keep obsolete handlers forever. The engine owner can retire corresponding old examples and handlers after the rewritten cards have coverage.

Do not edit this snapshot to make a failing behavior test pass. Add a distinct fixture for new interpreter behavior or test the current card in its own rewrite batch. No engine runtime reads this fixture.

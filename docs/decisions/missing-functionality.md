# Decisions: missing functionality and consolidation lane (L15, December 2026)

Same columns as `docs/owner-decisions.md`; the lead folds these rows into the main log.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| MF-D1 | Remove the Office Pool's old Bulletin notice (`app/home/office-pool-notice.tsx` + CSS) | Nothing has rendered it since the Office Pool moved to Today's schedule (9ee2dd9); dead code invites half-fixes. Inventory row MF-01 (docs/qa/missing-functionality-2026-12.md). | Claude (lane L15) | Done |
| MF-D2 | Remove the Forge's one-time tour offer (`TourOffer`, the tour file's `offer` block and schema entry) | The owner took the sheet out on Dec 14 (9ee2dd9, mobile usability); "Show me how" on the Forge's home still starts the tour, so keeping unseen copy and a component only confuses. The loader now refuses `offer`. MF-02. | Claude (lane L15) | Done |
| MF-D3 | Every app/ and src/ module must be reachable from an entry page (tests/shell/app-module-reach.test.mjs), with a short DORMANT list naming each built-but-unmounted file's inventory row | Catches the next orphaned feature the day it is orphaned, not in a quarterly sweep; DORMANT keeps deliberate parking visible. | Claude (lane L15) | Done |
| MF-D4 | Keep the lane-39 community client (cloud ghosts, pulls, rivalry standings, Report) dormant instead of deleting or wiring it | It is built, tested and Migration 3 is live, but wiring it adds network writes; conservative default until the Phase 4 security review and the owner's answer (MF-03, enhancements N3). | Claude (lane L15) | Done |
| MF-D5 | Modes 13 → 11: Fight a Friend becomes an opponent choice in Quick Duel (M1); Kata Problems becomes The Fundamentals' practice shelf (M2) | Decided by the lead under the owner's brief ("keep, simplify, merge, cut; lean simpler"); the owner may veto. Built in a follow-up PR after #90; old `#duel` and `#kata` addresses redirect quietly, like Case Files; counts agreed with the Screens lane. | Lead (Dec 18) | Decided |
| MF-D6 | Community features (MF-03) stay dormant | Decided by the lead: revisit in the production week, after the security scan; do not delete. | Lead (Dec 18) | Decided |
| MF-D7 | Daily Climb (MF-10 / N4): leave `content/daily-climb.json` alone | Decided by the lead: decide after the Daily Bout lane ships. | Lead (Dec 18) | Decided |

# Decisions: improvement process, pass 2 (December 2026): improve/p2-basic-table

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| IP2-A1 | Basic table difficulty | A new player's basic-table Quick Duels deal a Student opponent (`newcomerTable.difficulty` in content/fundamentals.json). A difficulty the player picked themselves (anything but the Certified default) is kept. The setup's payroll and Rules row name the Student opponent, so the ×0.75 Student pay is shown before the match. | Claude (L15 improve, pass 2) | Accepted by the lead |
| IP2-A2 | "Exam 1" ends the basic table | The first examiner in content/fundamentals.json (The Dummy), plus a Clearance Level ≤ 2 guard so veterans who never took an exam keep the full table. The once-only "Full table" note shows only to a player who was dealt a basic table. | Claude (L15 improve, pass 2) | Accepted by the lead |
| IP2-A3 | Status first-sighting tips (Rush Order and the rest) | Follow-up PR: one generic tip per status, read from statuses.json reminder text. Not in the basic-table PR. | Claude (L15 improve, pass 2) | Proposed |
| IP2-A4 | The Rules step shows the basic table's real state (review 1.1, 1.2, 1.3) | While the basic table applies, Tempo and Locations show off, locked, with "Off at the basic table. Untick Basic table to choose."; the switches the preset sets (read from `newcomerTable.table`) no longer count as the player's own table, so only the "Basic table" opt-out (or a house rule or the Market switch, which the preset does not deal) ends it. The Opponent tab shows the Student it deals. Picking any difficulty there, Certified included, records `difficultyPicked` in the field settings and is dealt; Reset match rules clears it. `paper-fu-full-table-note-v1` carries `{ player: true }`, so it moves with the account slot. | Claude (L15 improve, pass 2 fixes) | Done in improve/p2-basic-table |

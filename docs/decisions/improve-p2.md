# Decisions: improvement process, pass 2 (December 2026)

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| IP2-A1 | Basic table difficulty | A new player's basic-table Quick Duels deal a Student opponent (`newcomerTable.difficulty` in content/fundamentals.json). A difficulty the player picked themselves (anything but the Certified default) is kept. The setup's payroll and Rules row name the Student opponent, so the ×0.75 Student pay is shown before the match. | Claude (L15 improve, pass 2) | Accepted by the lead |
| IP2-A2 | "Exam 1" ends the basic table | The first examiner in content/fundamentals.json (The Dummy), plus a Clearance Level ≤ 2 guard so veterans who never took an exam keep the full table. The once-only "Full table" note shows only to a player who was dealt a basic table. | Claude (L15 improve, pass 2) | Accepted by the lead |
| IP2-A3 | Status first-sighting tips (Rush Order and the rest) | Follow-up PR: one generic tip per status, read from statuses.json reminder text. Not in the basic-table PR. | Claude (L15 improve, pass 2) | Proposed |

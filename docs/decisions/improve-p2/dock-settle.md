# Decisions: improvement process, pass 2 (December 2026): improve/p2-dock-settle

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| IP2-E1 | The mat dock's settle window (P2-01) | For 450 ms after the dock's actions change (a new phase's button, a scene or Combo chip), taps on the dock are held, and with full motion the new buttons fade in from 55% opacity. The design proposed 350 ms; the probe showed the scanner's 400 ms double tap still skipped Yell at 350, so the window is 450 ms. Keyboard Enter works the same way after the window. | Claude (L15 improve, pass 2) | Done in improve/p2-dock-settle |
| IP2-E13 | The settle window opens only from a dock tap (review 2.1, 2.2) | The 450 ms window opens only when a pointer tap on the dock itself changes the dock's actions, and only pointer taps are held. A double tap on the same spot and a chip appearing under the finger stay covered; a card picked in the hand then Declare, anything by keyboard (a click with no pointer behind it), the opponent's moves and the dock's first appearance open no window, so a deliberate select-then-confirm lands at once. | Claude (L15 improve, pass 2 fixes) | Done in improve/p2-dock-settle |

# Decisions: improvement process, pass 2 (December 2026)

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| IP2-E1 | The mat dock's settle window (P2-01) | For 450 ms after the dock's actions change (a new phase's button, a scene or Combo chip), taps on the dock are held, and with full motion the new buttons fade in from 55% opacity. The design proposed 350 ms; the probe showed the scanner's 400 ms double tap still skipped Yell at 350, so the window is 450 ms. Keyboard Enter works the same way after the window. | Claude (L15 improve, pass 2) | Done in improve/p2-dock-settle |

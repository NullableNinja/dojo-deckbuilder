# Decisions: improvement process, pass 2 (December 2026)

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| IP2-E3 | Back closes every sheet (P2-02) | Each closable sheet holds one history entry while open through the existing `useBackCloses` hook: FileSheet (every Settings row, Collection, Wardrobe, binder, saves, memo builder, Manual rulings), PhoneSheet (Play's sheets, the Fight a Friend picker), the Library Filters sheet, and on the mat the Fight log, Loadout, Known Combos, both Desks (`mat-desk`), the Leave and Auto sheets and the mat menu. A sheet whose open state is already the address (a Settings row opened by address, the Manual's entry) holds none. A replace issued while a sheet releases its entry now waits for the release (app/shell/history-settle.ts), so picking a format in Play's Game sheet no longer leaves a duplicate entry. Opt-in per sheet, not inside useModalDialog, so the privacy cover and engine decision sheets never close on Back. | Claude (L15 improve, pass 2) | Done in improve/p2-back-closes-sheets |

# Decisions: mobile/u2-resume

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-11 | A kept match carries the names of fighters its save brought (`SavedMatch.fighterName` / `opponentName`, read from the setup's `characterCards`) | Orientation's Crash Test Dummy is a plain card outside the catalog, so Home called it "a fighter". Reading the save's own cards names any such fighter without branching on an ID. |
| Mobile-12 | While a match waits, Home hides the Orientation Day band | A mid-tutorial guest saw "Resume the match" and "Start Orientation Day" together. A waiting match is the one next action; the band returns if the match is abandoned before Orientation is filed. |
| Mobile-13 | "First match?" is only asked of a career with no Merit and no filed result | A save past its first match but without an Orientation record (a restored or carried-over save; ChatGPT's Level 30 fixture) was offered the beginner tour on its way to Boss Blitz and Cases. |

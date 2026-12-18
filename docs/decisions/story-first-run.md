# Decisions: story/first-run-pass (Story lane, overnight mobile push)

A new player's first Story hour on a 390×844 phone, in light and dark. A fresh save opens the first case and turns on Auto-path. It watches every bout in Ringside and plays to the case result. A probe stopped at every pause and recorded where the next action was, any cut-off text, and any wait over 2.5 seconds. It found:

| Where | Finding (before) | Owner | Fixed here |
|---|---|---|---|
| Case result (lost) | "Try again" sat under the bottom bar; you had to scroll to find the next step | Story | Yes (FR-1) |
| Case result (won) | "Arc complete" sat about 300px below the fold, under the Gold Stars and the docket note | Story | Yes (FR-1) |
| Board strip, every phone width | The case title was cut to "The Last Clean Cass…"; the two-line "Story loan" stamp took its room | Story | Yes (FR-2) |
| Arc picker, locked covers | Arc names were clipped to two lines ("Buy one, get your soul…") | Story | Yes (FR-3) |
| Ringside bout reel | The opponent's name is cut off ("Flaming Monk Dude Broski", "Gramma Uppercut") | Ringside / Ladder (`app/ladder/ladder-reel-slot.tsx`) | No: reported to the lead |
| Level-up sheet | The fourth perk card's foot and the sheet's own action sit at the fold; the sheet scrolls, as designed for four offers | Story | No: a sheet that scrolls is expected; noted |
| Waits | None over 2.5 seconds. Boss odds show "measuring…" while they load, and Autopilot shows its Stop bar | — | — |

| ID | Decision | Why |
|---|---|---|
| FR-1 | The case result's actions dock above the bottom bar below 1100px, like the picker's Play dock. The result paper gets 132px more bottom room, so it scrolls clear of the dock | The first case's result is the end of the store trailer. Its one next step must be on screen without a scroll, won or lost |
| FR-2 | Below 600px the board strip keeps the "Story loan" stamp for screen readers only, and the case title drops to 16px, so a case title fits one line | The loan is already said in the picker's banner, the lead's file and the chapter menu. The title is what tells a player where they are |
| FR-3 | Locked covers show up to three lines of arc name | A teaser that is cut off doesn't tease. The cover row is 13px taller on phones, and only on phones |

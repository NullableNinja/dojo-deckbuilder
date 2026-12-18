# Decisions: screens/w1-08-19-play-press (design study W1-08, W1-19)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| SN-17 | W1-08 part 1 (the ready bar under the desktop side rail) needs no code: PR #93 removed the rail, so the bar is centred over the page column with nothing covering it. | The rail it collided with no longer exists. |
| SN-18 | Play's start action has one name everywhere: "Start duel", "Start tag match", "Enter Boss room" or "Enter Free-for-All", and "Pick N more fighters" while a team is short. "Open the … mat" and the ready bar's separate "Fight" are gone. | One action, one name (W1-08); the phone ticket already used these words. |
| SN-19 | `.bout-fight` lifts and presses with the `translate` property; the hover lift no longer adds an extra 1° of rotation. On touch only the press shows; under reduced motion the press shows by its shadow alone. | `translate` composes with each page's own tilt (the Daily button keeps `transform: none`), as the study's refutation of a hardcoded rotate asks. |

# Decisions: screens/w1-07-dock-rule (design study W1-07)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| SN-32 | `--pf-fab-rise` (12px; 4px on short landscape phones; 0 in a live match) drives the PLAY tab's rise, and every pinned call to action rides at `--pf-pinned-bottom` = bar + rise + 8px + the auto-battle pop-up's space. A pinned row (`div.pf-pinned-cta`) gets a canvas backing. The dead `82px` and `84px` offsets are deleted. | Each pinned button picked its own distance and nothing knew PLAY rises, so several touched or overlapped it. |
| SN-33 | Fight a Friend's start button keeps the label "Start duel" (not the study's "Start the match"), pinned in a canvas-backed dock row on phones in both orientations. | "Start duel" is already shorter than the study's suggestion (it replaced the long "Start the friendly"), and it matches Quick Duel's button (W1-08: one action, one name). |
| SN-34 | Fight a Friend at 600px and under: the hero is its eyebrow and one line (the shell title names the page; "How it works" holds the rest); the panel eyebrow and title the way tabs already name stay for screen readers only; Player 1 defaults to the Field Agent's name. | The first input sat at y≈632; the phone's first screen goes to the form. |
| SN-35 | Fundamentals loses the phone-only "Start Exam N" shortcut; the exhibit's "Take the exam" tray is the one pinned action, on the common dock. | Two orange exam buttons on one screen. |
| SN-36 | Story's docked chapter actions add PLAY's rise; nothing else in Story changes. | Story is mid-rebuild (PR #111); the one-line token keeps its dock off PLAY. |

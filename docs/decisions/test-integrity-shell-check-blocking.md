# Decisions: test integrity, the shell check blocks the deploy (push lane R1)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| R1-17 | `shell-check` is in deploy's `needs` | The lead's rule (Dec 18, R1-14): non-blocking until three green runs on main. Every completed shell-check job on main since it landed is green: runs 50257156094, 50259149107, 50261692751, 50264827478, 50267360778, 50269908088, 50272915465, 50275049372 (08:32 to 10:28 UTC). Now a shell regression (aria-current, 44px controls, sideways scroll, focus and Escape, PLAY covered) stops the deploy like verify and accessibility do. Making it a required check on PRs is a branch-protection setting. | Claude (push lane R1) | Done |

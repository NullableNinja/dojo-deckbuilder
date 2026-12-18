# Decisions: qa/bug-hunt (lane L13, bug hunt)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push. The running bug list is
docs/qa/bug-hunt-2026-12.md.

| ID | Decision | Why |
| --- | --- | --- |
| BH-1 | A fighter still being written is never the Collection's "next unlock" | The Level 30 Examiners have no card yet, so no level clears them; the Unlocks tab says "More coming soon" instead of sending a Level 30 player to Level 30 (app/collection/next-unlock.ts). |
| BH-2 | The phone mat never names the player "You" twice | Kata seats the player as "You"; the strip's line is one tested rule (app/mat/seat-label.ts), so it reads "You", not "You · You". |
| BH-3 | The phone budget measures pages whose tab bar becomes a select on phones | #manual was never measured on a phone (its tabs hide behind the "Reference folder" select); the walk presses the hidden tab the way the select turns the folder. |
| BH-4 | The service worker keeps the build files a first visit loaded before it took control | An offline reload of a page already opened failed after a first visit; the page names its loaded build files once the worker is active and the worker keeps only those on its build list. No new listener on worker takeover, so an open game is never reloaded. |

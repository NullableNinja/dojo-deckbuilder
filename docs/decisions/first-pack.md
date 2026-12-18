# Decisions: push/first-pack-flag (the first pack in session one)

For the lead to fold into docs/owner-decisions.md. The study behind it is
docs/design/monetisation-readiness-2026-12.md §1, option A; Tommy decides whether to switch it on.

| ID | Decision | Why |
|---|---|---|
| FP-1 | The first pack ships **off**: `content/packs.json` `boosterRules.firstPack.enabled` is false, and a test holds it there. Switching it on is that one line. | Question 1 on Tommy's list is his call; a ready, tested build makes it a one-tap decision. |
| FP-2 | When on, a career that has never opened a pack and holds a Booster Ticket is offered one pack on Orientation Day's result ("Open your pack" as the main button; The Fundamentals moves beside it). It opens the first open, unfinished series with an ordinary ticket, in the Pack Counter's own ceremony, with no "Open another". | The tickets are already paid (Level 1 and the Orientation win), so nothing new is granted and no new currency exists: the reward door is untouched. The Pack Counter still opens at Clearance Level 2. |
| FP-3 | Once per career: the offer's `grantId` (`first-pack`) joins `claimedGrants` when the pack opens; `openBooster` refuses a claimed grant id, as `claimCard` does for Lost & Found. | `claimedGrants` merges across devices and is never trimmed, so a second install, a cleared device or a merged save cannot be offered it again. |
| FP-4 | Generic engine op `firstPackOffer(state)` reads only the data and the career (no series, card or mode names). The Pack Counter's opening hook and ceremony move to `app/collection/career-pack-opening.tsx`, shared by the counter and the result. | One ceremony, one opening path; rules in data plus a generic resolver. |
| FP-5 | The result's button reads "Open your pack", the game's existing one-ticket label, not "Open your first pack". | The longer label clipped its arrow in the 360 px dock. |

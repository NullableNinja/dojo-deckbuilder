# Decisions: push/first-pack-flag (the first pack in session one)

For the lead to fold into docs/owner-decisions.md. The study behind it is
docs/design/monetisation-readiness-2026-12.md §1, option A; Tommy decides whether to switch it on.

## Owner summary (monetisation question 1: "first pack in session one")

**The question:** should a brand-new player open their first pack in their first session? Today they can't until
Clearance Level 2. This branch has it built and tested, switched off. Saying yes means changing one line in
`content/packs.json`: `boosterRules.firstPack.enabled` from `false` to `true`.

**What a new player sees with it on:**
- **On Orientation Day's result:** right after the guided fight with the Crash Test Dummy, the main button reads "Open
  your pack" instead of "The Fundamentals" (which moves beside it).
- **One tap later:** the Pack Counter's own opening. They tear the bag, five new cards land, and they tap Done.
- **Only once:** the offer is once per career once devices have synced (condition 2 below closes the gap before a
  sync). There is no "Open another".
- **Afterwards:** everything is as today. The Pack Counter, Card Library and Collection still open at Clearance Level 2.

**Time to the first pack** (measured on a phone-sized screen):

| | First pack |
|---|---|
| Today (off) | About 12 to 15 minutes in, and only if they play a second match that day. Until then Home says "2 Booster Tickets saved · Pack Counter opens at Clearance Level 2". |
| With it on | 2.4 seconds after the result screen, 4 taps. Counting the time to read Orientation's notes, about 3 to 5 minutes after opening the game. |

**Effect on the economy:** none to the curve, and **no extra ticket**.
- The pack spends a ticket the player already holds: Level 1 pays one and the Orientation win pays one. It just
  spends it earlier.
- A new player therefore reaches Level 2 with one ticket fewer waiting than today. Tickets over a whole career are
  unchanged.
- No Merit, Gold Stars, levels or new currency move. The five cards count toward their series as any pack does.

**Risks:**
- **Cards they can't browse yet.** The five cards are theirs, but the Collection and Card Library stay sealed until
  Level 2 (one more match). The ceremony shows the cards; the shelf waits.
- **Skippers keep it.** A player who skips Orientation or leaves the result finds the offer on Home's pack chip
  (phones and tablets) and on the Collection's early gate (every width).
- **Same series for everyone.** The first pack comes from the first open series (today the Iron Wall), so every new
  player's first pack is from that set. The cards inside differ by player.
- **Luck.** A pack is always five cards the player doesn't own, so it can't be a dud, but it can be unexciting. There
  is no guaranteed rare in this design.
- **Not field-tested.** The game has no analytics, so we won't see whether it actually keeps more players (study §1,
  option D).

**Before it can be turned on** (two conditions, not in #227):
1. **A second place to open it: done** (FP-9). Home's pack chip (phones and tablets) and the Collection's early gate
   (every width, desktop included) open the same ceremony once the player is past Orientation Day, so leaving the
   result, or skipping Orientation with "I know the drill", no longer loses it.
2. **A spend keyed to the pack itself**, built with the wallet ledger (SP-1), so two unsynced copies of one career
   cannot each open it.

**Recommendation:** once the second condition is met, turn it on. It costs nothing in the economy, puts the genre's best first-session moment at
minute 3 to 5 instead of 15, and can be switched off again with the same line.

## Decisions

| ID | Decision | Why |
|---|---|---|
| FP-1 | The first pack ships **off**: `content/packs.json` `boosterRules.firstPack.enabled` is false, and a test holds it there. Switching it on is that one line. | Question 1 on Tommy's list is his call; a ready, tested build makes it a one-tap decision. |
| FP-2 | When on, a career that has never opened a pack and holds a Booster Ticket is offered one pack on Orientation Day's result ("Open your pack" as the main button; The Fundamentals moves beside it). It opens the first open, unfinished series with an ordinary ticket, in the Pack Counter's own ceremony, with no "Open another". | The tickets are already paid (Level 1 and the Orientation win), so nothing new is granted and no new currency exists: the reward door is untouched. The Pack Counter still opens at Clearance Level 2. |
| FP-3 | Once per career **after a sync**: the offer's `grantId` (`first-pack`) joins `claimedGrants` when the pack opens; `openBooster` refuses a claimed grant id, as `claimCard` does for Lost & Found. Two copies of one career that have not synced yet can each open it before they meet; that is the existing SP-1 case (one pack, two tickets on two devices), fixed by the wallet ledger, not here. | `claimedGrants` merges across devices and is never trimmed, so once the copies sync, no install, cleared device or merged save is offered it again. |
| FP-4 | Generic engine op `firstPackOffer(state)` reads only the data and the career (no series, card or mode names). The Pack Counter's opening hook and ceremony move to `app/collection/career-pack-opening.tsx`, shared by the counter and the result. | One ceremony, one opening path; rules in data plus a generic resolver. |
| FP-5 | The result's button reads "Open your pack", the game's existing one-ticket label, not "Open your first pack". | The longer label clipped its arrow in the 360 px dock. |
| FP-6 | `first-pack` in `claimedGrants` is a **non-paying claim**: it marks the offer as used and pays nothing (the pack spends an ordinary ticket). The wallet-ledger migration must not treat it as a paid grant. | Most ids in `claimedGrants` stand for paid grants; this one is a use, like Lost & Found's daily pick. |
| FP-7 | No offer where nothing may be spent: `firstPackOffer` returns null under Open Dojo (the career's `openDojo` field), and the app offers it only for a career this device can write (`status` "career") whose collection is in use (`collectionActive`). | The Pack Counter, Lost & Found, the foil draw and the shop all refuse there; the first pack now does too (review of #227). |
| FP-8 | The one-off ceremony words its ticket count "1 ticket saved for the Pack Counter" (no "Open another"); after Done, focus goes to the result's new main button and the live region says "Pack opened: 5 cards filed. Next: The Fundamentals."; the card faces start loading when the offer shows. | At Level 1 the counter is sealed, so "left" promised a counter the player can't use yet; a quick tear on a slow connection no longer flashes plain illustrations. |
| FP-9 | Two more places open the first pack, behind the same flag: Home's brass pack chip (phones and tablets; it reads "1 pack to open" while the offer stands and is a link again after) and the Collection's early gate at every width ("Your first pack is ready" with "Open your pack" as its main button). Both open the same ceremony and give focus back: to the chip, or to the gate's main button. The offer waits until the player is past Orientation Day (fought it, or skipped it with "I know the drill"; `needsOrientation()`), so Orientation's result stays the first place it appears. Both load the opener only on tap (prefetched while offered), so neither screen's first paint carries the ceremony. | The review's first flag-on condition: tapping "The Fundamentals" on the result lost the offer. The lead's calls: the gate covers desktop without a new Home slot, and the first pack rewards the first fight rather than coming before it. |

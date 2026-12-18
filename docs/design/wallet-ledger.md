# Wallet ledger: one bounded scheme that never mints (design, December 2026)

Status: proposal for review (the lead's ruling on #158). Supersedes #158; replaces the per-milestone sources of #123.
Owner rules that bind it: saves can break, but nothing may mint; seeded and deterministic; the one reward door.

## 1. The problem

The wallet (Booster Tickets, Ticket Stubs, Foil Sheets) is a ledger of `{ earned, spent }` totals per **source**. A
merge takes the larger total of each source, then sums the sources. That is a correct counter only when **each event
is booked under exactly one source, and the same event always under the same source**. Three things break it today:

- **RS-1 (#178):** six receipt doors book a receipt's items to the *filing device*. Two devices that file the same
  receipt (today's contract, a punch card, a Story grant) book it under two sources, so a merge adds both.
- **Stub exchange (#158):** two devices exchange the same stubs; booking each exchange under its own source fixes the
  double, but adds one permanent source per exchange: 1,500 exchanges are 1,503 sources (117 KB), and one settle of 500
  lots takes 299 ms (the lead's review).
- **Milestones (#123):** one source per level, quarter, series and bonus is correct, but bonuses after Level 30 grow
  without bound (one per 6,500 Merit), and a Level 30 record already holds about 85 sources (1.4 KB to 6.9 KB).

Per-event sources are correct and unbounded. Per-device sources are bounded and double-count shared events. The scheme
below keeps each kind of event where its merge is both correct and bounded.

## 2. The scheme: four parts, each with a merge that is exact or conservative

| Part | What it holds | Stored as | Merge | Size |
|---|---|---|---|---|
| **A. Derived grants** | Track milestones (levels, quarters), series completions, bonuses after Level 30, the starter grant, and stub exchanges | Nothing new: computed from `claimedLevels`, `claimedQuarters`, `claimedSeries`, `bonusRewards` (all union/max merged today) and an `unpaidClaims` list | The inputs already merge by union or max | ~130 short ids at most |
| **B. Receipt earnings** | Each receipt's own tickets, stubs and sheets (the six RS-1 doors) | One string of compact entries `hash36:day36:tickets.stubs.sheets`, the receipt id hashed like `paidIds` | Union by hash; the same hash on both sides takes the larger amount per currency | Bounded by a window (section 4) |
| **C. Earnings baseline** | Receipt earnings older than the window, folded | Three numbers plus the cutoff day | The copy with the later cutoff wins (section 4) | Constant |
| **D. Spends** | Packs opened, Foil draws, shop buys, tickets converted to Merit | `spent` totals per device source (as today) | Larger total per source, sources summed (a PN counter) | One entry per device |

**Balance** of a currency = A + B + C − D, never below zero (as today: a debt is kept and paid off first).

### Why each merge is right

- **A (derived).** Each milestone is paid exactly when its id is in the claimed set and not in `unpaidClaims` (the
  milestones a track move or an unrevisioned save marked held, #123 review). Claimed sets merge by union, so a
  milestone both copies claimed is counted once: `rewards(L1 ∪ L2) ≤ rewards(L1) + rewards(L2)` with equality only
  when the sets are disjoint. Bonuses are `bonusRewards × afterFinalLevel.rewards`, with `bonusRewards` merged by max.
  **Stub exchanges** become a pure function: `exchanges = floor(stubsEarned / rate)` (no door spends stubs any other
  way today), so `stubs = stubsEarned − rate × exchanges` and `tickets += exchanges`, recomputed at read. Two devices
  can never exchange the same stub twice, and nothing is stored, which closes #158 with zero growth.
- **B (receipts).** An entry is keyed by its receipt's hash, so the same receipt filed on two devices is one entry:
  `B(X ∪ Y) = Σ over hashes in X ∪ Y`, each once. Two builds that computed different amounts for the same receipt
  (rules changed between them) keep the larger per currency: never more than one filing of it ever paid.
- **D (spends).** A spend is a physical action on one device (a pack opened has its own serial), so it can never be
  "the same event" on two devices; the per-device PN counter is exact and bounded by the number of devices.

## 3. Merge math, worked

Phone and laptop share a copy with 2 stubs (one receipt R0 of 2 stubs). Each then files its own receipt worth 1 stub
(R1 on the phone, R2 on the laptop), and both file today's contract R3 (1 ticket).

- Phone: B = {R0: 2s, R1: 1s, R3: 1t}. Stubs earned 3, so 1 exchange and 0 stubs left. Tickets = starter 1 + R3 1 +
  exchange 1 = 3.
- Laptop: B = {R0: 2s, R2: 1s, R3: 1t}. The same: 3 tickets, 0 stubs.
- Merge: B = {R0, R1, R2, R3}: 4 stubs earned, so floor(4 / 3) = 1 exchange and 1 stub left. Tickets = starter 1 +
  R3 1 + exchange 1 = **3 tickets, 1 stub**, exactly what one device filing all four receipts would hold. Today's
  ledger counts R3 once per device (RS-1) and each device's exchange (#158), so it ends with extra tickets and no stub.

## 4. Bounding B: a window plus a baseline that never mints

Live entries are kept for `WINDOW_DAYS` (proposed **21**). At each settle, entries older than `today − WINDOW_DAYS` fold
into the baseline C, which records the folded totals and the `cutoff` day.

Merging copies X and Y:
- If the cutoffs are equal, the two copies folded the same entries as long as they synced at least once within the
  window (each saw the other's old entries before folding them). Then C(X) = C(Y), and the live entries union as above.
- If they differ, the copy with the **later** cutoff wins C. The other copy's live entries older than that cutoff are
  dropped, because they are assumed to be inside the winner's fold.
- **Failure mode, conservative:** a copy that stayed offline longer than the window, and earned receipts the other
  copy never saw, loses those older-than-window earnings at the merge (an under-count). It can never be paid twice: a
  dropped entry is either already counted in the winner's baseline or not counted at all. Spends (D) are never folded,
  so a merge can never forget a spend, and nothing that can mint is ever dropped.

Size: the prototype below at a heavy 50 receipts a day holds about 1,050 live entries in a 21-day window (about 18 KB).
At a typical 15 a day it is about 315 entries (about 5 KB). Compare #123's per-milestone sources at Level 30 (6.9 KB,
growing) and #158's 117 KB at 1,500 exchanges.

## 5. Performance (prototype, Node 22, this container)

| Receipts | Uncompacted size | Parse | Union-merge | Write | Balance |
|---|---|---|---|---|---|
| 1,000 | 17.1 KB | 0.6 ms | 0.9 ms | 0.6 ms | 0.3 ms |
| 10,000 | 170.7 KB | 7.0 ms | 2.4 ms | 2.2 ms | 0.05 ms |

With the window, 10,000 receipts filed over a long career leave about 1,550 live entries at 30 days (26.4 KB). A
21-day window leaves about 1,050 (about 18 KB). Derived grants (A) cost one pass over at most about 130 claimed ids per
read. A stub exchange costs one division: no lots and no loop (the #158 settle that took 299 ms for 500 lots becomes
constant time).

## 6. Career schema 5 and the mixed-build window

- `CAREER_SCHEMA` 4 to 5. A schema-4 build reads a schema-5 career as newer: its guard stops it from storing over or
  syncing that record (as #123 did for 3 to 4).
- **Migration 4 to 5, once, on the way in:**
  - Today's ledger becomes a **legacy baseline per source**, merged like D (larger per source, summed), so nothing a
    career holds changes. Milestone and stub-exchange sources are dropped, because A derives them.
  - Every milestone already claimed when the migration runs is recorded as paid (A takes over), except those #123
    marked held.
  - No receipt entry is invented for the past: B starts empty.
- **The window:** a tab or cached PWA still on schema 4 keeps filing to its device source until it updates. When it
  updates, its record migrates and those filings land in its legacy baseline.
  - A receipt filed on both the old tab and a schema-5 copy during that window is counted twice, once in each.
  - The window is the old tab's lifetime. The service worker's update prompt (the Settings "update ready" flow) bounds
    it to one visit.
  - After both copies are on schema 5, no new double is possible. Doubles already in today's ledgers (before schema 5)
    stay: the ledgers hold totals, not per-receipt amounts, so they can't be found. Saves may break, but nothing new
    mints.

## 7. What the build PR would change (one PR, supersedes #158)

- `engine/economy/wallet.mjs`:
  - `walletOf(state)` computes A + B + C − D.
  - `bookReceipt(state, id, items, day)` replaces device booking in `grantOnce` and the five other doors.
  - Spends book to the device as today.
- `engine/economy/career-schema.mjs`:
  - `settle` stops booking milestones and stub lots.
  - `claimLevels` and `claimSeries` only record claims.
  - Compaction runs in `settle`.
- `engine/economy/migrations.mjs`: `mergeCareers` unions B, picks C by cutoff, and keeps D as a PN counter. Migration 4 to 5.
- **Tests:**
  - #178's six RS-1 `todo`s become real tests.
  - #158's stub tests, plus one where the copies' exchange counts differ.
  - The old-save case: a schema-4 copy holding items under a device source merged with a schema-5 copy.
  - A property test: random interleavings of filings on 2 to 3 devices with random merges always give the single-device total.
  - Perf guards at 10,000 receipts.
- **Digests:** `career-reducer` and `save-round-trip` state hashes move; every payroll must stay identical (checked as in #123).

## 8. Alternatives considered

- **Per-event sources for everything (#123/#158 style):** correct but unbounded; the lead's review measured the cost.
- **Compacting sources "once both copies agree":** needs a version vector per device to know what the other copy
  has seen; more state than the window, and still unbounded while a device is away.
- **Keeping per-device sources and subtracting duplicates at merge:** needs each receipt's amounts at merge time, which
  is the receipt map B anyway, so B is the simpler form of the same idea.

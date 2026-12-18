# Wallet ledger v2: frozen receipts that never mint (design, December 2026)

Status: **v2, for the lead's second review.** v1 was reviewed and sent back for a redesign. This version adopts the
reviewed recommendation and folds in the spend sweep (#205: SP-1, SP-3). Do not build until v2 is approved.
Supersedes #158 (closed) and the per-milestone sources of #123.

Owner rules that bind it: saves can break, but nothing may mint; seeded and deterministic (no `Date` in the engine);
one reward door.

## 1. What v1 got wrong, and what v2 holds to

v1 derived grants at read time (milestones, series, bonuses, starter, stub exchanges). The review showed that this
pays milestones main never paid, pays the starter grant twice on a pre-ledger save, re-prices every past grant when a
rule is retuned, and re-runs or strands legacy stub exchanges. v1 also let the later fold cutoff win a merge, which a
stale tablet settling at load could use to erase the phone's live entries. v2 holds to these rules:

1. **Every earning is a receipt whose amount is frozen when it is filed.** Nothing is re-derived on read. A retune
   changes future filings only.
2. **Every merge is per entry, commutative and idempotent.** No "pick the copy with the later X".
3. **When a merge can't know, it under-counts.** It never over-counts. The only under-count is copies more than
   21 days apart (section 4).
4. **A spend that consumes a specific thing is keyed by that thing** (SP-1). A spend is never just a per-device counter
   when it has an identity.

## 2. The parts

| Part | Holds | Stored as | Merge |
|---|---|---|---|
| **B. Live receipts** | Each paying receipt's tickets, stubs and Foil Sheets, frozen at filing | Inside the existing `paidIds` record: `h:day:t.s.f` (base36) | Per hash: a bare hash beats a live one; live against live takes one whole filing (section 3) |
| **C. Folded baseline** | Receipts older than the window, summed | `{ t, s, f, rate }` | Per-currency max (section 4) |
| **E. Keyed spends** | Packs opened, Foil draws, the Lost & Found stub cost | Read from `packHistory` (already merged by serial and series) and the Lost & Found day, each with its cost frozen in the entry | Union by key |
| **D. Legacy and unkeyed spends** | The pre-schema-5 ledger, frozen, and any future spend with no identity (none today) | `{ earned, spent }` per source, as today | Larger total per source, sources summed (PN counter) |
| **K. Conversions** | Booster Tickets turned into Merit once nothing is left to collect | `ticketsConvertedThrough`: a high-water mark | Max |

**Balance** of a currency = B + C + D.earned − E − D.spent − (tickets only) K, never below zero (a debt is kept and
paid off first, as today).

### Receipts (B)

Every earning is a receipt id. The amount is frozen in the live entry at filing:

| Receipt | Id |
|---|---|
| A finished match | `match:<id>` (the existing match ids) |
| Day bonuses (`payroll.mjs` first win of the day, streak) | `first-win:<day>`, `streak:<n>` |
| Job Board contract, punch card, Story grant, Ladder run, weekly boss | their existing receipt ids |
| A Clearance Level milestone, quarter or bonus | `milestone:<key>`, `bonus:<n>`, filed **only** when `claimLevels` actually pays it |
| A completed series | `series:<id>`, filed only when `claimSeries` actually pays it |
| The starter grant | `starter` |
| A Supply Cabinet purchase (`shop.mjs` `buy`: the item is an earning) | `purchase:<receipt id>` |
| Lost & Found's daily card | `lost-and-found:<day>`, carrying its `catalogId` |
| Curve back pay | `curve-backpay:<profile>` |

- `claimHeldMilestones` (#123) claims a milestone without paying it, so it files no receipt. That closes v1 blocker 1.
- A receipt with no wallet items (Merit only) keeps only its bare hash, as `paidIds` does today. Zero-amount entries
  are never stored live.

## 3. Merging B: one entry per hash

Entries live in the `paidIds` record. A **bare** `h` is either a pre-schema-5 hash or a folded entry (a tombstone). A
**live** `h:day:t.s.f` is a receipt inside the window.

- **Bare beats live.** If either copy holds `h` bare, the merged copy holds it bare. That means one of two things. The
  amount is already in a folded baseline (C) somewhere. Or it was paid before schema 5 and is already in the legacy
  ledger (D). Either way it is counted there, never again.
- **Live against live:** `day` = the earlier day. The amounts are **one whole filing**: the one that is greatest in a
  fixed order, (t, s, f) compared lexicographically. Never the per-currency max, which could pay a mix of two filings
  that never happened together (a win filed on one device and a loss on the other; a retuned punch-card prize). Both
  merge orders give the same answer.
- **Lost & Found:** two copies can pick a different card on the same day. The `lost-and-found:<day>` entry with the
  lowest hash of its `catalogId` wins. The day's card, and the series it counts toward, come from the winning entry
  only. The losing card is not filed: the `opened` union keeps only the winner's card for that day. That is the economy
  lane's "one card a day across two offline copies" hook. Lost & Found stays `enabled: false` until this ships.

The same receipt filed on two devices is one entry. That closes the six RS-1 doors (#178).

## 4. Folding B into C (the window)

- **When:** inside `settle`, with `cutoff = state.latestDay − 21` days. `latestDay` is the career's own merged field,
  so the engine never reads a clock. A `latestDay` in the future (a fast clock) folds early: it moves amounts from B to
  C on that copy, which changes nothing in the balance. It never drops or mints.
- **What:** every live entry with `day < cutoff` adds its t, s and f into C and becomes bare.
- **Merging C:** per-currency max. Each copy's C is the sum of a set of entries it folded, and every one of those
  entries is bare in the merged copy, so it can't be counted again as live. The max of two sums is at most the sum of
  their union. So C never over-counts. It under-counts only when two copies folded different entries: copies that
  were more than 21 days apart.
- **The stale-tablet case:** a tablet that settles at load (`career.ts` reads and settles before the cloud pull) folds
  only its **own** live entries. Entries it never saw are not bare on it, so they stay live in the merge. No cutoff
  "wins".
- **Commutes:** day = min, bare beats live, a fixed whole-filing order and per-currency max are each commutative and
  idempotent. Folded on X on day 10 and live on Y on day 12 gives one count, from C (bare beats live).

**Caveat, documented in code:** tombstones live in `paidIds`, capped at `PAID_ID_CAP` = 8192 hashes, oldest dropped
first. If a tombstone is dropped while another copy still holds that entry live, the entry would count twice. That
needs more than 8192 filings inside one window, about 390 paid ids a day for 21 days. A test pins the margin at the cap.

## 5. Ticket Stubs

- `tickets += floor(netStubs / rate)` and `stubs = netStubs mod rate`, recomputed at read.
- `netStubs` = the stubs in B and C, plus the legacy net stubs (D's stub earned − spent, which already counts every
  past exchange), minus stub spends that are not exchanges (the Lost & Found cost, in E).
- `rate` is stored in C. Changing the exchange rate is a migration: it folds every live entry at the old rate first.
  A rate change neither mints nor claws back.
- Each copy computes exchanges from the same merged inputs, so the same stubs can't be exchanged twice (SP-2, #158).
  Legacy leftover stubs join the count instead of being stranded.

## 6. Spends

- **Keyed spends (E), SP-1.** A pack is `packHistory` entry `(serial, series)`. A Foil draw is its own entry, with the
  card it drew. Both already merge by union. Each entry now carries its `cost`, frozen when it was spent. Two offline
  copies that open the same seeded pack hold one entry and pay one ticket. Different packs, or the same serial on a
  different series, are two entries and two tickets (as #205 tests). Lost & Found's stub cost is keyed by its day.
- **Only entries after the migration are spends in E.** The migration stores `keyedFromSerial` (the pack serial at
  migration time). Older entries are already inside D.
- **Shop buys are earnings, not spends:** `purchase:<id>` in B. The shop's Merit balance stays on the `purchases` list,
  which is merged by id.
- **D** stays a per-source PN counter for the frozen legacy ledger and any future spend with no identity. The device
  source **rotates** at migration and on every backup restore, so a restored copy never writes under the same source
  as the copy it was restored from (one writer per source).
- **Conversions (K).** Once nothing is left to collect, a ticket turns into Merit. Today that books as a device spend,
  which leaves a debt once a merge removes the double. In v2, `ticketsConvertedThrough` counts tickets converted so
  far and merges by max. Merit already merges as a pair, from the copy with the larger lifetime total. Two devices that
  convert the same ticket raise the mark to the same number, so it is converted once, with no debt.

## 7. Gold Stars (SP-3): a union merge for the Workshop record, outside the career

**Decision: give `paper-fu-forge-workshop-v1` its own merge. Don't move Workshop spends into the career ledger.**

- Gold Stars earned are already derived from career claims (frozen once v2 files milestone receipts) plus `grants`,
  which pay once per source. The record is not a wallet counter, so it has no PN problem. Its only problem is that
  cloud sync keeps the newest copy whole.
- **The merge** (a `merge: "workshop"` record spec, the same opt-in as #166's `merge: "union"`):
  - `grants`: union by `source`.
  - `spends`: union by `(kind, target, option)`. A Personnel Track level is unique per fighter, and a refinement is
    unique per card.
  - `refinements`: union by `catalogId`. The carry order comes from the newer copy.
  - `specialties` and `upgradesOn`: the newer copy's value.
  - A spend undone with `returnSpend` (only during the visit it was made) leaves a tombstone, `returned: [key]`, until
    the visit ends, so a sync during that visit can't bring it back.
- **Over-spend is safe:** two devices spending their last Gold Star on different things give a union with more spends
  than stars. `settleSpends` already lets unpaid spends sit out until enough is earned. Nothing mints.
- **Why not the career ledger:** it would add a second record's worth of schema churn to schema 5 for a record that
  only needs a per-entry merge. The Workshop already derives its balance from career data.

## 8. Migration 4 → 5 and the rollout window

Once, on the way in, flagged `walletLedger: 5` (a persisted flag, not the schema field):

1. Run `foldCurveSources`, so the `curve:<rev>` sources fold before the freeze.
2. Freeze every legacy source as it is (`milestone:*`, `starter`, device sources, `legacy:`) into D. Nothing a career
   holds changes: `walletOf` is identical before and after. The tests cover a rev-1 career at 8,000 Merit, a
   pre-ledger Level 10 save spent to 0, a pre-ledger wallet of 5 (the starter grant is not doubled), past stub
   exchanges and `curve:<rev>` sources.
3. Every existing `paidIds` hash is bare. B starts empty. No receipt is invented for the past.
4. Rotate the device source. Set `keyedFromSerial`. Store the stub `rate` in C.

**Mixed builds.** `CAREER_SCHEMA` goes to 5, and `writeRecord` refuses to overwrite a newer stored schema.

- A schema-4 tab that is still open keeps filing to its device source, and adds a bare hash for each receipt.
- When its copy meets a schema-5 copy, the legacy baseline absorbs the schema-4 source by max per source, and that
  receipt's bare hash beats the schema-5 live entry. So the receipt counts once. That closes v1 blocker 5, the rollout
  double.
- A schema-4 pack spend made during that window lands in D and, after the merge, may also appear as an E entry above
  `keyedFromSerial`. That counts it twice, which loses a ticket and never mints. It is bounded to the old tab's
  lifetime.

## 9. Tests the build PR must carry (the lead's list, plus #205)

- #178's six RS-1 doors as real tests. #205's SP-1, SP-2 and SP-3 todos become real tests too.
- The same hash with different filings merges to one filing, in both orders.
- Folding commutes:
  - folded on X on day 10 and live on Y on day 12 counts once;
  - equal cutoffs with different C commute;
  - a stale copy that folds later never erases live entries it didn't see;
  - a merge right after the migration.
- Folding is pure (no `Date`). A future `latestDay` neither drops nor mints.
- The migration keeps `walletOf` identical for each of the section 8 cases.
- Rollout: a schema-4 copy and a schema-5 copy both file `c`, and it is paid once. A schema-4 tab writing after the
  migration adds no double.
- Stubs:
  - #158's cases, plus copies with differing counts;
  - earn 2, spend 1 (Lost & Found), earn 1: no exchange;
  - legacy leftovers join the count;
  - a rate change neither mints nor claws back.
- A retune changes no past balance. Day bonuses pay once across devices.
- Lost & Found keeps one card a day, chosen deterministically, and the series counts the winning card only.
- A shop ticket survives a reload and a merge, once. A conversion leaves no debt.
- D: a backup restore and a spend are both counted. A legacy source and a new source never collapse into one.
- A property test over random filings, spends, folds and merges on 2 or 3 devices:
  - copies that are never more than 21 days apart reach the single-device total exactly;
  - copies further apart reach at most that total, never more;
  - merging is idempotent and commutative.
- A save code round trip keeps B, C, D, E's costs, `ticketsConvertedThrough` and the flag.
- Zero-amount receipts are not stored live. Tombstones hold at the `paidIds` cap.
- A perf budget for a full sync cycle (about 5 merges) on a heavy fixture (8,192 hashes, 1,050 live entries,
  2,000 pack entries): proposed **50 ms total** in this container.

## 10. Size

- Live entries are about 17 bytes each: about 18 KB at a heavy 50 receipts a day over 21 days, about 5 KB at 15 a day.
- Bare hashes are the existing `paidIds`, at most about 58 KiB.
- C is 4 numbers. K is 1 number. D is frozen: one entry per legacy source, plus one per device rotation.
- `packHistory` already grows with every pack (unchanged). E adds one small number per new entry.

## 11. Open points for the second review

- **Window length (21 days).** A longer window under-counts less but carries more live entries.
- **Workshop record (section 7).** Is the returned-spend tombstone enough, or should a return be refused once the
  record has synced?
- **Rollout spend double (section 8).** Does it need closing? It only ever loses the player a ticket.

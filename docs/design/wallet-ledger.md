# Wallet ledger v3: frozen receipts that never mint (design, December 2026)

Status: **v3, for the lead's check of C1–C12.** v2's split into B, C, D, E and K was approved with changes. v3
applies those changes (C1 to C12, each marked where it lands) and the revised test list. Do not build until the lead
confirms that C1 to C12 hold. Supersedes #158 (closed) and v2.

Owner rules that bind it: saves can break, but nothing may mint; seeded and deterministic (no `Date` in the engine);
one reward door.

## 1. Principles

1. **Every receipt earning is frozen when it is filed.** Nothing is re-derived on read, and a retune changes only
   future filings. Named once-per-career grants keep their own keyed sources, as on main (C1).
2. **Every merge is per entry, commutative and idempotent,** with fixed tie-breaks. A merge never keeps "local first",
   and never lets "the later copy" win.
3. **When a merge can't know, it under-counts.** It never over-counts.
4. **A spend that consumes a specific thing is keyed by the content it consumed** (SP-1, C2).

## 2. The parts

| Part | Holds | Stored as | Merge |
|---|---|---|---|
| **B. Live receipts** | Each receipt's tickets, stubs and Foil Sheets, frozen at filing | Inside `paidIds`: `h:day:t-s-f` (C11) | Per hash (section 3) |
| **C. Folded baseline** | Receipts folded out of B | `{ t, s, f, foldedThrough }` | Per-currency max; `foldedThrough` by max (C3) |
| **D. Keyed and legacy sources** | Named once-per-career grants (`milestone:<key>`, `bonus:<n>`, `series:<id>`, `starter`, `curve-backpay:<profile>`) under their own sources, as main books them; the frozen pre-schema-5 device sources; any future spend with no identity (none today) | `{ earned, spent }` per source, as today | Larger total per source, sources summed (C1) |
| **E. Keyed spends** | Packs opened and Foil draws that carry a frozen `cost` | `packHistory` entries, keyed by content (C2) | Union by key, fixed tie-break |
| **K. Conversions** | Booster Tickets turned into Merit once nothing is left to collect | `ticketsConvertedThrough` | Max |
| **X. Rollout doubles** | Amounts of folded receipts that an old build also filed | `doubles`: a set of `h~t-s-f` | Union by hash (C4) |

**Balance** of a currency = B + C + D.earned − D.spent − E − X − (tickets only) K, never below zero. A debt is kept
and paid off first, as today. D keeps `countedEntries`' rule: `starter` is not counted when a `legacy:` source is
present (C1).

### Receipts (B)

| Receipt | Id |
|---|---|
| A finished match, including its streak bonus (C8) | `match:<id>` (the existing match ids) |
| The first win of the day | `first-win:<day>` |
| A Job Board contract, a punch card, a Story grant, a Ladder run, a weekly boss | their existing receipt ids |
| A Supply Cabinet purchase (the item is an earning) | `purchase:<receipt id>` |

- **Named once-per-career grants are not receipts (C1).** `claimLevels`, `claimSeries`, bonuses, `starter` and curve
  back pay keep booking to their own D sources, exactly as main does. Their keys are identities, so two copies
  merge them to one by the per-source max. They never enter B, so they can't be paid in both.
- **Zero-amount filings are stored live, as `h:day:0-0-0`, never bare (C7).** A Merit-only receipt is one of these.
  A bare hash is never written by schema 5 (section 3 says what bare means).
- The streak bonus (every third consecutive win, `payroll.mjs`) stays inside its match's receipt, so each streak
  pays with the match that earned it (C8). There is no `streak:<n>` receipt.

## 3. The `paidIds` record and merging B

Three entry forms, all in the one existing record, with `.` still separating entries and never used inside one (C11):

| Form | Meaning | Counts in |
|---|---|---|
| `h` (legacy bare) | Paid before schema 5, or by an old build | D (that build's device source); treated as day 0 |
| `h:day:t-s-f` (live) | Filed under schema 5, inside the window | B |
| `h~day~t-s-f` (tombstone) | Filed under schema 5, then folded | C |

`RECORD`, `readPaidIds`, `writePaidIds` and `normalizeState` (`career.ts`, where `paidIds` is rewritten) change in the
same commit. An old-format record (bare hashes only) still reads (C11).

**Merging one hash:**
- **A tombstone beats a live entry.** Its amount is already in C.
- **A legacy bare hash beats a live entry.** Its amount is in an old build's D source. This includes a hash an old
  build filed during the rollout.
- **Legacy bare against tombstone (C4).** Suppose the copy holding the bare hash has no `walletLedger` flag (an old
  build filed it), and the other copy folded the same receipt. Then the amount is in both that old build's D source
  and C. The tombstone's amount goes into `doubles` (X) and is subtracted, and the tombstone is kept. A
  pre-migration bare hash never meets a tombstone of itself, because schema 5 refuses to pay an id that is already
  paid.
- **Live against live:** `day` is the earlier day. The amounts are one whole filing: the greatest (t, s, f) in
  lexicographic order. They are never a per-currency max, so the merge never pays a mix of two filings. A paying
  filing beats a zero filing of the same id (C7).
- **Tombstone against tombstone:** the same rule, with the earlier day and the greater whole filing.
- **A live entry that the other copy lacks** is dropped (an under-count) when its day is earlier than the other
  copy's `foldedThrough`. The other copy may have folded that entry and later evicted its tombstone, so keeping it
  could count it twice (C3).

**The cap (C3).** Past `PAID_ID_CAP` (8192) the record evicts by (day, hash) ascending, and removes only tombstones and
legacy bare hashes (day 0 first). It never removes a live entry. Eviction depends only on the merged set, so both
merge orders produce the identical record. An evicted tombstone's receipt is older than its copy's `foldedThrough`,
so a live copy of it filed on its own day is dropped by the rule above. Under v2, a stale copy merged at the cap
could keep the wrong half of the record. That can't happen here.

**Residual (documented in code):** the same id filed again on another copy on a day later than that cutoff, after
more than 8,192 newer filings evicted the tombstone, would count twice. Receipt ids are per match, per day or per
event, so this needs an event id refiled about four months late at a heavy 50 filings a day. The cap test pins the
margin.

## 4. Folding B into C (the window)

- **Cutoff (C5):** `min(latestDay, uploadedThrough) − 21` days. `uploadedThrough` is the `latestDay` this copy held
  at its last successful cloud upload. The app passes it into `settle` as a parameter, so the engine stays pure and
  never reads a clock. On a device that is not signed in to cloud sync, it is the copy's own `latestDay`.
  - A fast clock elsewhere can raise `latestDay` through a merge, but a copy folds only up to what it has already
    uploaded. Entries neither copy has uploaded stay live until both are counted.
- **What folds:** every live entry with `day <` the cutoff becomes a tombstone with the same day and amount, and its
  amount is added to C. `foldedThrough` becomes the cutoff.
- **Merging C:** per-currency max, and `foldedThrough` by max. Each copy's C sums entries that are tombstones in the
  merged record, so they can't count again. The max of two sums is at most the sum of their union. So C under-counts
  only when two copies folded different entries, which needs copies more than 21 days apart.
- **The stale tablet that settles at load** folds only its own live entries, up to its own upload watermark. Entries
  it never saw stay live in the merge.
- Fold-inside-merge is associative and commutative for copies less than 21 days apart. Beyond that it can
  under-count, and the property test checks it never over-counts.

## 5. Ticket Stubs

- `tickets += floor(netStubs / rate)` and `stubs = netStubs mod rate`, recomputed at read.
- `netStubs` = the stubs in B, C and X (X subtracted), plus D's net stubs (which already include every past
  exchange), minus non-exchange stub spends (none enabled).
- **The rate is fixed for schema 5 (C6).** A data test pins `exchangeRate`. Changing it needs per-rate stub buckets
  and a design of its own. There is no rate in C.
- Every copy computes exchanges from the same merged inputs, so the same stubs can't be exchanged twice (SP-2, #158).
  Legacy leftover stubs join the count.

## 6. Spends

- **E, keyed by content (C2).** A `packHistory` entry's key is `(serial, series, kind, sorted cards)`. The same key
  replaces `(serial, series)` in `mergeCareers`' union. When two entries share a key, the one with the smaller `at`
  wins (then the smaller full JSON). It never depends on which copy is local.
  - An entry counts in E if and only if it carries a frozen `cost`.
  - When the same key holds a cost-less entry (legacy, charged in D) and a costed one, the cost-less one wins, so the
    spend is charged once, in D.
  - Two identical seeded packs on two copies are one key and one charge (SP-1). Two copies at the same serial and
    series with different owned sets drew different cards, so they hold two keys, two charges and both packs' cards.
    A booster and a Foil draw at the same serial and series differ by `kind`, so both are charged.
  - There is no `keyedFromSerial`.
- **Shop buys are earnings** (`purchase:<id>` in B). The shop's Merit balance stays on the `purchases` list, merged
  by id.
- **D's device source rotates** at migration and on every backup restore, so one writer owns each source.
- **K.** `ticketsConvertedThrough` counts the tickets converted to Merit so far, merged by max. A ticket converted on
  two copies is converted once, and the ticket balance carries no debt. The Merit side can still be lost through the
  lifetime-pair max, as on main (C12).

## 7. Gold Stars (SP-3): a union merge for the Workshop record

**Decision:** keep the Workshop record (`paper-fu-forge-workshop-v1`) outside the career, and give it its own merge
(a `merge: "workshop"` record spec, the same opt-in as #166's `merge: "union"`).

- **Earned:** Gold Stars earned are re-derived from the career's levels and the upgrade data by design, and are not
  frozen (C12). Only `grants` and `spends` are records.
- **Merge (C10):**
  - `spends`: union by `(kind, target, option, at)`.
  - `returned`: a permanent set of `(key, at)` tombstones, merged by union. A spend whose key is in `returned` doesn't
    count, so a return made after a sync never brings the spend back. A re-buy after a return has a new `at`, so a
    new key, and it stands.
  - `grants`: union by `source`. When two copies hold the same source with different counts, the smaller count wins,
    in both orders.
  - `refinements`: they follow the surviving refinement spends. The carry order, `specialties` and `upgradesOn` come
    from the newer copy, where "newer" is the record stamp `mergeSaves` already keeps.
- **Over-spend is safe:** a union can hold more spends than Gold Stars. `settleSpends` lets unpaid spends sit out until
  enough is earned.
- **Mixed-build residual:** an old build's `cleanWorkshop` drops `returned`, so a copy written by an old build can
  bring back a returned spend. The player keeps an upgrade they returned; it never mints Gold Stars. This lasts as
  long as the old build does.

## 8. Migration 4 → 5 and the rollout

Once, on the way in, flagged `walletLedger: 5` (a persisted flag, not the schema field):

1. Run `foldCurveSources`.
2. Keep every D source as it is: the named grant sources, `starter`, `legacy:` and the device sources. `walletOf` is
   identical before and after.
3. Every existing `paidIds` hash stays legacy bare. B and C start empty, with `foldedThrough` set to day 0.
4. Rotate the device source.

`CAREER_SCHEMA` goes to 5, and `writeRecord` refuses to overwrite a newer stored schema.

**What the rollout closes:**
- A receipt filed by both an old tab and a schema-5 copy is paid once. Live: the legacy bare hash beats the live
  entry. Folded: X subtracts the double (C4).
- That holds with a gap over 21 days, which is ordinary, because an old build stops syncing ("outdated") once the
  cloud is schema 5.
- A pack opened by an old tab is a cost-less entry, so it is charged once, in D (C2).
- A named grant filed on both builds is one D source (C1).

**Residuals (C12), each bounded to the rollout and each never minting:**
- An old build's `retrySave` overwrite (`career.ts`) can write a schema-4 record over a schema-5 one on that device.
  The next schema-5 load migrates it again and merges the cloud copy, so nothing is minted or dropped (tested).
- First-win double: an old build pays first-win inside a match, and schema 5 pays `first-win:<day>`. If both
  builds file the same day's first win, it pays twice, which is the same as main today. It is bounded to the
  rollout.

## 9. Tests the build PR must carry

**From #178 and #205:** the six RS-1 doors, SP-1, SP-2 and SP-3 become real tests.

**B and the record**
- The same hash with different filings merges to one whole filing, in both orders.
- A zero filing and a paying filing of the same id keep the paying one.
- Encoding: `readPaidIds` and `normalizeState` round-trip a record that mixes live entries, tombstones and legacy bare
  hashes. An old-format record still reads.
- Cap: a stale copy merged at `PAID_ID_CAP`, in both orders, gives an identical record. It never evicts a live entry
  and never re-counts a folded one; the balance is at most the single-device total.

**Folding**
- Folded on X on day 10 and live on Y on day 12 counts once.
- Equal cutoffs with different C commute.
- A stale copy that folds later never erases live entries it didn't see.
- A merge right after the migration.
- Folding is pure: no `Date`, and the upload watermark is a parameter.
- Fast clock: one copy raises `latestDay`, two copies with unsynced entries pull it, and after their uploads both
  entries are counted (C5).

**Migration and rollout**
- `walletOf` is identical across the migration for a rev-1 career at 8,000 Merit, a pre-ledger Level 10 save spent to
  0, a pre-ledger wallet of 5 (the starter grant not doubled), past stub exchanges and `curve:<rev>` sources.
- A schema-4 copy and a schema-5 copy both file `c`, and it is paid once. A schema-4 tab writing after the migration
  adds no double.
- Rollout with a gap over 21 days: a schema-5 copy folds `c`, a stale schema-4 copy files `c`, and the merge pays `c`
  once.
- Re-migrating a schema-5 copy that an old tab's `retrySave` overwrote neither mints nor drops cloud entries.

**Named grants (C1)**
- A schema-4 Level-N milestone merged with a schema-5 Level-N claim pays once.
- A fresh schema-5 device signing in to a legacy cloud career gets no second starter.
- A curve back pay on a stale copy is not doubled.

**Spends (C2)**
- Two copies at the same (serial, series) with different owned sets: two charges and both packs' cards.
- A booster and a Foil draw at the same serial and series: both charged.
- Two identical seeded packs: one charge.
- A cost-less legacy entry and a costed entry with the same key: charged once.
- A schema-4 pack spend during the rollout is not counted twice.
- Every case holds in both merge orders.

**Stubs (C6)**
- #158's cases, plus copies with differing counts.
- A data test pins `exchangeRate`.
- Legacy leftovers join the count.
- Earn 2, spend 1 (a synthetic non-exchange stub spend), earn 1: no exchange.

**Pay rules**
- A retune changes no past balance.
- First-win pays once across devices.
- Two separate 3-win streaks each pay (C8).
- A shop ticket survives a reload and a merge, once.
- A conversion leaves no ticket debt.

**Workshop (C10)**
- A return after a sync doesn't bring the spend back.
- A re-buy after a return is kept.
- Grants with the same source and different counts merge the same in both orders.

**D**
- A backup restore and a spend are both counted.
- A legacy source and a new source never collapse into one.

**Property test** over random filings, spends, folds, uploads and merges on 2 or 3 devices:
- gaps under 21 days reach the single-device total exactly, including associativity for 3 devices;
- fast-clock and cap-pressure modes stay at most the single-device total;
- every mode is idempotent and commutative.

**Other**
- A save code round trip keeps B, C (`foldedThrough` too), D, E's costs, X, `ticketsConvertedThrough` and the flag.
- A perf budget for a full sync cycle (about 5 merges) on a heavy fixture: 8,192 hashes, of which 1,050 are live and
  the rest tombstones carrying a day and amount, plus 2,000 pack entries. The proposed budget is 50 ms total in this
  container.

## 10. Size

- A live entry is about 17 bytes: about 18 KB at a heavy 50 receipts a day for 21 days, about 5 KB at 15 a day.
- A tombstone now carries its day and amount (C3, C4), at about 17 bytes, against 7 bytes for a bare hash. A full
  record at the cap is about 140 KB in the worst case, against about 58 KB today.
  - Legacy bare hashes are evicted first, so the record reaches this size only after about 8,000 schema-5 filings.
  - If the record runs heavy, a later change can drop a zero-amount tombstone's amounts (`h~day`).
- X holds only rollout doubles: a handful.
- C is 4 numbers and K is 1. D is one entry per named grant (as today), plus one per legacy or rotated device source.
- E adds a `cost` to each new `packHistory` entry. `packHistory` already grows with every pack.

## 11. Out of scope

- **Lost & Found (C9)** stays `enabled: false`. It needs its own design: a per-day `{ day: catalogId }` map, merged by
  the lowest hash, with ownership derived from that map rather than from `opened`. Its stub cost would then be a
  non-exchange stub spend in section 5.
- **A stub rate change (C6)** needs per-rate buckets.
- **The window length** stays at 21 days.

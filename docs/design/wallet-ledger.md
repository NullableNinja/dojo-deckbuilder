# Wallet ledger v4: frozen receipts that can only under-count (design, December 2026)

Status: **v4, for the lead's check of B1–B5 and M1–M3.** v3 was re-checked: C1, C6, C7, C8 and C9 are closed; four
mint paths remained. v4 applies the lead's simplification and B2–B5, M1–M3 and the minor fixes, each marked where it
lands. Do not build until the lead confirms them. Supersedes #158 (closed), v2 and v3.

Owner rules that bind it: saves can break and no effort goes into save migration, but nothing may mint; seeded and
deterministic (no `Date` in the engine); one reward door.

## 1. Principles

1. **Every receipt earning is frozen when it is filed.** Named once-per-career grants keep their own identity-keyed
   sources.
2. **Every merge is per entry, commutative and idempotent,** with fixed tie-breaks. A merge never keeps "local first"
   and never mixes two filings.
3. **Anything a merge can't know becomes an under-count, and is named as a residual (section 9).** v4 trades
   rollout exactness for rules that can only under-count (the lead's simplification).
4. **A spend that consumes a specific thing is keyed by the content it consumed** (SP-1).

## 2. The parts

| Part | Holds | Stored as | Merge |
|---|---|---|---|
| **B. Live receipts** | Each receipt's tickets, stubs and Foil Sheets, frozen at filing, inside the window | In `paidIds`: `h:d:t-s-f` | Per hash: per-currency minimum, earliest day (B3) |
| **T. Tombstones** | B entries older than the window | In `paidIds`: `h~d~t-s-f`, or `h~d` for a zero filing | The same per-hash rule; a tombstone beats a live entry |
| **S. Seen hashes** | Every receipt id paid before schema 5 | In `paidIds`: bare `h`, with no amount | Union. Never counted, never evicted |
| **C. Folded total** | Derived, not stored: the tombstones in the merged record plus `evictedBase` (B2) | `evictedBase {t, s, f}` and `evictedThrough` (a day) | `evictedThrough` by max; `evictedBase` is one copy's whole vector (section 4) |
| **D. Identity-keyed sources** | `opening:<careerId>` (the whole pre-v5 wallet) and the named once-per-career grants (`milestone:<key>`, `bonus:<n>`, `series:<id>`, `starter`, `curve-backpay:<profile>`) | `{ earned, spent }` per source, as today | Larger total per source per side, sources summed |
| **E. Keyed spends** | Packs opened and Foil draws that carry a frozen `cost` | `packHistory` entries, keyed by content | Union by key, fixed tie-break |
| **K. Conversions** | Booster Tickets turned into Merit once nothing is left to collect | `ticketsConvertedThrough` | Max |

**Balance** of a currency = B + C + D.earned − D.spent − E − (tickets only) K, never below zero (a debt is kept and
paid off first). `starter` is not counted when an `opening:` source is present, the rule `countedEntries` applies to
`legacy:` today.

There are no device sources in schema 5: every earning is a receipt or a named grant, and every spend is keyed or a
conversion. So there is no source rotation, no `walletLedger` flag and no doubles set (the lead's simplification).

### Receipts (B)

| Receipt | Id |
|---|---|
| A finished match, including its streak bonus | `match:<id>` (the existing match ids; the Daily Bout shares one per day) |
| The first win of the day | `first-win:<day>` |
| A Job Board contract, a punch card, a Story grant, a Ladder run, a weekly boss | their existing receipt ids |
| Once-per-career receipt ids (`pay-grade:<f>:<g>`, `orientation-welcome`, directed-ladder floor and first-pass ids) | their existing ids, which are also written to `claimedGrants` (B4) |
| A Supply Cabinet purchase (the item is an earning) | `purchase:<receipt id>` |

- Zero-amount filings are stored dated, never bare (C7).
- **B4.** Every once-per-career receipt id must also go into `claimedGrants`, which is never trimmed. The build checks
  every door that files one; a test lists them.

## 3. The `paidIds` record and the per-hash merge

**Grammar (C11).** The record is entries joined by `.`; nothing inside an entry uses `.`.

```
record    := entry ( "." entry )*
entry     := hash | hash ":" day ":" amounts | hash "~" day [ "~" amounts ]
hash      := [0-9a-z]{1,7}          the receipt id's 32-bit FNV-1a hash, base36 (as today)
day       := [0-9a-z]{1,3}          days since 1970-01-01, base36
amounts   := count "-" count "-" count      tickets, stubs, Foil Sheets
count     := [0-9a-z]{1,4}          base36
```

`h~d` is accepted from the first schema-5 build. These change in the same commit: `RECORD`, `readPaidIds`,
`writePaidIds`, `idWasPaid`, `withPaidIds`, `mergePaidIds`, the receipt hashing at filing in `career.ts`,
`normalizeState` and the save code's `pi`. The record is parsed once per merge. An old-format record (bare hashes
only) still reads, as seen hashes.

**Merging, applied in this order:**
1. **Seen beats dated.** A dated entry (live or tombstone) whose hash is in the merged seen set is dropped. Under the
   lead's simplification that amount is inside `opening:` (section 7).
2. **An evicted once-per-career id beats a dated entry (B4).** A dated entry on one copy is dropped when the other
   copy holds its id in `claimedGrants` but holds no dated entry for it. Filing always writes a dated entry, so that
   copy evicted its entry, and the amount is in its `evictedBase`.
3. **An evicted day beats a dated entry (M1).** A dated entry is dropped when its day is at or before the
   `evictedThrough` of the copy whose `evictedBase` the merge keeps (section 4), and that copy lacks it. The entry may
   be inside that copy's `evictedBase`.
4. **One entry per hash (B3).** If either copy folded it, the result is a tombstone. The day is the earliest. Each
   currency takes the **minimum** over the copies' filings, so the result never exceeds any filing. The same id
   filed on two copies before a sync pays the per-currency minimum, and a zero filing wins: that is an under-count
   (section 9). A single device refuses the second filing of a match id, so a shared Daily Bout id can never pay the
   larger of two filings through a merge.

**The cap.** Seen hashes are fixed at migration (at most 8,192) and are never evicted. Dated entries are capped at
`PAID_ID_CAP` (8,192). Past it, the copy evicts tombstones by (day, hash) ascending, adds each one's amount to its
`evictedBase`, and raises `evictedThrough` to the day of the last one evicted. A live entry is never evicted.

## 4. The folded total (C), derived (B2)

- **C = the sum of the tombstone amounts in the merged record + `evictedBase`.** Nothing is maxed per currency.
- **Merging `evictedBase`:** the merge keeps one copy's whole vector, the one from the copy with the greater
  `evictedThrough`. On a tie it keeps the smaller vector in lexicographic order. It never takes a per-currency max,
  so it never mixes two copies' evictions. `evictedThrough` merges by max.
- **Why it can't over-count:** every entry inside the kept `evictedBase` has a day at or before its copy's
  `evictedThrough` and is absent from that copy, so rule 3 drops any other copy's dated entry for it. Every tombstone
  counts once, as one entry per hash. The other copy's discarded `evictedBase` can only under-count.
- **Fold cutoff:** `latestDay − 21` on every copy. There is no upload watermark (B2 replaces it). A live entry before
  the cutoff becomes a tombstone with the same day and amount, which doesn't change C plus B. So a fast clock that
  folds early changes nothing. A fast clock at the cap can evict early (a residual).
- **Example:** two copies fold different filings of one id. Rule 4 keeps one tombstone holding the per-currency
  minimum, so the merge never takes tickets from one filing and stubs from the other.

## 5. Ticket Stubs

- `tickets += floor(netStubs / rate)` and `stubs = netStubs mod rate`, recomputed at read.
- `netStubs` = the stubs in B and C, plus D's net stubs (which hold every pre-v5 exchange), minus non-exchange stub
  spends (none enabled).
- **The rate is fixed for schema 5 (C6).** A test asserts the rate `settle` resolves. Under schema 5, `settle`'s
  stub-exchange step stops booking to D.

## 6. Spends and conversions

- **E, keyed by content (C2).** A `packHistory` entry's key is `(serial, series, kind, sorted cards)`, and it replaces
  `(serial, series)` in `mergeCareers`' union.
  - When two entries share a key, the smaller `at` wins (`at: null` sorts first), then the smaller full JSON.
  - An entry counts in E only if it carries a frozen `cost`, written as `{ currency: n }`. A cost-less entry with the
    same key wins over a costed one: its spend is already inside `opening:`.
- **Shop buys are earnings** (`purchase:<id>` in B). The shop's Merit balance stays on `purchases`, merged by id.
- **K:** `ticketsConvertedThrough`, merged by max. The ticket balance carries no debt. The Merit side can still be lost
  through the lifetime-pair max, as on main.

## 7. Migration to schema 5 (the lead's simplification)

Once, on the way in:
1. Run `foldCurveSources`.
2. The whole pre-v5 wallet becomes **one D source, `opening:<careerId>`**, with every pre-v5 source summed into it per
   side. Two copies that migrate on their own merge `opening:` by max per side, like today's `legacy:` sources. The
   named grant sources start fresh under their own identities for any grant filed after the migration.
3. Every pre-v5 `paidIds` hash becomes a seen hash. B and the tombstones start empty, `evictedBase` is zero and
   `evictedThrough` is day 0.

`CAREER_SCHEMA` goes to 5, and `writeRecord` refuses to overwrite a newer stored schema. An old build can't sync once
the cloud is on schema 5 (cloud sync reports "outdated").

## 8. The save code (B5)

`exportCode` and `parseCode` change in the same commit:
- The code carries `packHistory` as `ph`, each entry `(serial, series, kind, cards, cost, at)`.
- It also carries `evictedBase`, `evictedThrough`, `ticketsConvertedThrough`, and `paidIds` in the new grammar
  (`pi`).
- `parseCode` passes all of these through.
- **Sized against `LIMITS.codeChars` (1,000,000 characters, `career-codec.ts`):** `paidIds` at the cap is about
  210 KB worst case (section 11). At about 60 bytes an entry, `ph` is about 120 KB for 2,000 packs. Both together sit
  well inside the limit, and the veteran fixture measures it.
- Without `ph`, a restored career would hold E = 0, so this is required, not optional.

## 9. Residuals (every one an under-count, none can mint)

- **Rollout:**
  - An id filed on a new build after an old copy had already filed it pays once, inside the opening balance.
  - A stale old-build copy's filings that never synced are lost: it can't sync against a schema-5 cloud.
  - An old build's `retrySave` (`career.ts`) can write over schema-5 filings that were never uploaded, on that device.
  - First-win: an old build pays first-win inside a match, and schema 5 pays `first-win:<day>`. If both file the
    same day's first win, it pays twice. That equals main today and is bounded to the rollout.
- **The same id on two copies before a sync** (match, day and week ids) pays the per-currency minimum, and a zero
  filing wins (B3). Once-per-career ids are covered exactly by B4.
- **Streak fork:** two copies that each extend a streak before syncing can each pay a streak bonus. That equals main.
- **Guest bring:** two careers that share an id collapse it to one entry when a guest's career is brought in.
- **Cap:**
  - A copy far ahead on `evictedThrough` drops the other copy's old dated entries that it lacks.
  - A fast-clock copy at the cap can evict early.
  - The discarded `evictedBase` of a tied copy under-counts.
- **Workshop:** an old build replaces the whole Workshop record by stamp and drops `returnedSpends`.

## 10. Gold Stars (SP-3): a merge for the Workshop record

The Workshop record (`paper-fu-forge-workshop-v1`) stays outside the career and gets a `merge: "workshop"` record
spec. Gold Stars earned are re-derived from the career's levels and the upgrade data by design.

- `spends`: union by `(kind, target, option, at)`.
- **M2. A spend charges only when it is the earliest-`at` standing, unreturned spend for its (kind, target, option).**
  `settleSpends` changes to match, because `trackLevel` already counts a set. The same level bought on two copies is
  charged once.
- `returnedSpends` (renamed from `returned`): permanent `(key, at)` tombstones, merged by union. A returned spend and
  its tombstone are kept or dropped together under `MAX_ENTRIES`. A re-buy after a return has a new `at` and stands.
- `grants`: union by `source`. One source with two filings keeps one whole filing by a total order: the smaller
  `count`, then `at` with null first, then `fighter`.
- `refinements` follow the surviving refinement spends. The carry order, `specialties` and `upgradesOn` come from the
  newer copy by the `mergeSaves` record stamp.
- Over-spend is safe: unpaid spends sit out until enough Gold Stars are earned.

## 11. Size and performance

- A dated entry is about 17 to 18 bytes with a base36 day. At the cap that is about 143 to 151 KB, plus at most about
  61 KB of seen hashes: about 210 KB worst case.
- The veteran fixture (paidIds at the cap, a long `packHistory`) is about 435 to 500 KB, inside the 1,000,000-byte
  cloud row cap.
- **Performance:** the budget is a baseline measured on main at the cap (about 150 ms per merge). The new merge must
  not be slower than that baseline on the same fixture, with `paidIds` parsed once per merge.

## 12. Tests the build PR must carry

**From #178 and #205:** the six RS-1 doors, SP-1, SP-2 and SP-3 become real tests.

**The record**
- The same hash with two different filings gives the per-currency minimum and the earliest day, in both orders.
  A zero filing and a paying filing of the same id keep the zero filing (B3; this flips v3's C7 test).
- Seen beats dated.
- An evicted once-per-career id (pay-grade) on one copy and a live filing of it on the other pays once (B4).
- The encoding round-trips through `readPaidIds`, `normalizeState` and the save code. The record mixes live entries,
  tombstones, `h~d` and seen hashes. An old-format record still reads.
- The cap: 0–19,999 on one copy against a tablet at 0–10,999, in both orders. The records are identical, no live entry
  is evicted, and the balance is at most the single-device total. The veteran fixture carries `paidIds` at the cap.

**Folding and eviction**
- Folded on X on day 10 and live on Y on day 12 counts once.
- Two copies that fold different filings of one id never mix them (B2).
- A fast-clock copy folds early and the balance doesn't move.
- A tablet offline for 30 days that comes back with filings it never uploaded keeps them, unless the other copy
  evicted past their day (M1).
- Folding is pure (no `Date`).

**Migration and rollout**
- An old-build copy loads on the new build, migrates, writes and syncs, and pays once.
- A stale old-build copy merges and pays at most once.
- `walletOf` is identical across the migration for the fixtures on `feat/wallet-ledger`:
  - a revision-1 career at 8,000 Merit;
  - a pre-ledger Level 10 save spent to 0;
  - a pre-ledger wallet of 5, whose starter is not doubled;
  - past stub exchanges;
  - `curve:<rev>` sources.
- `retrySave`: the test at `career.ts`'s retry path asserts that an overwrite under-counts and never mints.

**Named grants**
- A schema-4 Level-N milestone merged with a schema-5 Level-N claim pays once.
- A fresh schema-5 device on a legacy cloud career gets no second starter.

**Spends**
- Two copies at the same (serial, series) with different owned sets: two charges and both packs' cards.
- A booster and a Foil draw at the same serial and series: both charged.
- Two identical seeded packs: one charge.
- A cost-less entry and a costed entry with the same key: charged once.
- `at: null` sorts first.
- Every case holds in both merge orders.

**Save code**
- Export, then import into a blank career: `walletOf` is equal, and so are E, `evictedBase`, `evictedThrough` and K
  (B5).
- The veteran fixture's code fits `LIMITS.codeChars`.

**Stubs**
- #158's cases, plus copies with differing counts.
- The rate `settle` resolves is pinned.
- Earn 2, spend 1 (a synthetic non-exchange stub spend), earn 1: no exchange.
- Under schema 5, `settle` books no exchange to D.

**Pay rules**
- A retune changes no past balance.
- First-win pays once across devices.
- Two separate 3-win streaks each pay.
- A shop ticket survives a reload and a merge, once.
- A conversion leaves no ticket debt.

**Workshop**
- The same level bought on two copies is charged once, in both orders (M2).
- A return after a sync doesn't bring the spend back.
- A re-buy after a return is kept.
- Grants with the same source and different counts merge the same in both orders.

**Property test** (`tests/fixtures/device-fleet.mjs`): the single-device total is every distinct receipt id filed
once, at the amount of its first filing. Over random filings, spends, folds and merges on 2 or 3 devices:
- with no shared ids and gaps under 21 days, the result is exact, including associativity for 3 devices;
- with shared ids, a fast clock, cap pressure or 30-day gaps, it is at most the single-device total;
- every mode is idempotent and commutative.

**Performance:** a full sync cycle (about 5 merges) on the veteran fixture is no slower than main's measured baseline
at the cap.

## 13. Out of scope

- **Lost & Found** stays `enabled: false`. Its future design is a per-day `{ day: catalogId }` map, merged by the
  lowest hash, with ownership derived from that map. The build points `packs.json`'s lost-and-found summary at that
  design.
- **A stub rate change** needs per-rate buckets.

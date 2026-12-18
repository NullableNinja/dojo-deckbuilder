# Wallet ledger v5: frozen receipts, with bounded rollout residuals (design, December 2026)

Status: **v5, for the lead's check of the three v4 blocking changes (V5-1 to V5-3).** The v4 re-check found that a
summed opening source is written by more than one copy, so it can over-count. v5 deletes it and freezes every pre-v5
source under its own key (V5-1). It stops all wallet booking under schema 5 (V5-2), and names the remaining
over-counts with their bounds instead of claiming none (V5-3). The lane calls from the re-check are applied in place.
Do not build until the lead confirms. Supersedes #158 (closed) and v2 to v4.

**v5.1** (the lead's call on the cap residual for ids with no day): evicted tombstones are recorded in a fixed-size
Bloom filter (section 3). It replaces v5's proposal of a 32K seen set, which would not fit the 1,000,000-byte save
limit.

Owner rules that bind it: saves can break and no effort goes into save migration, but nothing may mint; seeded and
deterministic (no `Date` in the engine); one reward door.

## 1. Principles

1. **Every receipt earning is frozen when it is filed.** Named once-per-career grants keep their own identity-keyed
   sources.
2. **Every merge is per entry, commutative and idempotent,** with fixed tie-breaks. A merge never keeps "local first"
   and never mixes two filings.
3. **Anything a merge can't know becomes an under-count, and is named as a residual (section 9).** The exceptions are
   two over-counts, each bounded to at most one extra filing per id, possible only during the rollout, and never more
   than main pays today. Section 9 names both, and the owner is asked to sign them off (V5-3).
4. **A spend that consumes a specific thing is keyed by the content it consumed** (SP-1).

## 2. The parts

| Part | Holds | Stored as | Merge |
|---|---|---|---|
| **B. Live receipts** | Each receipt's tickets, stubs and Foil Sheets, frozen at filing, inside the window | In `paidIds`: `h:d:t-s-f` | Per hash: per-currency minimum, earliest day (B3) |
| **T. Tombstones** | B entries older than the window | In `paidIds`: `h~d~t-s-f`, or `h~d` for a zero filing | The same per-hash rule; the result is a tombstone if either copy folded it |
| **S. Seen hashes** | Every receipt id paid before schema 5 | In `paidIds`: bare `h`, with no amount | Union. Never counted, never evicted |
| **C. Folded total** | Derived, not stored: the tombstones in the merged record plus `evictedBase` (B2) | `evictedBase {t, s, f}` and `evictedThrough` (a day) | `evictedThrough` by max; `evictedBase` is one copy's whole vector (section 4) |
| **D. Frozen and named sources** | Every pre-v5 source under its own key (`device:`, `profile:`, `legacy:`, `starter`, `milestone:`, `series:`, `bonus:`, `curve-backpay:`), never booked again (V5-1); named once-per-career grants filed under schema 5, under their own keys with explicit amounts | `{ earned, spent }` per source, as today | Larger total per source per side, sources summed, as on main |
| **E. Keyed spends** | Packs opened and Foil draws that carry a frozen `cost` | `packHistory` entries, keyed by content | Union by key, fixed tie-break |
| **K. Conversions** | Booster Tickets turned into Merit once nothing is left to collect | `ticketsConvertedThrough` | Max |

**Balance** of a currency = B + C + D.earned − D.spent − E − (tickets only) K, never below zero (a debt is kept and
paid off first). `countedEntries` keeps main's rule: `starter` is not counted when a `legacy:` source is present.

**Under schema 5 the wallet is derived and never booked (V5-2).** Every earning is a receipt or a named grant, every
spend is keyed or a conversion, and the pre-v5 device and profile sources are frozen. So there is no source rotation,
no flag and no doubles set. Today several steps book "the wallet's difference" to the device's source. Under schema 5
that difference would be B + C − E − K booked again into a D source, which would count it twice. All of these change
in the same commit:
- `onThisDevice` (`career.ts`);
- `settle` and `claimLevels` (`career-schema.mjs`), whose milestone and stub-exchange steps book the difference;
- `claimSeries` and its bonus booking (`packs.mjs`);
- `ready()` inside `mergeCareers` (`migrations.mjs`), which calls `bookWallet`;
- `migrateCurve` (`migrations.mjs`).

Named grants and curve back pay book their explicit amounts to their own key, never a difference. A test checks that a
schema-5 filing, pack, level claim and merge add no `device:` or `profile:` source.

### Receipts (B)

| Receipt | Id |
|---|---|
| A finished match, including its streak bonus | `match:<id>` (the existing match ids; the Daily Bout shares one per day) |
| The first win of the day | `first-win:<day>` |
| A Job Board contract, a punch card, a Story grant, a Ladder run, a weekly boss | their existing receipt ids |
| Once-per-career receipt ids (`pay-grade:<f>:<g>`, `orientation-welcome`, directed-ladder floor and first-pass ids) | their existing ids, which are also written to `claimedGrants` (B4) |
| A Supply Cabinet purchase (the item is an earning) | `purchase:<receipt id>` |

- Zero-amount filings are stored dated, never bare (C7). The writer emits `h~d` for a zero tombstone.
- **Canonical day (V5-3c).** An entry's day is the id's own day, never the day it was filed:
  - a day id (`contract:<day>:…`, `first-win:<day>`, the Daily Bout's id) uses that UTC day;
  - a weekly id (the Quarterly Review week) uses the week's start;
  - an id with no day of its own (`mode:seed:fighters` match ids, `purchase:`, `punch-card:<n>`, `away:<sheet>`,
    Story grants, once-per-career ids) uses the filing day. Its cap residual is closed by section 3's eviction rule.

  So two copies that file the same day or week id always agree on its day, whichever side of an eviction they file.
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
1. **Seen beats dated.** A dated entry (live or tombstone) whose hash is in the merged seen set is dropped. The amount
   is either inside a frozen pre-v5 source (paid before schema 5) or inside an `evictedBase` (evicted). Either way
   the drop can only under-count.
2. **A claimed but undated id beats a dated entry (B4, accepted as written).** A dated entry on one copy is dropped
   when any other copy holds its id in `claimedGrants` but holds no dated entry for it. When both copies hold it
   dated, rule 4's per-currency minimum applies instead.
   - A missing dated entry can mean three things: it was evicted, it was paid before schema 5, or it was lost in an
     earlier merge. Each case can only under-count.
   - The rule is not limited to the copy whose `evictedBase` is kept: limiting it can over-count.
   - **Named loss (a6):** an id lost in an earlier merge on one copy also drops the other copy's paying entry for it.
3. **An evicted day beats a dated entry (M1).** A dated entry is dropped when its canonical day is at or before the
   `evictedThrough` of the copy whose `evictedBase` the merge keeps (section 4), and that copy lacks it. The entry may
   be inside that copy's `evictedBase`. On a full tie (the same `evictedThrough` and the same vector) the rule is
   applied against both copies, so the merge stays commutative.
4. **One entry per hash (B3).** If either copy folded it, the result is a tombstone. The day is the earliest. Each
   currency takes the **minimum** over the copies' filings, so the result never exceeds any filing. The same id
   filed on two copies before a sync pays the per-currency minimum, and a zero filing wins: that is an under-count
   (section 9). A single device refuses the second filing of a match id, so a shared Daily Bout id can never pay the
   larger of two filings through a merge.

**The cap.** Dated entries are capped at `PAID_ID_CAP` (8,192). Past it, the copy evicts tombstones by (day, hash)
ascending. Each one's amount is added to its `evictedBase`, and `evictedThrough` rises to the day of the last one
evicted. A live entry is never evicted.

**The evicted filter (v5.1).** Each evicted tombstone's hash is added to a fixed-size Bloom filter,
`evictedFilter`. That closes the cap residual for every id kind, including ids with no day of their own, which a
canonical day can't fix.
- **Size:** a 64 KB bit array (m = 524,288 bits), stored base64 in the career: 87,384 characters, the same size
  forever.
- **Hashing:** k = 7 positions by double hashing, from the stored 32-bit hash alone. An evicted entry no longer has its
  receipt id, so the hashing can't use it.
  - `h1 = h`, and `h2 = fmix32(h) | 1`, where `fmix32` is the MurmurHash3 finalizer and the `| 1` keeps `h2` odd.
  - Position i is `(h1 + i·h2) mod m`, for i = 0 to 6.
- **Merge:** bitwise OR, which is commutative, associative and idempotent.
- **Use:** rule 1 (seen beats dated) and `idWasPaid` also consult it, and a hit blocks the dated entry or the
  re-filing.
- **False positives** only ever block a legitimate new filing, so they are an under-count and can never mint. With
  p = (1 − e^(−kn/m))^k:

  | Evicted ids (n) | False-positive rate | At a heavy 50 filings a day, beyond the 8,192 window |
  |---|---|---|
  | 8,192 | about 0.00001% (1.3 × 10⁻⁷) | about 5 months |
  | 16,384 | about 0.001% (1.1 × 10⁻⁵) | about 11 months |
  | 32,768 | about 0.07% (7.0 × 10⁻⁴) | about 1.8 years |
  | 65,536 | about 2.3% | about 3.6 years |

  Past about 32,768 evictions the rate climbs: a named under-count (section 9). A generation rotation, with two
  filters and the older one dropped, can be added later if real players reach it.
- **Schema 4:** a record without the field reads as an empty filter (all zeros), so reading schema 4 stays a no-op.

**Seen hashes** read from every pre-v5 record (a bare hash is seen, as the grammar says). They are never evicted by
the dated cap. After a guest's career is brought in, the seen set can reach about 16,000 hashes.

## 4. The folded total (C), derived (B2)

- **C = the sum of the tombstone amounts in the merged record + `evictedBase`.** Nothing is maxed per currency.
- **Merging `evictedBase`:** the merge keeps one copy's whole vector, the one from the copy with the greater
  `evictedThrough`. On a tie it keeps the smaller (tickets, stubs, Foil Sheets) vector in lexicographic order. It never takes a per-currency max,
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
    same key wins over a costed one: its spend is already inside a frozen pre-v5 source.
- **Shop buys are earnings** (`purchase:<id>` in B). The shop's Merit balance stays on `purchases`, merged by id.
- **K:** `ticketsConvertedThrough`, merged by max. The ticket balance carries no debt. The Merit side can still be lost
  through the lifetime-pair max, as on main.

## 7. Schema 5 on the way in: a read-time no-op (V5-1)

There is no migration step, no marker and nothing that runs once.
- Every pre-v5 source keeps its own key, is never booked again, and merges by per-source max as on main. Main's
  `starter`/`legacy:` rule stays.
- A pre-v5 `paidIds` record reads as seen hashes, because a bare hash in the grammar is a seen hash.
- B, the tombstones and `evictedBase` start empty, and `evictedThrough` starts at day 0. Each is simply absent until
  something is filed.
- `foldCurveSources` stays as main runs it.

So a schema-4 record from the cloud, a save code or a profile bundle reads as it is, however many times and on
however many devices. Nothing a copy writes under schema 5 can collide with a frozen key, so two copies that each
read the same schema-4 career merge exactly.

`CAREER_SCHEMA` goes to 5, and `writeRecord` refuses to overwrite a newer stored schema. When an old build meets a
schema-5 cloud it stops syncing ("outdated"), but its copy is not lost: when that device loads the new build,
`settleStored` reads the copy and it syncs.

## 8. The save code (B5)

`exportCode` and `parseCode` change in the same commit:
- The code carries `packHistory` as `ph`, each entry `(serial, series, kind, cards, cost, at)`.
- It also carries `evictedBase`, `evictedThrough`, `evictedFilter` (87,384 characters, fixed),
  `ticketsConvertedThrough`, and `paidIds` in the new grammar (`pi`).
- `parseCode` passes all of these through.
- **Sized against `LIMITS.codeChars` (1,000,000 characters, `career-codec.ts`):** `paidIds` at the cap is about
  210 KB worst case (section 11). `ph` holds at most about 543 entries (every series to completion plus every foil
  draw) at about 150 bytes each, about 80 KB. Its short keys are `s` (serial), `r` (series), `k` (kind), `c` (cards),
  `$` (cost) and `t` (at). Both together sit inside the limit, and the veteran fixture measures it.
- Without `ph`, a restored career would hold E = 0, so this is required, not optional.

## 9. Residuals

**Over-counts (V5-3).** Each is at most one extra filing per id, possible only during the rollout, and never more than
main pays today. The owner is asked to sign both off, and the property test bounds them.
- **(a) P-5:** a schema-5 copy evicted an id, and a stale old-build copy also filed it. The old build's filing sits in
  its frozen source, and the evicted copy's amount sits in its `evictedBase`.
- **(b) P-4:** a schema-5 filing, then an old-build filing of the same id. The old build pays it again into its device
  source, which a schema-5 copy can't see into.

**Closed:**
- **(c) the cap:** the same id filed on two copies, or filed again on one, on either side of an `evictedThrough`.
  For day and week ids, the canonical day makes both filings agree, so rule 3 treats them alike. For every id, the
  evicted filter blocks a filing of an evicted id (v5.1).

**Under-counts:**
- **Rollout:**
  - An old build's `retrySave` (`career.ts`) can write over schema-5 filings on that device that were never
    uploaded.
  - First-win: an old build pays first-win inside a match, and schema 5 pays `first-win:<day>`. If both file the same
    day's first win, it pays twice. That equals main today and is bounded to the rollout.
- **Shared ids:** the same match, day or week id filed on two copies before a sync pays the per-currency minimum, and
  a zero filing wins (B3).
- **Merges:**
  - A dated entry lost in an earlier merge also drops the other copy's paying entry for it (a6, rule 2).
  - Two copies that each extend a streak before syncing can each pay a streak bonus. That equals main.
- **Guest bring:**
  - Two careers that share an id collapse it to one entry when a guest's career is brought in.
  - At the cap, a guest bring can drop entries (P-11).
- **Cap:**
  - The evicted filter's false positives block a legitimate new filing at the rates in section 3. That is about 0.07%
    at 32,768 evicted ids, and it climbs past that.
  - A copy far ahead on `evictedThrough` drops the other copy's old dated entries that it lacks.
  - The discarded `evictedBase` of the lower-`evictedThrough` copy is lost, a guest's included (P-12, M3).
  - A fast-clock copy at the cap can evict early (P-14).
- **Old builds:** two old-build devices that open an identical seeded pack are charged twice, as on main.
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
- The evicted filter is a fixed 87,384 characters per career (v5.1).
- The veteran fixture (paidIds at the cap, a long `packHistory`) is about 435 to 500 KB before the filter, so about
  520 to 590 KB with it. That is inside the 1,000,000-byte cloud row cap (`CLOUD_SAVE_MAX_BYTES`, also checked by the
  server). A guest career in the same save adds its own filter; the build measures a save with both.
- **Performance:** the budget is a baseline measured on main at the cap (about 150 ms per merge). The new merge must
  not be slower than that baseline on the same fixture, with `paidIds` parsed once per merge.

## 12. Tests the build PR must carry

**From #178 and #205:** the six RS-1 doors, SP-1, SP-2 and SP-3 become real tests.

**The record**
- The same hash with two different filings gives the per-currency minimum and the earliest day, in both orders.
  A zero filing and a paying filing of the same id keep the zero filing (B3; this flips v3's C7 test).
- Seen beats dated.
- An evicted once-per-career id (pay-grade) on one copy and a live filing of it on the other pays once (B4).
- Rule 2 for contract and weekly ids. Every door that writes `claimedGrants` is listed and checked.
- The full tie (the same `evictedThrough` and the same vector) gives the same result in both orders.
- Canonical day: a day id and a week id filed on either side of an `evictedThrough` pay once (V5-3c).
- Seen hashes under cap pressure. The per-currency minimum ("rec-min") is pinned.
- The evicted filter:
  - a dayless id (a `mode:seed:fighters` match id, a purchase) filed again after its eviction is blocked, on the
    same copy and across a merge;
  - the OR merge is commutative, associative and idempotent;
  - the measured false-positive rate at 8,192, 16,384 and 32,768 random hashes matches the table within tolerance;
  - a schema-4 record reads as an empty filter;
  - a veteran save with a guest career fits `CLOUD_SAVE_MAX_BYTES`.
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

**Reading schema 4, and the rollout**
- An old-build copy loads on the new build, writes and syncs, and pays once.
- A stale old-build copy merges and pays at most once.
- Two copies that each read the same schema-4 career, then spend differently, merge exactly.
- A milestone claimed on schema 4 and again across the switch pays once.
- A code import keeps the local `profileId`.
- A schema-4 cloud row merged into a schema-5 copy.
- A schema-5 filing, pack, level claim and merge add no `device:` or `profile:` source (V5-2).
- `walletOf` is identical before and after the first schema-5 read for the fixtures on `feat/wallet-ledger`:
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
- The same level bought on two copies is charged once, in both orders (M2). So is a refinement. The earliest standing
  spend is the one charged after a return.
- A returned spend and its tombstone are kept or dropped as a pair under `MAX_ENTRIES`.
- A return after a sync doesn't bring the spend back.
- A re-buy after a return is kept.
- Grants with the same source and different counts merge the same in both orders.

**Property test** (`tests/fixtures/device-fleet.mjs`): the single-device total is every distinct receipt id filed
once, at the amount of its first filing. Over random filings, spends, folds and merges on 2 or 3 devices:
- with no shared ids and gaps under 21 days, the result is exact, including associativity for 3 devices;
- with shared ids, a fast clock, cap pressure or 30-day gaps, it is at most the single-device total;
- with staggered schema-4 copies, the over-count is at most one extra filing per id, and only for residuals (a) and
  (b);
- the cap residual (c) is exact for every id kind, with any under-count bounded by the filter's measured
  false-positive rate;
- a two-career guest bring;
- every mode is idempotent and commutative.

**Performance:** a full sync cycle (about 5 merges) on the veteran fixture is no slower than main's measured baseline
at the cap.

## 13. Out of scope

- **Lost & Found** stays `enabled: false`. Its future design is a per-day `{ day: catalogId }` map, merged by the
  lowest hash, with ownership derived from that map. The build points `packs.json`'s lost-and-found summary at that
  design.
- **A stub rate change** needs per-rate buckets.

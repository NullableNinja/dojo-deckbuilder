# Bug hunt, December 2026

The owner's Phase 3 bug lane: play every mode on Auto and by hand at phone size, read the error logs, check edge cases.
Every fix comes with a test that failed before it. This file is the running list: found, fixed, and not fixed with the
reason. Saves used were disposable local profiles only (a fresh guest and the Level 30 veteran from
`scripts/probes/perf-veteran-save.mjs`); no cloud account was touched.

## How it was hunted

- **Route sweep:** every public address (36 hashes, including old aliases, bad codes and a nonsense route) on a fresh
  and a Level 30 save, light and dark, at 390x844 and 1280x800: 288 loads. Result: no page errors, no console errors,
  no sideways scroll.
- **Engine sims:** `scripts/measure/simulate-modes.mjs 1500` across Standard Clash 2/3/4/6p, Tag Team 2p/3p and Dojo War
  (10,500 games), plus `simulate-modes.mjs 500 dojo-drama` (solo and co-op, 1,000 games): every game finished, no
  invariant failures, no exceptions. The few "simultaneous-knockout" endings were checked: both fighters reach 0 HP
  and the tiebreakers name the winner, as engine/game-base.mjs `checkWinner` documents. Balance note for G3, not a
  defect: in Tag Team 2p the first seat wins 805 of 1,500 (53.7%); every other setup is even.
- **Checks:** `ladder:check`, `story:check`, `content:check` pass; `shell:check` failed on the starting main (bug 1 below).
- **Offline:** a first visit with the service worker on (Home, Play, Cards, Rules, Today online), then offline
  reloads: only Home opened (bug 6). Unvisited pages say plainly that they are not available offline yet.
- **Probes:** `scripts/probes/route-smoke.mjs` failed on Home and Cards (bug 3); `play-phone-check.mjs` clean.
- **By hand at 390x844:** Quick Duel by hand, then Auto, reload mid-Auto (it resumed), Take over, back to Auto, Skip
  to result; reload on the result screen (paid once: one receipt, Merit unchanged). Fight a Friend pass and play.
  Pack Counter: open a pack and reload during the reveal (one ticket spent, five cards filed, once). Bad codes:
  `#duel/…`, `#replay/…`, `#save/…` each explain themselves and leave progress alone. Kata: open a problem.
  From a result: Watch it back, Back to the result, then Redo from round 5 on Auto to the end: no Merit, receipt or
  record change (a redo is practice). A rebuild under an open tab (a deploy mid-visit) lost the old page files; the
  lazy loader reloaded once and landed on the asked-for replay.

## Fixed

| # | Where | What was wrong | Fix | Test that failed first |
|---|---|---|---|---|
| 1 | `npm run shell:check` | Failed at every width: it expected Learn's tab to be `aria-current="page"` on `#fundamentals`. At Level 1 Learn stands in for the closed Cards tab, and The Fundamentals is a page inside it, so `"true"` is right (`barCurrent`, app/shell/site-navigation.ts). The check was stale, not the shell. | Found here; fixed on main first by #76 (same expectation, plus an at-most-one-current check), so this lane took main's version. | `npm run shell:check` (8 failures before, all clear after) |
| 2 | `npm run budget` | `#manual` was never measured on a phone: the Field Manual swaps its tab bar for a "Reference folder" select there, so clicking a hidden tab timed out. | Press a hidden tab the way the select turns the folder. | `npm run budget -- --routes manual` (timed out before; six tabs measured after) |
| 3 | `scripts/probes/route-smoke.mjs` | Home and Cards timed out on a phone in both themes: the compact Home's board is "Around the dojo" (no "Department Bulletin"), and the phone opens the Card Library in List view (rows, no tiles). | Found here; fixed on main first by e7eae04, which walks Home and Cards the way a phone shows them (and proves a no-results search fails), so this lane took main's version. | the probe itself (4 failures before, 0 after) |
| 4 | Collection › Unlocks | At Level 30 the tab said "Next at Level 30" and the panel "Next up: The Crash Test Dummy, Examiner at Level 30", forever: the four Examiners reserved at Level 30 have no card yet, so no level can clear them. | A fighter still being written is never "next"; the tab reads "More coming soon" and the panel says how many are being written (app/collection/next-unlock.ts). | tests/collection/next-unlock.test.mjs |
| 5 | Kata Problems mat (phone) | The player's strip read "Sensei Ducktape · You · You": Kata seats the player as "You", and the strip appended the seat name after "You". | The strip's line is one tested rule (app/mat/seat-label.ts) that never names "You" twice. | tests/mat/seat-label.test.mjs |
| 6 | Offline after a first visit | Go offline right after a first visit and reload a page you already opened (Play, Cards, Rules): "This file couldn't be loaded". Home and its shared modules load before the service worker controls the page, so they never pass through it, and later pages reuse them from memory, so nothing ever kept them. A second online visit hid the bug. | Once the worker is active, the page names the build files it already loaded and the worker keeps those on its own build list (public/sw.js `KEEP_LOADED`, app/shell/loaded-assets.ts). No reload, no `controllerchange` listener (an open game is never reloaded). | tests/shell/offline-first-visit.test.mjs runs the real worker in a sandbox; end to end, first visit then offline: Play, Cards and Rules failed before and open after |

## Fixed elsewhere

- `#case-files` opened Home instead of Boss Blitz's Cases tab: fixed on main by #79.
- Home's Orientation band offered "First day at the Department?" to a Level 30 save with no Orientation record:
  fixed on main by d8e3d68d (W1-06). `needsOrientation` also asks whether the career has filed any Merit or receipt,
  and Merit only grows, so a Level 30 career never qualifies. Checked on main at 390 and 1440 with a veteran save and no
  Orientation record: no band.
- Home's Card of the Day showed only 87 distinct cards and let Boss pieces in: fixed on main by Daily Bout v2
  (a8e0bf06). The day's card now comes from content/daily-bout-rotation.json: two seeded cycles of 511 distinct
  collectible cards (1,022 days), and the Boss Profile deck is not collectible. Existing tests pin the distinct
  cards; a new guard in tests/today/daily-challenge.test.mjs pins that no day deals a Boss Profile (it fails when one
  is put into the rotation).

## Not fixed

| Where | What | Why not here |
|---|---|---|
| Field Manual › Terms, 360px | 2.63 screens against a 2.5 budget (visible only now that bug 2 lets `#manual` be measured). | Mobile layout lane; sent to the lead. |
| Kata mat, phones | The problem banner's "Problems" button is clipped at the right edge at 390px, and the "You go first" card covers the commentary line ("The mat is re…"). | Mobile layout lane; sent to the lead. |

## Economy: nothing may mint (the lead's Petty Cash investigation)

Three paths minted Merit, Petty Cash or wallet items. All three are fixed together, each with a failing test first
(tests/career/economy-no-mint.test.mjs). The owner's live save may have been touched by any of them.

| # | Where | What was wrong | Fix |
|---|---|---|---|
| 7 | `migrateCurve` (engine/economy/migrations.mjs) | Moving a revision 1 career to the costlier revision 3 track raised its Merit to keep the share of the way, and never took that rise from Merit only: Level 14 went from 3,900 to 13,300 lifetime Merit (+9,400 Petty Cash), Level 30 from 22,000 to 104,775. It also paid the new track's Foil Sheets for levels already held, and every quarter milestone below the kept Merit: +13 tickets and +28 Foil Sheets at Level 14. | Lifetime Merit (Merit + Merit only) stays the same: the rise comes out of Merit only as far as it goes, and the level floor holds the level. No back pay; every level and quarter below the level held counts as claimed. The foil-order conversion (progress the career earned) is kept. |
| 8 | `normalizeState` (app/career/career.ts) | A career record missing `curveRevision` was read as revision 1, so a current career moved again on load: 6,250 Merit at Level 10 became 25,870 Merit at Level 18. | A missing revision reads as the current track (also in `migrateCurve` and the two mode-history checks). |
| 9 | `mergeCareers`, `claimLevels`, `claimSeries` | Each copy of a career booked level, quarter, series and bonus rewards under its own device's ledger source, so a merge added them: two copies that each reached Level 10 merged to 39 tickets and 40 Foil Sheets instead of 20 and 20. Merit and Merit only merged by separate maximums, which can exceed either copy (10,000/0 with 5,000/8,000 gave 18,000). | Each milestone's rewards go to that milestone's own ledger source (`milestone:level:10`, `milestone:10:25`, `milestone:series:<id>`, `milestone:bonus:<n>`; Level 1 stays the starter grant), so a merge counts each claimed milestone once. Merit and Merit only travel together from the copy with the larger lifetime total. |

Follow-up (Codex review on #123): a build from before this change and one after it, syncing one save, booked the same
milestone under the device source and under `milestone:*`, so the merge still paid it twice (39 tickets and 40 Foil
Sheets instead of 20 and 20). The career schema is now 4, so a schema-3 build's guard leaves a schema-4 career alone,
and a schema-3 career moves its milestone rewards to their own sources once on the way in (`migrateMilestoneLedger`):
a move out of its other sources, never an addition, marked by `milestoneLedger` so it runs once.

Equivalence digests: only `career-reducer` (state hash and code length) and `save-round-trip` (landed hash) moved,
because the ledger now has one source per claimed milestone. Every payroll, Merit, Merit only, wallet, level and
claimed list in those scripts is identical to main's (compared seed by seed before re-recording).

Second follow-up (the lead's independent review of #123):
- A save with no track revision that predates quarters (revision 1 era) would have been paid every quarter its Merit
  already passed (+8 tickets and +7 Foil Sheets at 3,900 Merit). A record with no revision now stays without one into
  the engine, which reads it as this track's and marks every milestone it already holds (by its Merit, its floor and
  the levels it claimed) as claimed, unpaid; the revision move uses the same marking (`claimHeldMilestones`).
- New direct tests for the bonus rewards after the last level and for series completion rewards (each fails when
  its booking goes back to the device source), and an engine-level test for a career with no revision.
- `previousRevisions[].backPay` is gone from content/packs.json and its schema; docs/progression.md says the move
  pays nothing.

### Follow-up, not fixed here (older than #123, the lead's call)
| Where | What | Why not here |
|---|---|---|
| Ticket Stub exchange on merge | Two devices that each merge the other's copy exchange the same Ticket Stubs twice (the exchange is booked to each device's own source). Reproduced by the lead; also on main before #123. | Logged as a follow-up by the lead's ruling; it needs its own design (the exchange is a device action, not a milestone). The design memo is below (SP-2). |

### Design memo for the lead: three merge findings (SP-2, RS-1, SP-1)

Three ways a merge of two copies of one career gets the wallet wrong, each still on main and each running as a `todo`
case. For each: the problem, the options and a recommendation, so they can be decided in one pass.

| Finding | Effect | How often |
|---|---|---|
| SP-2, the Ticket Stub exchange | **Mints** a ticket | Rare: two offline copies each complete a set from shared stubs |
| RS-1, a receipt filed on two copies | **Mints** tickets, stubs and Foil Sheets | Common: the same contract, punch card, week or grant filed on two devices, or a match finished after a sync |
| SP-1, the same pack opened on two copies | **Loses** a ticket (or a Foil Sheet) | Rare: two offline copies open the same series at the same serial |

All three come from one cause: the wallet books a *difference* to the filing device's own ledger source, and a merge
adds the device sources. The wallet-ledger design (branch `design/wallet-ledger`, v5.1, unmerged, last changed
Dec 18) replaces that with frozen receipts and derived balances and fixes all three, but it has no build date. Each
recommendation below is the smallest step that stops the harm now and that v5 absorbs: v5 freezes every pre-v5
source as it stands (its part D), so a new source family needs one line added to that list.

#### SP-2: the Ticket Stub exchange on a merge (fixed: option A, `fix/stub-exchange-once`)

**The problem, still on main.** `settle` (engine/economy/career-schema.mjs) swaps every full set of Ticket Stubs for a
Booster Ticket and books the swap (stubs spent, a ticket earned) to the device's own ledger source. A merge takes the
larger total per source and adds the sources. So when two copies each complete a set from stubs they share, both
swaps count: in SP-2's case four stubs end as two tickets and no stubs, where one ticket and one stub is right.
This **mints a ticket**; it doesn't only lose one. It needs two offline copies that each complete a set before they meet,
which is rare, but the economy rule is that nothing may mint. The case runs as `todo` SP-2 in
tests/career/spend-idempotency.test.mjs. A neighbour, not part of this question: the completed-collection
ticket-to-Merit conversion in the same loop is also booked per device. The wallet-ledger design covers it as K.

**What the fix must keep.**
- Stubs each copy earned on its own still exchange in full after the merge (6 stubs, 2 exchanges).
- One copy's own exchanges each count.
- A copy merged with itself adds nothing.
- The one reward door: the exchange stays inside `settle`.
- No branching on ids; the rate stays in canonical JSON (`earnRules.currencies[].exchangeRate`).

**The options.**

| | Option | What it takes | Strengths | Costs |
|---|---|---|---|---|
| A | **Numbered exchange sources** (#158 as written, branch `fix/stub-double-exchange`) | Each swap is booked to `stub-exchange:<n>`, n counted from the ledger. Copies that made the same nth swap merge it once (larger total per source). Stubs a merge leaves over are swapped on the next settle. Two engine files and one test file; no new save field. | Small. Already written and tested against all three guards; needs a merge of main. Same pattern as the per-milestone sources from #123. Wallet ledger v5 freezes every pre-v5 source as it stands, so v5 absorbs these keys with one line added to its list (D). | Correct only because swaps are fungible, so "the nth swap" is the same act on both copies. It keeps the swap a booked event, which v5 drops. One more source family in the ledger. |
| B | **Derived exchange, now** (wallet ledger v5 section 5 on its own) | The swap is never booked. The wallet's tickets are `booked tickets + floor(net stubs / rate)` and its stubs are `net stubs mod rate`, computed at read (`walletOfLedger`). `settle` stops writing the swap. | Right for any number of copies and any merge order; nothing to merge. It is v5's own rule, so nothing is thrown away. | It changes the wallet read that every spend, payroll report (`stubsExchanged`) and wallet view uses. Swaps already booked under device sources have to stay as they are (no mint: their stubs are already spent). The rate must stay fixed (v5's C6). Without v5's receipts it is half of v5's build, with its own review. |
| C | **Wait for wallet ledger v5** | Nothing now. SP-2 stays `todo`. | No interim code. | The mint stays open until v5 is built, and v5 (design branch `design/wallet-ledger`, v5.1, last changed Dec 18) has no build date. |
| D | A player-pressed exchange with a receipt id | A new button and copy, and a receipt per swap. | A swap filed once like any other receipt. | Changes play and needs owner copy. The automatic swap is a rules choice already made. Not recommended. |

**Recommendation for SP-2: A now, B as part of v5.** A closes the mint this week with code that is already written and
tested against the guards, at the cost of one source family that v5 freezes like the others. B is the right end
state, but on its own it reworks the wallet read before v5's receipts exist, which is the larger half of the risk
for a rare case. If you choose A, the PR is:
- #158's two engine changes and its test, merged with main;
- SP-2's `todo` dropped, so the case must pass;
- `stub-exchange:` added to the frozen-source list in docs/design/wallet-ledger.md (D);
- equivalence digests re-recorded only where the ledger keys move, each payroll compared seed by seed.

#### RS-1: a receipt's wallet items filed on two copies (fixed: option A, `fix/receipt-wallet-sources`)

**The problem.** A receipt's Merit merges correctly: Merit and Merit only travel as a pair from the copy with the
larger lifetime total. Its wallet items don't. The tickets, stubs and Foil Sheets are booked to the filing device's
source, so two devices that file the same receipt each book them, and a merge adds both. The six cases are in the
reward sweep table above (`fileResult`, `recordFieldTestRun`, `recordWeeklyBoss`, `recordContract`,
`recordPunchCard`, `grantRewards`); they run as `todo` RS-1 in tests/career/reward-idempotency.test.mjs. This is the
most frequent of the three: cloud sync makes "the same receipt on two devices" an ordinary event, not an edge case.

| | Option | What it takes | Strengths | Costs |
|---|---|---|---|---|
| A | **Book each receipt's wallet items to `receipt:<id>`** (the #123 milestone pattern) | Every filing path already carries a receipt id (`contract:<day>:<id>`, `punch-card:<n>`, the match id). The filing books its wallet difference to `receipt:<id>` instead of the device source. A merge takes the larger total per source, so a receipt filed twice counts once. | Small and local to the booking step. All six cases share one rule. v5's part D freezes these sources and its seen-hash list (S) keeps them from paying again. | The ledger grows by one source per filing that pays wallet items: about 83 bytes each. A heavy player (30 such filings a day) adds about 0.9 MB a year, against a 4 MB record limit, so it needs v5's eviction within a few years. Merit-only filings add nothing. |
| B | **Build v5's receipt parts now** (B live receipts, T tombstones, C folded total) | The design's sections 2 to 4: frozen per-receipt amounts in `paidIds` inside a window, folded into a total outside it. | The end state, with bounded size. | The largest change in the design, with its own review (the Bloom filter, residuals and schema 5). Not a bug-hunt-sized PR. |
| C | **Wait for v5** | Nothing now. | No interim code. | The most frequent mint of the three stays open. |

**Recommendation for RS-1: A now.** It is the one that mints most often, and A closes it with the pattern already used
for milestones. The growth is real but far from the limit, and v5 bounds it later. The PR:
- the booking change in the career reducer;
- the six `todo` cases dropped, so they must pass;
- a guard that a receipt seen once books once on a single device;
- `receipt:` added to v5's part D list;
- digests re-recorded only where ledger keys move, payrolls compared seed by seed.

#### SP-1: the same pack (or foil draw) opened on two copies

**The problem.** A pack is rolled from the career seed and the pack serial, so two offline copies that open the same
series at the same serial get the same cards. The merge keeps one pack: `packHistory` is keyed by serial and series.
But each copy's ticket (or Foil Sheet) was booked to its own device source, so the merge charges both. The player pays
twice for one pack. It never mints. It runs as `todo` SP-1 in tests/career/spend-idempotency.test.mjs. Different packs
opened on two copies are already right: each costs its own ticket.

| | Option | What it takes | Strengths | Costs |
|---|---|---|---|---|
| A | **Book each pack's cost to `pack:<serial>:<series>`** (foil draws the same way, keyed by their draw) | `openBooster` and `drawFoil` book their spend to the pack's own source. A merge takes the larger per source, so one pack charges once. | Small, the same pattern as RS-1's A. | One source per pack opened (packs are far fewer than filings). Spends made before the change stay on device sources; saves may break, and nothing mints. |
| B | **v5's keyed spends (part E)** | Each `packHistory` entry carries a frozen `cost`, and the balance subtracts the union's costs. | The end state; no ledger growth. | It moves spends off the ledger, which changes the wallet read (the same weight as SP-2's B). |
| C | **Wait for v5** | Nothing now. | No interim code. | A rare loss of one ticket stays possible. |

**Recommendation for SP-1: C, wait for v5.** It only loses, it is rare, and the player keeps the pack. If you'd rather
close it now, A is a small follow-up to RS-1's A, using the same booking helper.

#### In one line
SP-2: revive #158 (A). RS-1: per-receipt sources (A). SP-1: leave it for v5 (C). Each stays a `todo` until its PR lands.

#### The lead's decisions (Dec 22)
- **SP-2: A, now.** Revive #158 (`stub-exchange:<n>` sources); derived exchanges come with v5. Own PR, with a seeded
  two-device merge test that never creates currency.
- **RS-1: A, now.** `receipt:<id>` wallet sources, with a size guard: a test fails if one filing grows the career
  record by more than about 100 bytes. The wallet-ledger doc notes that part D's eviction must bound these sources
  before v5 ships. Own PR, with the same kind of merge test.
- **SP-1: C, wait for v5 part E.** It loses rather than mints and is rare. It stays `todo` SP-1 until v5's keyed spends
  land.


## Reward-door sweep: the same grant must not land twice (tests only, findings not fixed)

`tests/career/reward-idempotency.test.mjs` files each grant door three ways: again after a reload (through a rebuilt
career store), on two devices' copies of one career that then merge, and as a replay of the same receipt on one copy.
Every reload case checks the first filing grants something, so none passes vacuously.

| Door | Replay | Reload | Two-device merge |
|---|---|---|---|
| A finished match (`fileResult`) | once | once | **RS-1**: +1 ticket, +1 stub (fixed) |
| A Ladder run (`recordFieldTestRun`) | once | once | **RS-1**: +1 ticket (fixed) |
| A sparring sheet (`recordSparringSheet`) | once | once | once (Merit only) |
| A Quarterly Review week (`recordWeeklyBoss`) | once | once | **RS-1**: +3 tickets (one stub fewer) (fixed) |
| A Job Board contract (`recordContract`) | once | once | **RS-1**: +1 stub (fixed) |
| A punch card (`recordPunchCard`) | once | once | **RS-1**: +5 tickets (fixed) |
| An event's rewards (`grantRewards`) | once | once | **RS-1**: +2 tickets, +1 Foil Sheet (fixed) |
| An idea's pay (`fileIdeaPay`) | once | once | once (Merit only) |
| One card outside a booster (`claimCard`) | once | once | once |
| The level track's milestones (`settle`) | once | (engine only) | once (fixed in #123) |

**RS-1 (fixed, `fix/receipt-wallet-sources`):** a receipt's own wallet items (tickets, stubs, Foil Sheets) are booked to the filing
device's ledger source. Two devices that file the same receipt (today's Job Board contract, the same punch card or
Quarterly Review week, a Story grant, a match finished after a sync) each book it, and a merge adds both. Merit does
not double: it merges as a pair from the copy with the larger lifetime total. The likely fix is the #123/#158 pattern:
book each receipt's wallet items to a source named by the receipt (`receipt:<id>`), so a merge counts it once. The six
cases now pass. The fix books each receipt's items to `receipt:<hash of the id>`, about 90 bytes whatever the
id's length (a test holds it under 100). The newest 1,024 stay live and older days fold into one `receipt-archive` that
records its last day, so a merge counts a receipt once at most (docs/decisions/bug-hunt-receipts.md, BH-RS-4); sources are named by the receipt alone, with the day inside (BH-RS-2), and the career schema is 5 (BH-RS-8). The
stub exchange books to one `stub-exchange` source, so neither grows past a bound.

## Spend-door sweep: a spend must be charged once and never lost (findings fixed)

`tests/career/spend-idempotency.test.mjs` is the twin of the reward sweep. Each spend is checked after a reload
(through a rebuilt career store, or the Workshop record's stored form), on one device's copy merged with an untouched
copy (both ways), on two copies that made the same spend, and as a replay where a spend has a receipt. Every case
checks the spend changes something, so none passes vacuously.

| Spend | Replay | Reload | One copy spent, merged | Both copies spent, merged |
|---|---|---|---|---|
| Opening a booster (`openBooster`) | (no receipt) | kept | kept | **SP-1**: one pack, two tickets. Fixed: one ticket |
| Drawing a foil (`drawFoil`) | (no receipt) | kept | kept | **SP-1**: one foil, two sheets. Fixed: one sheet |
| A Supply Cabinet purchase (`shop.buy`) | refused | kept | kept | two purchases: both stand, each charged once |
| Ticket Stub exchange (`settle`) | (automatic) | kept | kept | **SP-2**: four stubs exchanged as six. Fixed: each exchange books to `stub-exchange:<n>` |
| Gold Stars on the Personnel Track or a refinement (`fileTrackLevel`, `refineCard`) | refused | kept | kept | **SP-3**: the older device's spend is dropped. Fixed: both stand |

Different packs opened on two copies are fine: each costs its own ticket and both packs are kept.

**SP-1 (fixed, `push/r1-merge-spends`):** a pack (or foil draw) is rolled from the career seed and the pack serial, so two offline
copies that open the same series get the same cards. The merge keeps one pack (pack history is keyed by serial and
series), but each copy's ticket or sheet was booked to its own ledger source, so the merge charges both. The player
pays twice for one pack. Never mints; it loses a ticket. The fix: a pack's (or foil draw's) ticket or sheet books to the
pack's own receipt source (engine/economy/packs.mjs `packReceiptId`: the career seed, kind, series, serial and cards), so two
copies of one pack book one entry and the ledger merge counts it once. Another career's pack, or a copy that rolled other
cards, is another receipt with its own charge.

**SP-2 (fixed, `fix/stub-exchange-once`):** stubs earned on two copies from different receipts are each exchanged on their own copy, and a
merge adds both exchanges, so four stubs pay two tickets. This is BH-STUB (#158, held), which the wallet-ledger design
(docs/design/wallet-ledger.md, derived exchanges) replaces.

**SP-3 (fixed, `push/r1-merge-spends`):** the Workshop record (Gold Stars, `paper-fu-forge-workshop-v1`) is synced as a whole record,
newest wins. A Personnel Track level filed on one device and a card refined on another: after a sync only the later
device's spend stands, and the other's Gold Star comes back. Story grants in the same record are dropped the same way.
Never mints; it loses an upgrade. The fix: the record's manifest entry names its lists and each entry's own id
(app/platform/save-manifest.ts `entriesBy`: grants by source, spends by kind, target and option, refinements by card),
and cloud sync unions each list by that id; the rest of the record is the newer copy's, and the Specialty maps take both
copies' fighters. The same spend on both devices is charged once.

All three are fixed and their cases must pass.

## Silent unreadable saves: a save, code or launch this build can't read is never dropped without a word

The lead's sweep after #296. An agent listed every place where an unreadable record failed silently, and I checked
each one. H means the save was deleted or overwritten silently, M a blank screen or silent bounce, L minor. Part a+b
(the shared keep-aside and the mat) is `fix/silent-unreadable-saves`; part c (Story, Kata, save files) follows in its
own PR.

| # | Where | Was | Now |
|---|---|---|---|
| 1 H | The mat's own slot, a save from other rules | Deleted, bounced to setup | "This match can't be read" with Back and Remove; the save is kept |
| 2 H | The mat's own slot, text that isn't JSON | Deleted, bounced | Same notice, kept |
| 3 H | The mat's slot, a record that isn't a mat save | The next bout overwrote it with no confirm | The slot counts as occupied, so a new match asks first; if replaced, it is kept aside |
| 4 H | The Story Saga, unreadable or another version | The next commit overwrote arcs, stars and run | Kept aside before the write, and the player told |
| 5 H | A Story run or parked run that doesn't read | Dropped for good | The same keep-aside (the whole Saga) |
| 6 H | The Ladder record, not JSON | The next write wiped bests and the career record | Kept aside before the write, and the player told |
| 7 | An in-progress Ladder run on an old floor plan | Retired, bests kept | Unchanged: retired by design (`readSavedRecord`), not unreadable |
| 8 H | The Pass-and-Play friendly, rejected by its parser | Overwritten by the next friendly | Kept aside (`defineRecord` guard) |
| 9 M | A queued launch that fails `isLaunchRequest` | Play's setup, no word | The can't-be-read notice with Back |
| 10 M | A result-only launch that can't be shown | Silent bounce | The can't-be-read notice with Back |
| 11 M | A Forge tryout with no session | Bounce to the Forge | Unchanged: not reachable from a save since #296 |
| 12 M | Story "Hand back" with a mat save that won't replay | Rewatched from the start, then deleted the mat save | Part c: the mat save is kept aside first, and the player told |
| 13 M | Story Fight or Take over with no run state | Did nothing | Part c: the run closes with the existing "Case reassigned" receipt |
| 14 M | A Story chapter log that throws on replay | Restarted at move 0 silently | Part c: the Saga is kept aside first, and the player told |
| 15 L | A Kata link to an unknown problem | The first problem opened | Deferred: the toast lane holds notes during a bout, so the note needs an inline line on the Kata mat (a design touch) |
| 16 L | Postcard duels, Incident Archive, redos, finished bouts, Kata progress, Case Files, the Workshop, saved teams, banter memory, Lost & Found and the filed-matches ledger, unreadable or from a newer build | Emptied and overwritten | Kept aside before the write (`writeGuarded`) |
| 17 L | A save file whose career can't be read | Career skipped, the rest loaded as a success | Part c: refused whole, nothing written |
| 18 L | The Incident Report section for a save that won't replay | Missing | Unchanged: the replay view already says it can't be played back |

**How:**
- `app/platform/unreadable-saves.ts` keeps a stored text this build can't read in that record's own stash before any
  write replaces it.
  - The stash is `paper-fu-unreadable-v1.<record>`, holding the latest text only.
  - It stays on this device only: never synced, merged, exported, coded or moved with an account slot.
  - It is capped per record (`app/platform/record-limits.ts`) and for every stash together (1,000,000 characters).
  - A stash that would stop the real write is undone.
- One guarded write, `writeGuarded`, used by `defineRecord` and every store with its own writer. Cloud merges and loaded
  save files go through the same check.
- A parser that reads an unknown or newer version as empty no longer hides it: a higher `version` counts as unreadable.
- **The career:** it was **not** already safe. A stored career that couldn't be read, with no readable backup, was
  replaced by a new career unseen. Its write now keeps it aside too, and the note says whether the last good copy was
  restored.
- One note per record tells the player, again only when the result or the text changes. It waits out a live match and
  an overlay. Its words live in that one module.
- A save from other rules, which used to be deleted silently, now shows the mat's can't-be-read notice.

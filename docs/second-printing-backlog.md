# Second Printing backlog: work that waits for the rewritten cards

Status: **open**. Owner decision (Dec 6): build the plumbing now, move the matches later. The Second Printing's cards may be rewritten to the standards in `docs/card-writing-guidelines.md` (only 238 of 646 run today), so everything below waits for the rewritten set. Anything written against today's Second Printing card IDs or effects could be thrown away.

## How the switch works

- `content/edition-policy.json` → `"secondPrintingPlayable": false` is the one switch. `app/play/edition-policy.ts` reads it; every page that starts a match asks `app/result/match-edition.ts`, which asks the policy.
- Setting it to `true` moves Quick Duel, the Play formats the Second Printing engine runs (`secondPrintingModes`: Quick Duel, and Boss fights once their whole ladder runs), the Quarterly Review, Fight a Friend, Personnel sparring, campaign chapters, the Daily Bout, the weekly Incident, Orientation and The Fundamentals to the Second Printing. It also locks the First Printing behind Clearance Level 5 for the player's own matches.
- Activities whose content still names First Printing cards stay on the First Printing whatever the switch says. Their rule in the policy is `"first-printing"`, with a `waitsFor` pointing at an item below. When an item is done, change that activity's rule to `"main"`. That is the whole migration step for it.
- Kata Problems stay on the First Printing for good (owner decision). Second Printing puzzles are a new set (item 1).
- Saves, replays and postcards never ask the policy. They replay in the printing stamped on their setup.

Each item lists where it lives, what it depends on, and what "done" looks like.

---

<a id="kata-problems"></a>
## 1. Second Printing Kata Problems (at least 18)

**Status (Dec 6): built, staged.** 18 problems in `content/kata-problems-second-printing.json`, in three Forms, dealt on the Second Printing engine whatever the switch says. Each names every winning line and its near-misses, and `tests/learn/kata-cards.test.mjs` and `tests/learn/kata-problems.test.mjs` re-solve them, so a card change that alters a problem fails a test. The Kata page shows each printing's set on its own tab (`#kata/first-printing`, `#kata/second-printing`), both always open, each with its own tally; both sets count toward the one reward ladder. Set data and lookups live in `app/learn/kata-catalog.ts` (no engine); setup and the solver in `app/learn/kata-problems.ts`. Still open: the Bulletin's featured problem draws from the First Printing set only. When cards are rewritten, re-run the two test files and re-tune any problem they flag.

- **Where:** `content/kata-problems.json` (18 First Printing problems: positions built from First Printing catalog IDs), `app/learn/kata-problems.ts` (setup and solver), `app/learn/kata-page.tsx`, `app/learn/kata-mat.tsx`, the ladder of rewards in `content/cosmetics.json` (`kata` and `clean` counts), the Bulletin's featured problem (`app/home/bulletin-board.tsx`).
- **Depends on:** the rewritten Second Printing cards and their effect programs running in `engine/game.mjs`. The solver (`solveProblem`) has to walk Second Printing positions, so `SecondPrintingGame` must support positions with every card a puzzle names (`engine/positions.mjs` looks cards up by catalog ID).
- **Done looks like:** at least 18 new problems in their own set (for example `content/kata-problems-second-printing.json`, or an `edition` field on each problem), each solved by the solver in a test, with target HP equal to the best line. The Kata page shows the two sets as two tabs. The First Printing set stays playable and never locks. A new policy activity (for example `kata-second-printing`, rule `"main"`) decides the printing of the new set, and `problemSetup` stamps it. Reward counts decide whether both sets count toward the ladder.

<a id="fundamentals"></a>
## 2. The Fundamentals: Second Printing practice and techniques

**Status (Dec 6): built.** `kataIds` in `content/fundamentals.json` holds one list per printing (every Second Printing problem linked once). `practiceFor` and `techniquesFor` in `app/learn/fundamentals.ts` take the printing, and the page uses the printing the exam is dealt in (`matchEdition("exam")`), so a Second Printing exam links Second Printing problems and `#cards/second-printing/<id>`. First Printing exams keep today's links. Technique lists name today's Second Printing cards and follow the card set when it is rewritten.

- **Where:** `content/fundamentals.json` (`kataIds` per examiner: links to the 18 First Printing problems), `app/learn/fundamentals.ts` (`practiceFor`, `techniquesFor`: the First Printing cards those positions use, linked to the First Printing tab of the Card Library), `app/learn/fundamentals-page.tsx`.
- **Depends on:** item 1 (the Second Printing problems), and the rewritten cards for the technique lists.
- **Done looks like:** each examiner recommends Second Printing practice (problems from item 1) and Second Printing techniques (links to `#cards/second-printing/<id>`) when the exam is dealt in the Second Printing (`editionFor("exam")`). First Printing exams keep today's links. The exam bouts themselves already follow the switch (rule `"main"`); they were checked to play to a finish on a Second Printing table.

<a id="daily-tables"></a>
## 3. The Daily Bout and weekly Incident tables

- **Where:** `app/today/daily-bout.ts` (`DAILY_TABLE`, the day's seed and pairing), `app/today/daily-launch.ts`, `app/home/bulletin.ts` (`INCIDENTS`: house-rule and table variants), `app/home/bulletin-board.tsx`, the Daily page and its result strip.
- **Depends on:** the rewritten cards. The tables are plain table options, and they already follow the switch (rule `"main"`). Every Incident was checked to play to a finish on today's Second Printing table. But the house rules (`market-scramble`, `fast-belts`, the balanced opening Market) were tuned on First Printing Markets, and the Second Printing Market is "every card that runs".
- **Done looks like:** each Incident is re-checked on the rewritten Market: it still means what its notice says, and the notice is reworded where it doesn't. Decide whether the Daily Bout alternates printings or offers both (`docs/second-printing-plan.md`, Phase 8). If it does, add that rule to the policy rather than to the page. The Daily Bout's history keeps each result's printing, because sessions are stamped.

<a id="corporate-ladder"></a>
## 4. The Corporate Ladder (Field Test)

**Done (Dec 12, cut-over M5):** a run records its printing when it starts (`FieldRun.edition`, absent on older runs:
the First Printing); finds, Locker, elite rewards, shredder and incidents deal from it; the bout table, stories and
reels use it; policy `field-test` is rule `"main"`. Tested in `tests/ladder/ladder-run.test.mjs` (a whole seeded run on each
printing with real bouts; an older run finishes in the First Printing).

- **Where:** `app/ladder/ladder-run.ts` (`MARKET`, `EQUIPMENT`, finds, Locker, shredder, `eliteReward`, incidents that deal cards: all First Printing catalog IDs), `content/field-test.json`, `app/ladder/ladder-page.tsx` (bout table), `app/ladder/ladder-bout-lines.ts` and `app/mat/bout-reel.ts` (card names from the First Printing catalog).
- **Depends on:** the rewritten cards. The Second Printing reuses First Printing catalog IDs for different cards, so a find named by ID would deal a different card, or none.
- **Done looks like:** the run's finds, Locker, elite rewards and shredder draw from the printing the run is dealt in, recorded on the run when it starts, so a run never mixes printings. Stories and reels name cards from that printing's catalog. Then policy activity `field-test` changes to rule `"main"`, and `tests/ladder/ladder-run.test.mjs` runs a whole seeded run on each printing.

<a id="quarterly-review"></a>
## 5. The Quarterly Review

**Status (Dec 7): built, staged.** The Regional Manager's Equipment is a content rule, `bossEquipment.subtypes` in `content/quarterly-review.json`: `reviewFor(week, edition)` draws one card of those subtypes from the printing's dealt cards (the First Printing catalog, or the Second Printing cards that run), in catalog order, with the same seeded draw as before. The First Printing draw did not move (a test pins six past weeks). `reviewSetup` carries its printing; the page draws the Equipment from the printing its table deals. A test builds every week of a year on the Second Printing and plays a coached review to a finish there. `weekly` is now rule `"main"`, so it follows the switch. Still open: plan question 6 in `docs/second-printing-bosses-plan.md` (one best score per week across printings, recorded with its printing). When cards are rewritten, nothing here changes: the draw follows the dealt cards.

- **Where:** `content/quarterly-review.json` (the boss's Equipment by First Printing catalog ID), `app/today/quarterly-review.ts` (`reviewSetup` position), `app/today/quarterly-review-panel.tsx`.
- **Depends on:** the rewritten cards (Second Printing Equipment that runs).
- **Done looks like:** the review's Equipment list names cards of the printing it is dealt in, for example a list per printing. Every week's setup builds a session on that printing in a test. Then `weekly` changes to rule `"main"`. Today's check: the review's Equipment is unknown to the Second Printing (`Position seat 1 equipment: unknown card`).

<a id="job-board"></a>
## 6. The Job Board (fought and dispatched)

- **Where:** `content/job-board.json` (twists with `opponentEquipment` and `yourEquipment` by First Printing catalog ID; 7 of the twisted contracts name cards the Second Printing does not deal at all, and the rest would deal different cards under the same ID), `app/today/job-board.ts` (`contractSetup`, `twistLines` names cards from the First Printing), `app/today/job-dispatch.ts` and `app/today/job-dispatch-panel.tsx` (field kits from First Printing booster packs, kit card names).
- **Depends on:** the rewritten cards.
- **Done looks like:** twists and dispatch kits name cards of the printing the contract is dealt in, and their brief text matches. A test builds every contract (fought and dispatched) on each printing. Then `contract` and `dispatch` change to rule `"main"`.

<a id="card-forge"></a>
## 7. The Card Forge test bench

**Status (Dec 12, branch `sp-m7-forge`, cut-over M7): built.** See the M7 entry in `docs/second-printing-cutover-plan.md`.

- **Where:** `app/forge/card-forge-page.tsx` (test bench table with `customCards` and the `status-effects` module), `app/forge-*.ts`, `engine/custom-cards.mjs`, `content/card-forge.json`.
- **Depends on:** a decision on what a forged Second Printing card is: an effect program from the closed lists in `docs/card-writing-guidelines.md`, run by `engine/effects/effect-program.mjs`. It also needs `SecondPrintingGame` to accept custom cards.
- **Done looks like:** the Forge builds Second Printing card programs (the same menu, written as triggers, conditions and effects), the test bench deals them on the Second Printing engine, and forged codes record their printing. Then `forge` changes to rule `"main"`. First Printing forged codes keep opening on the First Printing.

<a id="orientation"></a>
## 8. Orientation Day and the Quick Start

- **Where:** `app/learn/orientation.ts` (seed 5 is chosen for "two Attacks and three Defenses in the opening hand"; lessons on Practice, Junk, Combos and the Market), `app/orientation-coach.tsx`, `app/learn/quickstart-setup.tsx` and Quick Start in `app/shell/companion-app.tsx` (examples).
- **Depends on:** the rewritten cards and Second Printing Combos (`comboRequirements` is empty in the Second Printing data today, so the Combo lesson never appears).
- **Done looks like:** Orientation's seed is re-chosen so the opening hand teaches the same things on the Second Printing, every lesson's trigger is reachable there (a test plays the scripted path), and Quick Start examples name Second Printing cards where they name any. Orientation already follows the switch (rule `"main"`); until this lands, check it by hand before flipping.

<a id="starter-and-rules-copy"></a>
## 9. Starter-deck lessons, glossary and rules examples

- **Where:** `content/rules.json` and `app/data/rules.json` (examples name *Parking Lot Behind the Dojo*, *Swan Song*, *Wild Swing* and *Witness Protection Stance*, plus the starter cards), the glossary in `app/cards/canonical-presentation.ts`, the starter deck in `content/dojo-game.json` (canonical in both printings today, as `createSecondPrintingData` keeps starters and fighters), story copy in `content/world-story.json` and `app/data/living-dojo/` (card lore links by First Printing catalog ID, `cardLore` in Personnel Files).
- **Depends on:** the rewritten cards, and whether the Second Printing keeps the First Printing starter deck.
- **Done looks like:** every rules example and glossary entry that names a non-starter card either names a card in both printings or says which printing it means. Card lore links open the printing they describe (`#cards/<id>` is the First Printing; `#cards/second-printing/<id>` is the Second). If the starter deck changes, the starter lessons are rewritten with it.

<a id="collection"></a>
## 10. Collection, packs and the Card of the Day

- **Where:** `content/packs.json` (`secondPrinting` mirror series: each First Printing booster mirrored by catalog ID), `content/editions/second-printing/collectible.json` (generated), `engine/economy/collection.mjs`, `app/home/home-card-of-the-day.tsx` (Home's Card of the Day is drawn from the Second Printing and claimed as `SP:<id>`), `app/today/daily-claim.tsx`, the First Printing tab's own Card of the Day (`app/cards/card-library.tsx`).
- **Depends on:** the rewritten card list. Mirror series follow First Printing booster membership by ID, so a rewrite that changes IDs or families changes which pack holds what.
- **Done looks like:** Second Printing series are defined by the rewritten set (their own list, not mirrors by ID, if the IDs stop lining up). Cards already claimed as `SP:<id>` keep a home through `app/data/catalog-migrations.json` or an equivalent, so no collection loses cards. Search (`app/shell/search.ts`) reads the rewritten card list, including rules text, not only names.

<a id="other-modes"></a>
## 11. Other formats on the Second Printing engine

**Status (Dec 11): Boss Fight built, staged; Tag Team and Free-for-All built and listed (cut-over M9, decision 261).** Both play on the plain `SecondPrintingGame`, seated by the mode's data, and deal the Second Printing to preview players now. Earlier status (Dec 7): `dojo-drama` (Boss Blitz in Play, Story Mode's act elites and finale, the Case Files) is listed in `secondPrintingModes` and runs on `SecondPrintingBossGame` (`docs/second-printing-bosses-plan.md`). It waits for its whole ladder: `content/editions/second-printing/modes.json` (generated) lists what is missing, and until it is empty every Boss fight deals the First Printing, for preview players too. The mat looks every card up in the session's printing (`app/mat/session-card-name.ts`), so a Second Printing Boss fight's receipt, log and commentary show the cards it dealt. Saves replay on the engine's own list of modes (`engine/table-modes.mjs`), not the policy. When the Boss cards are redesigned, nothing here changes: readiness follows the dealt cards.

- **Where:** `engine/game.mjs` (Quick Duel only), `content/edition-policy.json` (`secondPrintingModes`), `app/mat/engine-session.ts`.
- **Depends on:** the engine learning Tag Team, Free-for-All (Standard Clash) and Boss Fight (Dojo Drama, which also runs Case Files) with the rewritten cards, and the 45 Boss pieces' programs.
- **Done looks like:** each mode is added to `secondPrintingModes` once it runs with tests (seeded matches repeat exactly; saves replay). Until then those formats deal the First Printing even when the Second Printing is picked, and Play's Step 3 says so. The v1.7 module preview is retired, so there is no in-between.

<a id="card-ids-in-code"></a>
## 12. Other places wired to First Printing card IDs or effects

Each of these reads the First Printing catalog (`app/data/cards.json`) and keeps working on the First Printing, but would show the wrong card for a Second Printing match:

- `app/home/bulletin-board.tsx`: the featured Kata Problem (follows item 1).
- `app/career/personnel-page.tsx`: favourite filings and card lore (`clashCardByCatalogId`, `#cards/<id>`).
- `app/career/career-match.ts` / `engine/economy/card-stamps.mjs`: stamps use `SP:` keys for every session the Second Printing engine plays (`playsSecondPrinting`), Boss fights included. Done.
- After a match: the Instant Replay reel (`app/replay/replay-reel.ts`), the Incident Report (`app/replay/incident-report-ui.tsx`, `app/replay/incident-charts.tsx`), the K.O. Comic Strip (`app/replay/ko-comic.tsx`), Sensei's Review (`app/learn/sensei-review-ui.tsx`) and the replay page name cards from the First Printing catalog. The mat itself reads the session's printing (`app/mat/session-card-name.ts`, `sessionCard`); these should use the same helper on the replayed game.
- The classic mat (`app/play/play-setup.tsx`, the retiring "Classic mat" engine) and its runtime modules (`app/defense-effect-resolvers.ts`, `app/equipment-structured.ts`) are First Printing by design. They should be retired, not ported.
- `scripts/measure/balance-report.mjs` and `docs/BALANCE.md` measure the First Printing. A Second Printing balance pass belongs to Phase 7 of `docs/second-printing-plan.md`.

**Done looks like:** each of these either reads the printing of the match or card it shows, or is retired.

## 13. Cards that wait for content, not the engine

Three Second Printing cards stay unwired (not dealt) until content or the owner gives them what they print (lead, Dec 23; CARDS lane audit):

- DDB-CMB-CORE-004 Blitzed Expectations: "Play a bounded multi-strike Attack from hand." No Attack in the edition prints more than one strike (`printedStrikeFacts`), so it would enter the Market as a Combo that can never be used. Its engine pieces are small: a `printedStrikeCountAtLeast` filter, and a fixed Power rider over several strike ordinals, which the runtime already applies.
- DDB-LOC-CORE-041 Mail-Canal Sorting Dock: it answers the first Hit of a Push Attack, and no Attack of the edition prints Push.
- DDB-LOC-CORE-039 Policy Reference Library: its Ongoing consults "the Combo Deck's top 2 cards" before "their normal Combo attempt", and decision 226 replaced the Combo Deck with the Belt draft. It needs a Belt-draft-era text redesign: the owner's call, after Phase 1 approval. Wiring only its On Reveal half would deal a card that does not play as printed.

**Done looks like:** a printed multi-strike Attack and a printed Push Attack exist, Policy Reference Library's text is redesigned for the Belt draft, and all three are wired and trialled.

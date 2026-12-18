# Second Printing cut-over plan: one printing for everyone

**Final status (Dec 12): every milestone is built. The switch is on (M11, decision 321) and the First Printing is gone
from the game and the repository (M12-M13, branch `sp-retire`, decision 331), with no archive: the owner asked for it
"gone ... from the whole game and the repo". What follows is the plan as it was written; each milestone notes what was
built.**

Earlier status (Dec 12, branch `sp-cutover-1`): **M1, M2, M3, M4 and M8 are built**; M5 and M10 were built after them on
`story-v2-next` (see each milestone); M9 (Tag Team and Free-for-All) was built in
another session. The edition switch (`secondPrintingPlayable` in `content/edition-policy.json`) is still **off**.
- **M1:** every Second Printing match deals the rewritten starters (a generic overlay at the loader seam; table revision 6
  keeps older saves and Kata Problems on the canonical starters); the Library's Second Printing tab has a Starter deck
  filter and shows the eleven as issued on day one.
- **M2:** the Instant Replay reel and replay page, Incident Report, Sensei's Review, K.O. Comic, the live bout pop-up and
  the Personnel favourites name the cards of the match's own printing (`tests/mat/after-match-printing.test.mjs`).
- **M3:** Orientation Day has a Second Printing tour file (`content/tours/first-match-second-printing.json`, the same seed
  5, chosen by the edition policy, same tour id so progress carries); Quick Start's starter lesson and the rules
  examples (Location, Combo, a First Printing ruling) follow; Personnel card-lore links open the printing they describe.
- **M4:** every Incident and a week of Daily Bouts re-checked on the Second Printing Market; Fast Belts' notice corrected.
- **M8:** bots answer program choices by value, see Weapon and Armor bonuses and value programs; measured on seeded Second
  Printing duels, the new Certified beats the old one 344/600 and the new Master the old one 320/600.
Owner answers recorded: the First Printing is retired entirely (no Clearance Level 5 unlock); its Kata Problems go to an
archive tab that still plays; Tag Team and Free-for-All moved before the switch; the Job Board waits for its rethink.

Owner (Dec 11): "where are we on having everything play on second printing? I'd really like to get rid of the first
printing all together and want to get that done when we can, because they were right, two printings IS confusing."

This plan replaces Phase 3 of `docs/archive/roadmap.md` ("flip the switch; the First Printing stays available at Clearance
Level 5") with a full retirement of the First Printing. It builds on `docs/second-printing-backlog.md` (items 1-12),
`docs/second-printing-bosses-plan.md` and `content/editions/second-printing/COVERAGE.md`.

---

## For the owner, in plain English

**Where we are.** The Second Printing is nearly ready for everyone. 602 of its 646 cards play in the engine. The other
44 are the 41 fighters (they keep their current abilities on purpose) and 3 cards whose wording needs a fix from
ChatGPT (already on the ChatGPT list as Printing 2.5 errata). Quick Duel, every boss fight (Boss Blitz, Story Mode's
elites and finale, the Case Files), Story Mode itself, sparring in the Personnel Files, Fight a Friend and postcard
duels already deal the Second Printing, but only to players who pick "Second Printing (preview)". The shared tables
(Daily Bout, Weekly Incident, Quarterly Review, Orientation Day, The Fundamentals) are wired for it and wait for the
switch.

**What still only plays the First Printing.** Three things: the Corporate Ladder, the Job Board, and the Card Forge's
test bench and sparring (the Forge moved on Dec 12: milestone 7). Each names First Printing cards. (Tag Team and Free-for-All, the Six-Fighter Brawl included,
moved to the Second Printing engine on Dec 11: milestone 9.) Several smaller screens also still name First Printing cards after a Second Printing match (the
Instant Replay, Incident Report, K.O. Comic Strip, Sensei's Review, the replay page and the Personnel favourites).

**Your remade starter cards are real, and they are not lost.** Basic Jab, Basic Body Kick, Basic Shin Kick, Wild
Swing, Center Guard, High Guard, Low Guard, Cover Up, Breathing Drill, Footwork Drill and Bad Habit were rebuilt on
Dec 5 with new effects and new art (for example, Basic Jab: "On Hit: draw 1 card"; High Guard: "On Block: deal 1
direct damage to the opponent"). They are in `content/editions/second-printing/cards.json`, they pass their own tests
(17 focused scenarios and 30 seeded matches, `redesign/starters-v2/`), and the engine can run every one of them. But
the step that puts them into players' decks was never done: the hand-off note says "the live loader does not yet deal
these redesigned starters". Today every match, Second Printing matches included, hands out the **old** starter cards,
which mostly say "No additional effect". That is why you do not see them in play. The only place they appear is the
Card Library's Second Printing tab, where they are mixed in with the other Attacks, Defenses and Katas and shown greyed
out as "not collected yet" (checked in the browser on Dec 11: searching "Basic Jab" there finds one card, "not collected
yet"), because no pack in `content/packs.json` contains a starter card, so nobody can ever own them. Milestone 1 below
fixes both.

**The plan in three stages.**

1. **Finish the gaps** (milestones 1-10). Each is one sitting. The starters come first, because you want to play with
   them, and the after-match screens second, because they are what makes a Second Printing match feel wrong today.
2. **Flip the switch** (milestone 11). Everyone plays the Second Printing everywhere. The "preview" pick goes away.
3. **Retire the First Printing** (milestones 12-13). It disappears from every menu, the printing picker goes, and the
   Card Library has one set of cards. Nothing a player earned is lost (see "What players keep").

**What players keep.** Their collection, card stamps, foils, Forge designs, replays, Kata progress and career stats.
Every First Printing card already has a Second Printing card with the same catalog number (309 keep their name, 288
were renamed in the rewrite), so a collection moves across one card for one card. Old replays still play back, from a
frozen read-only copy of the First Printing rules that no new match can use.

**What I need from you** (the questions at the end): whether to drop the old "First Printing at Clearance Level 5"
plan (I recommend yes); what happens to the 18 First Printing Kata Problems (I recommend an archive tab that still
plays, with their solves kept); whether Tag Team and Free-for-All must move before the switch or may sit out for a
while (I recommend they move first); and whether the Job Board is rebuilt or rethought before it moves (it is already
on the brainstorming list).

---

## 1. The audit: every mode and screen

Verdicts: **Works** (plays the Second Printing today when the policy deals it, with tests), **Needs work** (what), or
**Depends on the First Printing** (cannot deal the Second Printing until the named work lands).

| Mode or screen | Policy today | Verdict | What is needed |
|---|---|---|---|
| Quick Duel and Play formats (one on one) | `play`: player | **Works** | Deals every card that runs. Needs milestone 1 (starters) to deal the rewritten starter deck. |
| Tag Team | `play`, mode `tag-team` | **Works** (M9, Dec 11) | The plain Second Printing game seated by the mode's data: rosters of three, tags, bench, 2v2 teams (`teams`), statuses that stay with their fighter (decision 261). Listed in `secondPrintingModes`; deals the Second Printing to preview players now and to everyone at the switch. |
| Free-for-All, Six-Fighter Brawl | `play`, mode `standard-clash` | **Works** (M9, Dec 11) | 3-6 seats, the opposing-fighter list (decision 210), "each player" in seat order (decision 226) and the mat's target chips, which are now a recorded `set-target` decision so untargeted effects follow your pick (decision 261). |
| Boss host (`engine/bosses/boss-seat.mjs`, `SecondPrintingBossGame`) | mode `dojo-drama`, listed | **Works** | All 45 Boss cards run, the readiness gate is open (`modes.json` waits for nothing), 16 seeded real-card Boss games replay exactly. The boss redesign is a data change later. |
| Boss Blitz (Play) | `play`, `dojo-drama` | **Works** | Preview players get it now; everyone at the switch. |
| Story Mode (runs, act elites, finale) | `story-mode`: player | **Works** | The run stamps its printing once (`runEdition`); offers, finds and loaners draw from that printing. Check by hand that every board offer's card name comes from the run's printing (milestone 2 covers the shared lookup). Story Mode v2 is being built in another worktree and must keep the stamp. |
| Story chapters (old chapter runner inside Story Mode) | `story`: player | **Works** | Quick Duel bouts; follows the player. |
| Case Files | `case`: player, `dojo-drama` | **Works** | All four ladders build and finish on the Second Printing in tests. The page reads fighters from the First Printing catalog (same names in both printings); it moves to the shared fighter data at milestone 13. |
| Personnel Files sparring | `personnel`: player | **Works** | Quick Duel. The page's favourite filings and card lore link the First Printing card: milestone 2. |
| Fight a Friend (pass-and-play) and postcard duels | `friend`: player | **Works** | The host's printing travels with the invite (`friendSetup`); older invites open on the First Printing. Postcards in flight at retirement need the archive (milestone 12). |
| Daily Bout | `daily`: main | **Needs work** | Already follows the switch; every table plays to a finish on the Second Printing. Its house rules were tuned on First Printing Markets: re-check each on the Second Printing Market and reword notices that no longer fit (backlog item 3). Milestone 4. |
| Weekly Incident (Bulletin) | `incident`: main | **Needs work** | Same as the Daily Bout (`market-scramble`, `fast-belts`). Milestone 4. The featured Kata Problem already draws from both sets. |
| Quarterly Review | `weekly`: main | **Works** (one open question) | The Regional Manager's Equipment is drawn by a data rule from the dealt printing; every week of 2027 builds on the Second Printing. Open: one best score per week across printings (bosses plan question 6). Retirement makes the question moot: record the printing, compare within it. |
| Orientation Day and the Quick Start | `orientation`: main | **Needs work** | Its seed (5) was chosen for a First Printing opening hand; its Combo lesson describes the retired Combo Deck ("Combos are learned in Ascend… triggers on its own"), which is false on the Second Printing (Momentum, Belt draft). Backlog item 8. Milestone 3. |
| The Fundamentals | `exam`: main | **Works** | Exams play to a finish on the Second Printing; practice and technique links follow the exam's printing (backlog item 2, built). The retune the owner asked for (shorter, one lesson each) is parked and independent. |
| Kata Problems, Second Printing set (18) | always Second Printing | **Works** | Solver-checked in tests. |
| Kata Problems, First Printing set (18) | `kata`: first-printing | **Depends on the First Printing** (by design) | Positions built from First Printing cards. See section 4. |
| Corporate Ladder | `field-test`: player (M5) | **Works** (M5, Dec 12; decisions 275, 281) | A run records its printing when it starts and finishes in it; finds, Locker Keys, elite rewards, the shredder, incidents, bouts, names and Standing Orders follow it. Offline sparring deals the same printing. |
| Job Board (fought) | `contract`: first-printing | **Depends on the First Printing** | Twists hand out Equipment by First Printing catalog ID; 7 contracts name cards the Second Printing does not deal at all. Backlog item 6. Milestone 6, after the Job Board rethink. |
| Job Board (dispatched) | `dispatch`: first-printing | **Depends on the First Printing** | Field kits come from First Printing boosters (`app/today/job-dispatch.ts` reads `app/data/cards.json`). Milestone 6. |
| Card Forge: design, binder, stamps | not a match | **Works** as a designer | The designer, binder, ledger, Commendation Stamps and showcase are printing-free. |
| Card Forge: test bench and sparring | `forge`: player | **Works** (M7) | A forged card is an effect program on Second Printing tables (`engine/custom-cards.mjs` `buildCustomProgramCard`); the test bench and sparring deal the player's printing. |
| Forge Five in the Market | follows the activity | **Works** (M7) | The five go into the Market of either printing; on the Second Printing each plays as its program. |
| Career: Merit, Clearance Levels, belts, fighter records | printing-free | **Works** | Nothing names a printing except the First Printing's Clearance Level 5 unlock (`packs.json` `edition: "first-printing"`), which retirement removes. |
| Card stamps | `SP:` keys for Second Printing sessions | **Works** | Keyed by printing (`engine/economy/card-stamps.mjs` `usageKey`). Merging First Printing stamps into their Second Printing cards is milestone 10. |
| Packs and boosters | mirror series | **Needs work** | Each Second Printing series mirrors a First Printing booster by catalog ID (`packs.json` `secondPrinting`). They must become their own lists (backlog item 10), and the rewritten starters must count as issued on day one (milestone 1). Milestone 10. |
| Card of the Day | Home draws the Second Printing | **Works** | Claimed as `SP:<id>`. The First Printing tab's own Card of the Day goes with the tab. |
| Card Library | opens on the Second Printing | **Needs work** | Two tabs; the Second Printing tab hides nothing and marks cards that do not run. Starters are mixed in and shown uncollected (milestone 1). A bare `#cards/<id>` link opens the **First Printing** (`libraryEditionFor`); after retirement it must open the Second Printing card of that ID. Milestone 12. |
| Collection page | both printings | **Needs work** | Shows First Printing ownership; becomes one collection after the migration (milestone 10). |
| Search | both | **Needs work** | Reads names; must read the Second Printing list including rules text (backlog item 10). Milestone 10. |
| Rules, glossary, rules examples | First Printing examples | **Needs work** | Examples name *Parking Lot Behind the Dojo*, *Swan Song*, *Wild Swing*, *Witness Protection Stance* and the old starters; card lore links open the First Printing. Backlog item 9. Milestone 3. |
| Instant Replay reel, Incident Report, K.O. Comic Strip, Sensei's Review, replay page | read `clashCardByCatalogId` | **Needs work** | They name cards from the First Printing catalog after a Second Printing match (248 shared IDs carry a different card). Use `sessionCard` (`app/mat/session-card-name.ts`) on the replayed game, as the mat already does. Backlog item 12. Milestone 2. |
| Replays and saves | stamped printing | **Works** | A session replays in the printing stamped on its setup; Second Printing saves replay on the engine's own mode list. After retirement, First Printing replays need the archive (section 4). |
| Bot policies (`engine/bots/difficulty.mjs`, `engine/bots/bots.mjs`) | both | **Needs work** | Bots value a card by its printed stats (`attackPower`, `guard`, `focus`, `cost`) and the First Printing's structured effects. Second Printing cards carry their rules as effect programs, which the bots do not read when scoring a purchase or a play, so they undervalue effect-heavy cards (they do read "wants Attacks first", decision 211, and they draft and use Combos). Milestone 8: score cards from their programs (generic: by action and amount, never by ID). |
| Balance report (`scripts/measure/balance-report.mjs`, `docs/BALANCE.md`) | First Printing | **Needs work** | Measures the First Printing. Milestone 11 runs a Second Printing pass per mode. |
| Classic mat (`app/play/play-setup.tsx` and its runtime modules) | First Printing by design | **Depends on the First Printing** | Retire, do not port (backlog item 12). Milestone 13. |
| Care Package assist | both | **Works** | On the First Printing every card counts as Common; that rule goes with the printing. |
| Durability house rule | Second Printing only | **Works** | Greyed out on First Printing tables today; after retirement the "tagged Second Printing" label goes. |
| Three cards that cannot run | n/a | **Needs work** (copy) | Blitzed Expectations, Policy Reference Library, Mail-Canal Sorting Dock: `docs/for-chatgpt/printing-2.5-card-fixes.md` (ready to send). Not a blocker for the switch: those cards are simply not dealt. |

**Count:** 20 rows work today, 12 need work, 7 depend on the First Printing (the Corporate Ladder, the two Job Board
activities, the Forge test bench and the Forge Five, the First Printing Kata set and the classic mat). Tag Team and
Free-for-All moved to "Works" with M9 (Dec 11).

---

## 2. The steps, in order

### Stage A: finish the gaps (switch still off)

Every milestone below is one sitting: built, reviewed, `npm test` and `npm run build` green, checked in the browser in
**both themes** at **390 px (phone)** and **1280 px (desktop)**, committed. Engine work stays generic (no card ID or name
branches), deterministic (seeded RNG only) and data-driven. Every change that alters how a saved game rebuilds bumps
the table revision (`TABLE_REVISION` in `app/mat/engine-session.ts`, 5 today) so older saves rebuild as they were played.

**M1. Deal the rewritten starters.** In `createSecondPrintingData` (`engine/game.mjs`), take the starter
deck's cards and programs from the Second Printing pack instead of keeping the First Printing ones (a generic "starter
overlay" at the loader seam, as `redesign/starters-v2/README.md` asks: fixed 15-card deck, never in the Market, Bad
Habit keeps its core discard action). New table revision 6: older Second Printing saves keep the old starters, so every
recorded game still rebuilds. The Card Library's Second Printing tab gets a "Starter deck" filter and shows the eleven
as issued on day one (`collectible.json` / `economy.ownedCards`), not "not collected yet".
*Acceptance:* a seeded Second Printing duel deals Basic Jab with its program, its On Hit draw happens, and Cover Up and
Wild Swing offer both branches; a revision 5 save rebuilds move for move; the First Printing fingerprint
(`faa460963bf8e556baf2bbbc`) and Boss Blitz digest (`74ea50f6f4a1f9fd1e55b017`) do not move; the per-card trials pass.
*Browser:* pick the Second Printing preview, start Quick Duel, see the new starter faces in the opening hand and the
Jab's draw in the log; open the Library's Starter filter and see eleven owned cards; light and dark, phone and desktop.

**M2. After-match screens read the match's printing.** Instant Replay reel, Incident Report, K.O. Comic Strip,
Sensei's Review, the replay page, the Personnel favourites and card lore use
`sessionCard` / an edition-aware lookup instead of `clashCardByCatalogId` / `app/data/cards.json`.
*Acceptance:* a test plays a Second Printing match and checks every one of those views names the dealt card (it fails
on the old lookup), and a First Printing match names cards as before.
*Browser:* finish a Second Printing duel, open each after-match view and the replay; both themes, both widths.

**M3. Orientation Day, the Quick Start and the rules copy.** Re-choose Orientation's seed on the Second Printing so the
opening hand still teaches what it teaches; replace the Combo lesson with the Momentum and Belt-draft lesson; a test
plays the scripted path and reaches every lesson's trigger. Rules examples and the glossary name cards that exist in
the Second Printing; card lore links open `#cards/second-printing/<id>`. Backlog items 8 and 9.
*Browser:* play Orientation start to finish on a phone in dark mode and on desktop in light mode with the switch
previewed (`withSwitch(true)` in a local build); reduced motion on.

**M4. Daily Bout and Weekly Incident on the Second Printing Market.** Each house rule and Incident re-checked with
seeded games on the Second Printing; notices reworded where they no longer say what happens. Decide (owner) whether
the Daily Bout stays one table (recommended: yes, one printing now).
*Acceptance:* a test plays every Incident and a week of Daily Bouts to a finish on the Second Printing with the switch
on; the notices match the rules data.

**M5. The Corporate Ladder.** *Done (Dec 12, branch `story-v2-next`; see backlog item 4; reconciled with a second build in decision 284, which made `field-test` rule "player").* The run records its printing when it starts; finds, Locker, elite rewards, shredder and
incidents draw from that printing's dealt cards by data rule (subtype, rarity, price), not by catalog ID; stories and
the bout reel name cards from that printing. `field-test` becomes rule `"main"`.
*Acceptance:* `tests/ladder/ladder-run.test.mjs` runs a whole seeded run on each printing; an old First Printing run in
progress finishes on the First Printing.
*Browser:* a full run's first three floors, auto-battle and take-over, both themes, phone and desktop.

**M6. The Job Board** (after the owner's rethink, roadmap "Job Board rethink"). Twists and dispatch kits name cards of
the contract's printing by data rule; brief text matches. `contract` and `dispatch` become rule `"main"`. If the
rethink retires dispatching, this milestone shrinks to the fought contracts.

**M7. The Card Forge on the Second Printing (two sittings).** *Built (Dec 12, branch `sp-m7-forge`):*
- *M7a:* every Forge menu kind and effect carries a `secondPrinting` form in `content/card-forge.json` (the kind's
  trigger, label and timing; each effect's program operation and text). `engine/custom-cards.mjs` compiles a spec to one
  ability on the kind's trigger doing the chosen effects in order (`customCardProgram`, `buildCustomProgramCard`), checks
  it with `inspectCardProgram`, and `applyCustomCards` on Second Printing data (it carries `secondPrinting`) adds the
  card and its program, never effect records. Three menu effects had no Second Printing operation, so the interpreter
  learned two generic durations and one action from the closed lists: `modifyAttackPower` with duration `nextAttack`
  (your, or the opponent's, next Attack whenever it comes: the Forge's "riposte" and "weaken"), and `modifySpeed` with
  duration `thisRound` ("gainSpeed n": the Forge's Kata "speed"); the host holds them as core statuses. All 22 menu
  entries compile at every amount and pass seeded card trials on the Second Printing (`tests/forge/forge-cards.test.mjs`).
- *M7b:* `forge` is rule `"player"` (not `"main"`: with the switch off, "main" would deal the First Printing while the
  player's own matches, and so their Forge Five, are on the Second Printing preview; with the switch on both rules give
  the main printing; the lead agreed, decision 290). The test bench, sparring (`app/forge/forge-sparring.ts`) and the Forge Five in the Market deal the player's printing; the First Printing's
  status-effects module is added on First Printing tables only. A design records its printing (`printing`); the Forge
  page moves the desk and every binder design to the Forge's printing where its effects map one to one (all of today's
  menu: a toast says how many moved) and marks the rest "needs reforging" (`reforgeReasons`). Card faces and rules text
  follow the design's printing. Short share codes are format 2 (a printing byte); format-1 codes open as First Printing
  cards.
- *Follow-up (Dec 12, branch `sp-field-data`):* Second Printing Field Data. `scripts/measure/field-data.mjs --printing
  second-printing` (`npm run field-data:second-printing`) plays 3000 seeded certified Quick Duels through `EngineSession`
  at the current table and writes `app/data/field-data-second-printing.json`. Sparring now compares a Second Printing
  card with printed Second Printing peers at its price (an even match only when none have data), and the Card Library's
  Second Printing Dossier shows its Field Data panel (`app/cards/field-data-files.ts` reads both printings).
*Original brief:*
- *M7a:* a forged card is a Second Printing effect program from the closed lists in `docs/card-writing-guidelines.md`
  (the same menu, written as triggers, conditions and effects); `SecondPrintingGame` accepts custom cards through the
  same loader seam as the starters; forged codes record their printing.
- *M7b:* the test bench, sparring (`app/forge/forge-sparring.ts`) and the Forge Five in the Market deal the Second Printing;
  `forge` becomes rule `"main"`. Existing First Printing designs are converted where their effects map one to one to
  the program menu (most of the Forge menu does) and kept as "needs reforging" otherwise (see section 3).
*Acceptance:* every Forge menu entry compiles to a program that `inspectCardProgram` accepts and plays in a seeded
match; the Forge scorecard does not drop. *Browser:* forge, test, spar and share a card on a phone in both themes.

**M8. Bots read Second Printing cards.** Card scoring in `engine/bots/difficulty.mjs` adds a generic value for a card's
program (draws, damage, Guard, statuses, Focus) so Certified and Master buy and play effect cards sensibly.
*Acceptance:* Master beats Certified on the Second Printing at least as often as on the First Printing over seeded
games; the First Printing fingerprint does not move.

**M9. Tag Team and Free-for-All on the Second Printing engine.** *Done (Dec 11, branch `sp-cutover-2`, decision 261):* both modes are in `SECOND_PRINTING_ENGINE_MODES` and `secondPrintingModes`; tests in `tests/second-printing-multiseat*.test.mjs` and 200-seed sweeps (`tests/second-printing-sweep-*.test.mjs`); checked in the browser at 390 and 1280 px in both themes. *Original brief:* Add `tag-team` and `standard-clash` to
`SECOND_PRINTING_ENGINE_MODES` and `createSecondPrintingModeGame`, then to `secondPrintingModes`. Tag swaps, bench
fighters, 3-6 seats, "each player" effects in seat order (decision 226) and the opposing-fighter list (decision 210).
Likely two sittings (Tag Team, then Free-for-All). *Acceptance:* seeded matches in each mode finish clean and replay
exactly. *Browser:* a Six-Fighter Brawl on desktop and a Tag Team match on a phone, both themes.

**M10. One collection.** *Done (Dec 12, branch `story-v2-next`; extras from a second build in decision 284):* the eight Second Printing series are their own lists in
`content/editions/second-printing/series.json` (same ids, keys and Clearance offsets as the mirrors they replace, cards
named with their Second Printing names; seeded and checked by `scripts/build/build-card-series.mjs`, edit by hand
from now on); search reads each Second Printing card's rules text and tags (`app/shell/search-cards.ts`, the fields
added to `collectible.json`); `economy.migrateToOneCollection` (engine/economy/collection.mjs, `COLLECTION_MIGRATION` 1) is
written and tested in `tests/collection/one-collection.test.mjs` but not run for anyone: M11 calls it on load. It adds each owned
First Printing card's Second Printing twin, carries foils, sums stamp plays and wins into the twin, removes nothing,
lists renamed cards for the summary, and a second run changes nothing. Note: the cards it adds may complete Second
Printing series, which pay their completion rewards at the career's next settle.
*Follow-up (Dec 12, branch `sp-paperwork-series`):* the 49 Paperwork cards (`SP:DDB-*-PPR-*`), which were in no series and
so counted as owned by everyone, are a ninth series, **Fine Print** (`fine-print-second-printing`, "Read it before it
reads you."), opening at Clearance Level 3. The owner's answer: "I think we'll probably want to re-evaluate the packs, but
for now make it a 9th booster." A series with no First Printing original leaves out `from` and names its own
`unlockLevel`; any series may carry `boosterRules` (cards per pack, foil chance) over `content/packs.json`'s and a `look`
(its paper bag's tape and ink colours and a stamp, printed the same in both themes). Re-cutting the packs is an edit to
`series.json` alone; `--check` now also refuses a card in two series. Search finds each series by name and names a
card's series. No migration (hard beta): a career simply no longer owns the Paperwork cards until it files them.
*Original brief:* Second Printing booster series become their own lists (not mirrors); search reads the Second
Printing list and rules text; and the collection migration (section 3) is written and tested, but not yet run for
players. *Acceptance:* a test migrates a fixture career with First Printing cards, stamps and foils and checks nothing
is lost and that running it twice changes nothing.

### Stage B: flip the switch

**M11. The switch.** Set `secondPrintingPlayable: true`, remove `secondPrintingPreview`, run the collection migration
once per career on load (versioned, idempotent, with a backup of the old save in the export). Then the Phase 3 pass:
seeded balance runs per mode on the Second Printing (a new `docs/BALANCE.md` section), the per-card trial sweep, and
the owner's play reports first.
*Acceptance:* every activity's `editionFor` returns the Second Printing (the edition-policy tests with the switch on);
an old career loads with every card, stamp and foil; the full suite passes.
*Browser:* a fresh profile and an imported old profile, each through Home, Play (every mode), Story Mode, Daily Bout,
Case Files, Library, Collection and Forge, both themes, phone and desktop.
*Built (Dec 12, branch `sp-switch`):* the switch is on, the preview pick and every printing picker, banner and badge are
gone, the migration runs once on load (the save before it is kept as `paper-fu-career-v1-before-one-collection`, carried
in the save file), Story Mode v2 deals the Second Printing (`engine/story/catalog.mjs`), Kata lists the Second Printing
set only, Second Printing series open at their original's level and pay its fighter and title, and a one-time "Your
cards were reprinted" note lists the renamed cards a player owns (`content/editions/second-printing/reprints.json`). The
Job Board still deals the First Printing (it moves at M12). The balance pass is still to do.

**Done (Dec 12): Gold Star refinements are ported, see `docs/gold-stars-sp.md`.** The notes below are the plan as it was.
**Gold Star card refinements are paused (M11).** The Workshop sells no new refinement and an improved card sits out of
matches, because `app/forge/workshop-table.ts` carries refinements only to First Printing tables
(`REFINEMENTS_REACH_MATCHES` is false). What porting them to the Second Printing needs:
- *Engine hook: already there.* `SecondPrintingGame.buy` ends in `Game.buy`, which calls `refineBought`
  (`engine/game-base.mjs`): the bought copy gets `+amount` on `card.stats[stat]` (`refineInstance`,
  `engine/seat-upgrades.mjs`), and Second Printing engine cards print the same stat names (`Attack Power`, `Guard`;
  `engineCard` in `engine/game.mjs`). The opening-row placement (`refinedOpeningRow`) and the table check
  (`seatUpgradeCardProblems`: a Market card of the option's subtype with that stat) are printing-free too. To confirm
  with a test: a seeded Second Printing duel with a refinement deals the card in the opening row, the bought copy shows
  +1, strike damage and Guard read the refined stat (check `strikeDamage`/`attackPower` read `card.stats`, not the
  program's printed value), and the save replays exactly.
- *Data shape: unchanged.* The table option stays `seatUpgrades[].refinements: [{ catalogId, stat, amount }]` and the
  Workshop record stays `{ catalogId, ... }` (`app/forge/workshop.ts`), but `catalogId` must name a **Second Printing** card.
- *What changes:* `refinableCards()` (`app/forge/workshop.ts`) lists Second Printing Market Attacks and Defenses the player owns
  (`SP:` keys) instead of `app/data/cards.json`; existing refinement records (made on First Printing cards) are re-checked
  once: a record whose catalog ID is still a Market card of the same subtype with that stat in the Second Printing is
  kept, any other is refunded (its Gold Star returned) and dropped; then `REFINEMENTS_REACH_MATCHES` goes away and
  `playerSeatUpgrades` carries refinements on every table. No card-ID branching anywhere: eligibility is the rules file's
  `cardRefinement.eligible` (Market decks, subtypes Attack and Defense).
- *Tests to move:* the Workshop and seat-upgrade tests that build First Printing tables (`grep -l refinement tests/*.mjs`),
  plus the golden digests of any seeded match that carries a refinement (none on the Second Printing today).

### Stage C: retire the First Printing

**M12. Retire it for players.** Remove the printing picker (Play step 3, Settings → Play) and the Clearance Level 5
First Printing unlock; the Library has one set of cards and a bare `#cards/<id>` opens the Second Printing card of that
ID; the First Printing Kata set becomes an archive (section 4); every remaining "First Printing" label, blurb and tag
(Durability's "Second Printing" tag, Care Package's "all Common" note) goes. Old replays and postcards in flight open
on the archive rules with a small "Archive" stamp.
*Browser:* search the built site for the words "First Printing" and "printing" in the player-facing UI; none left
except the archive stamp.

**M13. Retire it in code.** Delete the classic mat (`app/play/play-setup.tsx`, `app/defense-effect-resolvers.ts`,
`app/equipment-structured.ts` and the other First Printing runtime modules), the edition policy's First Printing rules
and the preview plumbing. Freeze the First Printing card data and effect registry as `content/archive/first-printing/`
(read by replays only). Fighters and Bosses move to the Second Printing data, so nothing live reads the archive.
Replace the First Printing fingerprint tests with archive replay tests (section 4).
*Acceptance:* no live module imports the archive except the replay loader; build size drops; the full suite passes.
*Built instead (Dec 12, branch `sp-retire`, decision 331), in steps that each kept the suite green:* step 0 recorded the
Second Printing fingerprint (`engine/fingerprint.mjs`) before anything was removed; step 1 deleted the
files nothing read (downloads, FP art sources, the rules projection, the FP Kata file, FP renders in `redesign/`); the
Job Board moved to the Second Printing; step 2 deleted the classic mat (65 modules); step 3 refused stored First
Printing matches with one message (`app/play/retired-match.ts`) and removed the First Printing Library, search, kits and
Requisition Form, Card of the Day and edition picks; step 4 removed the First Printing Forge side, the in-match
inspector's cross-printing fallback, the Ladder's First Printing runs and every First Printing game build and engine
module; step 5 moved the economy onto Second Printing data (`series.json` with its own levels, `migration.json` for
older saves) and trimmed the card data to the base the Second Printing builds on (fighters, canonical starters, their
effect records, the Breakthrough requirements). **No archive:** M12's "Archive" stamp and M13's frozen
`content/archive/first-printing/` were dropped (lead's call on the owner's word); First Printing replays and postcards
show "This match was played with retired cards and can't be replayed."; a First Printing career still migrates on load.

---

## 3. What players keep, and how

| Kept | Today | After the cut-over |
|---|---|---|
| **Collection** | First Printing cards by catalog ID; Second Printing cards as `SP:<id>` | Every First Printing card owned becomes the Second Printing card with the same catalog ID (every one of the 597 has one: 309 same name, 288 renamed). A career owns the union. Renamed cards get a one-time "Your *Cranium Fortress* is now *Hard-Hat Complaint Box*" note in the migration summary. |
| **Starter kits** | First Printing kits | Kits are re-pointed at the Second Printing cards of the same IDs; the rewritten starters are issued on day one. |
| **Card stamps** | plays and wins per key | First Printing usage is added into the same ID's `SP:` entry (plays and wins summed), so no card loses a rung it reached. |
| **Foils and Gold Seals** | per key | A First Printing foil becomes the Second Printing foil of the same ID. |
| **Forge designs** | First Printing card shapes | Converted to Second Printing programs where every effect maps (M7); the rest stay in the binder, marked "needs reforging", with their art, name, stamps and history, and can be reforged free. Shared codes keep opening: a First Printing code opens as a read-only archive card. |
| **Replays** | setup plus decisions, stamped printing | Keep playing back on the frozen archive rules (section 4). |
| **Kata progress** | solves per problem, one reward ladder | Every First Printing solve still counts toward the ladder; the problems stay in an archive tab. |
| **Career stats** | Merit, Clearance Level, belts, fighter records, Story Mode, Personnel | Printing-free today; unchanged. History rows keep the printing they were played in. |
| **Story Mode runs in progress** | stamped printing | Finish in their printing; new runs deal the Second Printing. |
| **Postcards in flight** | stamped printing | Finish on the archive rules; new invites deal the Second Printing. |

The migration is one versioned step on the career save (`CAREER_SCHEMA` in `engine/economy/collection.mjs`), run on load,
idempotent, and the pre-migration save is kept in the profile export so it can be restored.

---

## 4. The hard parts

**The 18 First Printing Kata Problems.** They are positions built from First Printing cards, and decision "Kata Problems
stay on the First Printing for good" made them permanent. Options:
- **A. Archive tab (recommended).** Keep them playable on the frozen archive rules behind a quiet "Archive" tab; solves
  keep counting; no new First Printing problems. Cheapest, loses nothing.
- **B. Port them.** Rebuild each position with Second Printing cards and re-solve it. Many would become different
  puzzles, because 288 IDs are different cards. The 18 Second Printing problems already exist; this would make 36.
- **C. Retire them.** Remove the tab, keep the solves on the ladder. Simplest for players; a puzzle fan loses 18 puzzles.

**Old replays.** A replay is a seed plus decisions, so it needs the rules it was played under. Options:
- **A. Frozen archive rules (recommended).** Keep the First Printing data and effect registry as a read-only archive
  that only the replay loader reads. `SecondPrintingGame` already extends the shared `Game` core, so the core stays
  either way.
- **B. Bake replays.** Convert each stored replay once into its recorded event log and play that back without an
  engine. Lets the archive go entirely, but loses "take over from here" on old replays.
- **C. Drop them.** Not recommended.

**The First Printing fingerprint tests.** `npm run engine:fingerprint` (Quick Duel, `faa460963bf8e556baf2bbbc`), the
Boss Blitz digest (`tests/boss-blitz-engine.test.mjs`, `74ea50f6f4a1f9fd1e55b017`), the six pinned Quarterly Review
weeks and the First Printing Kata solves guard the First Printing against accidental change. Until M13 they stay as
they are: they are what proves old replays still replay. At M13 they become **archive replay tests**: a fixed corpus of
recorded First Printing sessions (Quick Duel, Boss Blitz, a Story bout, a postcard) must replay to the same result, and
a **Second Printing fingerprint** (a new `--edition=second-printing` option on the same script, recorded at M11) becomes the
main regression guard.

**Shared catalog IDs.** The Second Printing reuses First Printing IDs for different cards. Any lookup that forgets the
printing shows the wrong card (the mat had this bug for 248 IDs). After M13 there is only one catalog, so the class of
bug disappears; until then, M2 closes the known places and a test per view keeps them closed.

---

## 5. Risks

1. **Save migration loses something.** Mitigation: versioned, idempotent migration; pre-migration copy kept in the
   export; a fixture career test (M10) with every kind of item.
2. **Balance.** `docs/BALANCE.md` measures the First Printing; the Second Printing has had per-card trials, not a
   per-mode balance pass. Mitigation: M11's seeded balance runs before the switch ships, owner play reports first.
3. **Weaker computer opponents.** Bots score cards by stats, not programs. Mitigation: M8 before the switch.
4. **Renamed cards confuse collectors.** 288 IDs carry a new name. Mitigation: the migration summary lists them; the
   card dossier shows "formerly *X*" for one season.
5. **Other teams' work in flight.** Story Mode v2, saves and unlocks, the Forge and auto-battle are being built in
   other worktrees and touch the same pages. Mitigation: each milestone rebases on `origin/main` and keeps the
   printing stamp contract (`edition` on setups and runs).
6. **The Job Board and the Forge are the biggest pieces.** If they are not ready, the switch can still flip with those
   two activities on the First Printing (their rule stays `"first-printing"`), and retirement (M12) waits for them.
7. **Shared tables change for everyone at once.** The Daily Bout and Weekly Incident move on the switch day; their
   history keeps each result's printing.

---

## 6. Questions for the owner

1. **Drop the "First Printing at Clearance Level 5" plan** and retire it completely after the switch? *Recommended: yes*
   (your Dec 11 message).
2. **The 18 First Printing Kata Problems:** archive tab, port, or retire? *Recommended: archive tab.*
3. **Old replays:** frozen archive rules, baked reels, or drop? *Recommended: frozen archive rules.*
4. **Tag Team and Free-for-All:** move before the switch (M9), or let them deal the First Printing for a while after it?
   *Recommended: move first, so there is never a mixed week.*
5. **Job Board:** rethink first (it unlocks at Clearance Level 8), then move? *Recommended: yes.*
6. **Starters (M1):** deal the rewritten 15-card starter deck (five Bad Habits) as built, or try the variant from the
   September starter experiment (three Bad Habits plus two new starter cards)? *Recommended: as built; revisit in Printing 2.5
   (`docs/printing-2.5-rules-candidates.md`).*

# Boss fights on the Second Printing: stage 1 plan

Status: **engineering plan** (Dec 7); **step 1 built** (see "Step 1 as built"); **step 2 parts 1 and 2 built** (see "Step 2 as
built"); **step 3 built** (see "Step 3 as built"; since step 2 part 2 every Boss card runs and the gate is open, so Boss
fights deal the Second Printing wherever the edition policy deals it). Owner approval: "Yes, go ahead and do so, just know that this will be a work in
progress for a while as it will require staged changes (example, the bosses will change down the road)." The edition
switch (`secondPrintingPlayable` in `content/edition-policy.json`) stays **off**. Flipping it is the owner's call.

## For the owner, in plain English

**What this is for.** Today every boss fight (Boss Blitz in Play, the Story Mode act elites and the finale, the Case
Files and the Quarterly Review) deals the First Printing, even for a player who picked the Second Printing. The Second
Printing engine only knows Quick Duel. Stage 1 teaches it boss fights, so these activities can follow the switch when you
flip it.

**What stage 1 delivers.**

1. **A boss "host" on the Second Printing engine.** It seats a Boss, deals its stage (Rival, Mini-Boss, Final Boss),
   reveals its Arsenal, runs its phases and telegraphed Attacks, and pays out stage rewards, exactly as the boss encounter
   contract (`docs/boss-encounter-contract.md`) describes. It runs any boss described by data. It never looks at a boss's
   name or card number, so when you redesign the bosses, the new ones are a data change, not new code.
2. **Today's 45 boss cards as the first set of data.** Their Second Printing text is already written (for example, Boss
   Defense cards now say "reduce damage by up to 3", which matches your decision 52). Only 1 of the 45 runs today. Stage 1
   teaches the engine the general pieces those cards use. It does not tune them, rewrite them or change any card's text.
   A few cards raise rules questions only you can answer. They are listed at the end.
3. **The activities, ready for the switch.** Boss Blitz, Story Mode's elites and finale, the Case Files and the Quarterly
   Review learn to deal the Second Printing. With the switch off, nothing changes for anyone. When you turn it on, they
   follow it like Quick Duel does today.

**What waits for the boss redesign.** The bosses themselves: names, rules, art, Arsenal cards, the Personal and
Legendary Arsenal families, phase stories and telegraph lines. Any balance tuning of boss fights also waits, because tuning
today's bosses would be thrown away. Stage 1 only makes sure that whatever bosses you design later run without new code.
The checks it adds (every boss piece runs, every Case File and Story elite builds a fight) will tell the redesign straight
away if a new boss needs something the engine cannot do yet.

**What you will see.** Nothing until step 3 is done, and with the switch off, nothing even then. A player who previews the
Second Printing could get Second Printing boss fights once step 3 lands. See question 5 for whether you want that.

**Your decisions** are at the end (six questions). Steps 1 and 2 can start without them. A card waiting on an answer stays
off the table and is shown as waiting in `content/editions/second-printing/COVERAGE.md`.

---

## Where things stand (Dec 7, `origin/main` at `cb45d85`)

- **First Printing Boss Blitz** is `BossBlitzGame` (`engine/boss-blitz.mjs`), a subclass of the core `Game`. It holds the
  Boss seat, stage plan, Profile draw by Stage Fit, Arsenal reveal loop, Boss Guard, targeting, Enrage, stage victory and
  the encounter hooks (`engine/bosses/boss-encounter.mjs`). Profile Boss Rules are hooks keyed by First Printing resolver names
  (`boss.profile.blockDefense` and others), and Techniques read First Printing structured effects.
- **The Second Printing engine** is `SecondPrintingGame` (`engine/game.mjs`), another subclass of `Game`.
  `createSecondPrintingData` deals only Market cards, Locations and Learned Combos whose whole program runs. Boss pieces
  are never dealt, and `engineCard` keeps no Profile ATK/DEF/Speed, Boss Guard or Stage stats.
- **Coverage** (`node scripts/build/build-cards.mjs`, regenerated for this plan with no changes): of the 45 boss
  cards, **1 runs** (*Ceiling-Fan Incident*, `DDB-BAT-CORE-002`) and 44 are blocked. The blockers fall into the groups
  in step 2.
- **The policy.** `secondPrintingModes` is `["quick-duel"]`. Story Mode already asks for its printing in the
  `dojo-drama` mode (`runEdition` in `app/story-mode.ts`), and the Case Files go through `matchTable("case", ..., "dojo-drama")`,
  so both follow the policy as soon as `dojo-drama` is listed. The Quarterly Review is a Quick Duel against a 250 HP
  fighter (`app/today/quarterly-review.ts`). It stays on the First Printing (`weekly`, rule `"first-printing"`, waits for
  `quarterly-review`) because its Equipment is drawn from the First Printing catalog.
- **Second Printing boss text already settles four issues from the retired Boss Blitz review (git history: `docs/boss-blitz-review.md`):** Stage cards use "the
  paired Boss Profile's stats and Boss Rule, never Character abilities" (review issue 1). Boss Guard is "reduce damage by
  up to N" (issue 2, decision 52). The Final Boss pays the normal KO XP (issue 3, decision 53). Captain Cone, Chief
  Inspector Buffer, Chairman Foldwell, Madam Misdemeanor and Director Clipwell have new Boss Rules that no longer depend on
  zone-change events, Equipment readiness timing or "the active player" (issues 5 to 7).

## Principles for all three steps

- **One engine, one boss host.** The boss rules that do not depend on the printing are written once and shared by both
  printings. The First Printing keeps playing **move for move as today**. Step 1 proves this with a digest of seeded
  Boss Blitz games taken before the change.
- **Rules in data, generic resolvers.** Stage numbers come from the Stage card's program (`retainedCoreBossStage`
  `stageStats`), Profile rules from the Profile's program, Arsenal behaviour from each card's program, and encounters
  from contract data. Nothing branches on a boss or card ID or name. A program may only name a condition or procedure that
  the engine has registered in its vocabulary (`engine/effects/effect-program.mjs`). Anything else is a reason the card does not
  run, reported in COVERAGE.md.
- **Deterministic.** Every random choice (Profile draw, Arsenal shuffle, co-op target ties, the Quarterly Review's
  Equipment) uses the game's seeded RNG. A boss session is `setup + decisions` and replays exactly.
- **Clean code** (`martin-clean-code`): small single-purpose modules, no flag arguments, names in the game's own terms
  (Boss seat, Boss Guard, Arsenal, stage), one level of abstraction per function. Fix the First Printing's resolver-name
  `if` chain (Open/Closed) only where the step already moves that code.
- **Each step ends green:** `npm test` and `npm run build`, then one commit. Never pushed or rebased by the step.

---

## Step 1: the Second Printing host runs the boss encounter contract

**Goal:** a `SecondPrintingBossGame` that seats a Boss, plays planned stages and runs encounter phases, intents and
counters, with stage, Profile, Technique and Boss Guard behaviour supplied by hooks, and tested on the real engine with
seeded games.

### 1a. Split the boss host from the First Printing rules

- New `engine/bosses/boss-seat.mjs`: `withBossSeat(Base, bossRules)`, a class mixin (the same pattern as `withStatusEffects` in
  `engine/arena-rules.mjs`) holding the printing-neutral parts of today's `BossBlitzGame`. That means `planStages`,
  `chooseProfiles` / `randomProfiles`, `createBoss`, `loadStage`, the encounter methods (`startEncounter`, `enterPhase`,
  `telegraph`, `checkEncounterPhase`), the seat overrides, `advanceAutomaticEvents`, the Boss Turn loop
  (`stepBossTurn`, `bossTarget`, `drawArsenal`, `revealUntilAttack`, `endBossTurn`), `defeatBoss`, `checkModeWinner` and
  `result`.
- `bossRules` is a small strategy object, one per printing, answering only what differs:
  - `stageRules(game, stage)`: HP, co-op HP, Attack bonus, Attacks per turn, Enrage, KO XP, victory heal and target policy;
  - `arsenal(game)`: the card instances that make up the shared Arsenal;
  - `revealTechnique(game, card, target)` and `placeGuard(game, card)`;
  - `guardAgainst(game, attacker, card, zone)`: the Boss Guard step of a strike against the Boss;
  - `profileEvent(game, type, event)`: the Profile's Boss Rule hearing one engine event (strike declared, strike resolved,
    Block, card played, Market purchase, Equipment readied or exhausted, Boss Guard placed or replaced, Boss Turn begins).
- `engine/boss-blitz.mjs` becomes `BossBlitzGame = withBossSeat(Game, FIRST_PRINTING_BOSS_RULES)`. Today's resolver-name
  hooks move into that rules object as a table keyed by resolver (`boss.profile.kataDefense` and the others). Same
  behaviour, same RNG calls in the same order.
- **Proof that the First Printing did not move:** before touching the code, record a digest (as `npm run
  engine:fingerprint` does) of seeded Boss Blitz games: solo, co-op, a one-stage `stagePlan`, chosen `bossProfiles`, and
  the encounter fixture in `tests/engine/boss-encounter.test.mjs`. Add it to `tests/boss-blitz-engine.test.mjs`. The digest
  must be the same after 1a. `tests/engine/game-modes-engine.test.mjs`, `tests/story-mode-*.test.mjs` and
  `tests/shell/case-files.test.mjs` stay green unchanged.

### 1b. Deal boss pieces in Second Printing data

In `createSecondPrintingData`:

- Boss subtypes (`Boss Attack`, `Boss Defense`, `Boss Technique`, `Boss Profile`, `Boss Stage`) are dealt into a boss
  pool when their whole program runs, the same test as every other card. They are never dealt to the Market. `engineCard`
  gives them a `Boss Arsenal` deck (not `Item Deck`). It also keeps the printed values the host reads: Profile `ATK`,
  `DEF` and `Speed`, Boss Defense `Guard` and `Reduce damage`, and Boss Attack `Attack Power`.
- `support` keeps reporting why each boss piece does not run, so COVERAGE.md lists them like any other card.
- A pure `bossReadiness(data, stagePlan?)` returns the reasons a boss fight cannot be dealt yet: a stage without a
  running Stage card, a stage with no running Profile that fits it, or an Arsenal smaller than the definition's
  `arsenal.size`. `scripts/build/build-cards.mjs` writes it into COVERAGE.md as a "Boss fights" section. Step 3's
  gate reads the same function.

### 1c. `SecondPrintingBossGame`

New `engine/bosses/boss-game.mjs`: `SecondPrintingBossGame = withBossSeat(SecondPrintingGame, SECOND_PRINTING_BOSS_RULES)`.

- **Seat plumbing the Second Printing needs:**
  - the status ledger (`createStatusLedger`) gains a seat when the Boss is added (today it is sized before the Boss
    exists);
  - the Boss never gains Momentum, is never offered a Learned Combo draft and is not watched for Breakthroughs;
  - durability never touches the Boss (it has no Equipment);
  - Locations hear Boss strikes as scene events like any other strike.
- **Stage hook:** `stageRules` reads the planned stage's Stage card program (`procedure retainedCoreBossStage`,
  `stageStats`, `koXpAward`, `activeFighterVictoryHeal`, `targetPolicy`). The definition's stage list
  (`modes["dojo-drama"].boss.stages`) still gives the ladder order, the Stage Fit word and the `stageCard` ID. If a Stage
  card and the definition disagree, the game refuses to start and says so. Today's Second Printing Stage cards print the
  same numbers as the definition. `retainedCoreBossStage` becomes a registered host procedure (descriptive: the host
  performs it), which makes the 3 Stage cards run. This is step 1 of COVERAGE.md's unlock order.
- **Reveal loop:** `procedure resumeScenarioArsenalReveal` (every Technique's "Continue revealing") is registered as the
  host's existing loop. A Technique resolves its `onPlay` program with the Boss as actor and the Attack's planned target
  as "opponent", then goes to the Arsenal discard.
- **Boss Guard hook:** a Boss Defense card becomes the face-up Boss Guard. `procedure coreBossGuardDamageReduction` is a
  host procedure with a reduction budget for the next matching Attack, shared by its repeat strikes. It applies after
  the Attack/Defense comparison and strike bonuses, before Barrier, and the Guard is discarded once that whole Attack
  resolves (decision 52, DDB-RUL-117). Guard placement and replacement are host events that Profiles and Boss Defense
  programs can hear.
- **Profile hook:** the Profile card's program is an ongoing source owned by the Boss seat. The host runs its triggers
  (`afterResolve`, `onBlock`, `onHit`, `passive`, `onAttackDeclared`) on the events listed under `profileEvent`, with the
  Boss as actor. The interpreter's existing `limit`, `conditions` and `then` handle the rest.
- **Boss Attacks** go through the Second Printing strike pipeline unchanged (statuses, Barrier, Laminate, Reversals,
  Reaction Items). Their own programs run like a player's Attack card's, with the Boss as actor.
- **Encounter contract:** unchanged and shared. `validateEncounter` checks Arsenal IDs against the dealt printing's
  catalog, so an encounter naming a card that does not run in the Second Printing is refused with a clear reason.

### 1d. Tests (`tests/engine/bosses.test.mjs`)

Real engine and real Second Printing player cards. The Boss Arsenal and Profile are a **test fixture** (fixture IDs,
programs written only in today's runnable vocabulary, not a shipped boss), the same approach as
`tests/engine/boss-encounter.test.mjs`. The three real Stage cards and *Ceiling-Fan Incident* run from step 1, so the fixture
uses them.

- A solo three-stage ladder and a co-op ladder play to a finish from fixed seeds. The winner, rounds and event log are
  the same on every run.
- `setup + decisions` replays move for move (the same check as `tests/mat/engine-session.test.mjs`).
- Stage hook: HP, Attack bonus, co-op Attacks and Final Boss Enrage come from the Stage card. Changing the fixture's
  `stageStats` changes the game, which proves no stage number is hard-coded.
- Encounter: phases enter at their thresholds and never go back, telegraphed intents name the Attack that comes, and
  `counter` damages or exposes the Boss. This runs on the story finale's encounter data (`content/story/story-mode.json`).
- Boss Guard: the budget is shared across repeat strikes and applied before Barrier, the Guard is discarded after the
  matching Attack and left in place on a mismatch, and replacement fires the host event.
- Seat plumbing: statuses can land on the Boss without crashing, and the Boss gains no Momentum, no draft and no XP.
- `checkInvariants()` is clean after every action of a whole seeded game.

**Done:** First Printing digest unchanged, the Second Printing boss host plays seeded fixture ladders, and
`retainedCoreBossStage` and `resumeScenarioArsenalReveal` are registered. COVERAGE.md shows the Stage cards running.
`npm test` and `npm run build` green. One commit.

### Step 1 as built (Dec 7)

- **Files.** `engine/bosses/boss-seat.mjs` (`withBossSeat`, the shared seat), `engine/boss-blitz.mjs` (`FIRST_PRINTING_BOSS_RULES`,
  the Profile Boss Rules as a table keyed by resolver), `engine/bosses/boss-procedures.mjs` (the three host procedures and
  their exact shapes), `engine/bosses/boss-game.mjs` (`SECOND_PRINTING_BOSS_RULES`, `SecondPrintingBossGame`,
  `bossReadiness`), tests in `tests/engine/bosses.test.mjs` with the fixture
  `tests/fixtures/second-printing-boss-fixture.mjs`.
- **Coverage.** Before: 481 run, 113 blocked; boss cards 1 of 45. After: 484 run, 110 blocked; boss cards 4 of 45 (the
  three Stage cards and *Ceiling-Fan Incident*). COVERAGE.md has a "Boss fights" section from `bossReadiness`.
- **The First Printing did not move.** The Boss Blitz digest in `tests/boss-blitz-engine.test.mjs`
  (`74ea50f6f4a1f9fd1e55b017`, recorded before the split) and the Quick Duel fingerprint (`faa460963bf8e556baf2bbbc`)
  are unchanged. Second Printing Quick Duels play the same too (the four new Boss cards are dealt only to Boss pools).
- **Differences from the plan above.**
  - Boss Guard placement is the same in both printings, so it is the seat's (`replaceGuard`, which tells the Profile
    `bossGuardPlaced`), not a `placeGuard` rule. `guardAgainst` takes `(game, card, zone)`.
  - `coreBossGuardDamageReduction` is registered too (the fixture's Boss Guard needs it); the six Boss Defenses still
    wait for their riders (step 2). A Boss Defense's own program is not run when it is placed yet: only its Boss Guard is
    read, and a Boss Defense that prints any other operation is not dealt (see Review below).
  - The Profile hears: the Boss's own strike (passive and onAttackDeclared, in that strike's context); every other
    fighter's strike as it is declared (a new `attackDeclared` seam in `SecondPrintingGame`); every resolved strike
    (onHit or onBlock, then afterResolve); and the seat's other events (afterResolve). What a Profile does to *another*
    fighter's Attack (`eventAttack`) waits for step 2, group D.
  - The Boss never draws (shared seat: a Rush Order on the Boss draws nothing). A status that expires at a Hide stays on
    the Boss until it is removed or ticks out, until question 1 is answered.
  - The browser's runtime pack (`runtime.json`) still leaves Boss pieces out; step 3 adds them with the session plumbing.
- **Found while building, fixed in review.** *Ceiling-Fan Incident*'s "a Defense card played against this strike gets
  -1 Guard" was worked out but not applied: an Attack's `onDefenseDeclared` program runs where its Attack Power is final,
  after the core had already counted the Attack's Guard changes. The core strike now asks the ruleset for that answer
  (`trainingGuardFromAttack`, an optional seam the First Printing does not define, so its fingerprint and Boss digest do
  not move), and the Second Printing holds the Guard change its `onDefenseDeclared` run made. Both halves of the card
  are tested.
- **Review (Dec 7).** First Printing Boss digest recomputed independently on `origin/main`'s code: the same
  `74ea50f6f4a1f9fd1e55b017`. Added:
  - a test that plays a Boss the code has never seen, described only by data (a two-stage ladder with its own stage
    ids, titles and Stage Fit words, its own Stage cards, a 20-card Arsenal and Profiles that fit only those stages),
    solo and co-op, deterministic, invariants clean;
  - an honesty check (`bossHostReasons` in `engine/bosses/boss-procedures.mjs`, used by dealing and by COVERAGE.md through
    `programReasons`): a Boss Stage, Defense, Technique or Profile whose program holds an operation the host never
    reaches (a Boss Defense rider, a Technique trigger other than `onPlay`, a Profile trigger outside
    `BOSS_PROFILE_TRIGGERS`) is not dealt and is reported, instead of being dealt and silently skipped. Step 2 must teach
    the host to run Boss Defense riders before those six cards can run.

---

## Step 2: program and unlock the boss cards that fit the generic contract

**Goal:** every boss card whose rules need only generic pieces runs, through vocabulary entries in
`engine/effects/effect-program.mjs` and host methods in `engine/bosses/boss-game.mjs`. Card text and programs are **not**
edited, and no card is tuned. Where a program names a narrow condition (for example `targetHasFeetArmor`), the engine
registers it as a named instance of a parameterised generic one (an Equipment-in-slot test). The authors may write the
general form later. The engine never checks which card is asking.

Work in COVERAGE.md's unlock order. Rebuild the pack (`node scripts/build/build-cards.mjs`) after each group and add
a trial per newly running card (`content/editions/second-printing/trials.json`, run by `engine/card-trials.mjs`).

### The pieces, grouped (blocked reasons from `coverage.json`)

| Group | Engine pieces | Cards it serves |
|---|---|---|
| **A. Host procedures** (the Boss host performs them; programs describe them) | `discardFaceUpBossGuard`, `armNextBossAttackPower`, `armNextBossAttackPiercing`, `modifyBossProfileDEF`, `markEachPlayerNextAttackAgainstBoss`, `removeBarrierFromEachActivePlayerFighter`, `twoSidedInspectionScreen`, `returnRouteBossAttackPower`, `flagEventPlayerUntilHonor` | Boss Techniques, Boss Defenses, Profiles 003, 007, 009, 010, Attacks 005, 016 |
| **B. Boss event conditions** | `eventTargetIsSourceBoss`, `eventIsBossAttack`, `eventIsPlayerAttackAgainstBoss`, `eventIsAttackConsumingSourceBossGuard`, `sourceIsFaceUpBossGuard`, `sourceIsMatchingBossGuardForEventAttack`, `sourceReplacedAsFaceUpBossGuardByNewBossDefense`, `eventIsBossGuardReplacement`, `firstBossGuardReplacementThisRound`, `firstBossAttackBlockThisRound`, `hasFaceUpBossGuard`, `faceUpBossGuardZone`, `previousBossAttackDeclaredZoneThisBossTurn`, `teamAttackCardOrdinalAgainstBossThisRound`, `eventPlayerAttackOrdinalAgainstBossThisRound`, `declaredZoneMatchesEventPlayerFirstAttack`, `firstKataPlayByEventPlayerThisRound`, `eventCardType`, `eventControllerSide`, `eventAttackHasFlow`, `actualStrikeHpLoss`, `eventIsCompletedPlayerMarketPurchase`, `actualFocusPaidForEventPurchase`, `targetControllerHasLargeMarketPaymentFlag`, `recordedTargetConscious`, `recordedAttackerConscious`, `recordedDefenderConscious` | Every Profile, every Boss Defense, Attacks 005, 007, 014, 015, 018 |
| **C. Facts about the target** (also wanted by blocked Learned Combos) | `targetHasFeetArmor` / equipment in a slot, `targetOccupiedHands`, `targetPermanentEquipmentCount`, `targetControllerHandSizeAtDeclaration`, `targetTempoUsed`, `targetControllerInitiateBegunThisRound` | Attacks 001, 003, 004, 011, 013, 020; Profile 006 |
| **D. Shape and option extensions** | limits shared by `boss+catalogId`, `eventPlayer+catalogId`, `eventDefendingPlayer+catalogId`; `applyStatus` / `loseHP` / `removeStatus` on a recorded fighter; `modifyAttackPower` options `check`, `eventAttack`, `maximumFromSource`, `duration`, `strike: each`; `piercing` option `check`; `heal` option `cap`; `discard` by the target's controller; native `combat.dealDamage`, `combat.modifyDefense`, `core.moveCard`, `economy.modifyCost`; `bottomDeck` options; the `actingController` choice wrapper | Most boss cards, as their last missing pieces |
| **E. Wider engine pieces** | `exhaustRecordedTargetEquipmentSlot`, `capCurrentStrikeDamage`, `ignoreGuardComponent`, `nextPaidMarketPurchaseSurcharge`, `preventRecordedFighterNormalReversal`, `revealAndDiscardRecordedDefenderHandCard`, `preventNextVoluntaryInitiateTagByRecordedFighter`, `directHPToOtherActivePlayerFighters`, `drawForRecordedDefendingController` | Attacks 001, 003, 006, 008, 009, 010, 012, 014, 017, 019, 020 |

Groups A and B are boss-only and live in the boss host. Groups C to E are general engine vocabulary, so they also help
the blocked Learned Combos and Locations. Each needs its own engine test that does not name a boss card.

### Cards that fit the generic contract (no owner decision needed)

- **Boss Stage (3):** run after step 1.
- **Boss Techniques (6):** 001 *Final-Notice Bell* (but see question 2 on "Enraged"), 002 *Unscheduled Repair Break*,
  003 *Compulsory Demonstration*, 004 *Emergency Air-Horn Drill*, 005 *Two-Sided Inspection Screen*, 006 *Return-Route
  Drill*.
- **Boss Defenses (6):** 001 to 006. Each is a Guard budget plus one rider. 003 (*Self-Addressed Torso Envelope*) and 005
  (*Ribbed-Inbox Baffle*) read "If the Attack is Blocked", where Blocked means zero actual HP loss to the Boss (the
  Second Printing glossary's meaning, as its Barrier rule prints it).
- **Boss Attacks (20):** all of them, once groups C to E land. 017 *Parallel-Track Roundhouse* does nothing in solo
  ("each other active player fighter"), as printed.
- **Boss Profiles:** 002 Captain Cone, 003 Chairman Foldwell, 004 Chief Inspector Buffer, 005 Director Clipwell, 006 Lord
  Leasehold, 007 Madam Misdemeanor, 008 Sister Cinder, 009 Snack-Fu 5000 and 010 The Warranty Void. 004 and 005 apply
  statuses to *players*, which the status layer already handles.

### Cards that need an owner rules decision

- **Profile 001, *Archive of Practical Fighting Wisdom*:** it gives the **Boss** Barrier. More generally, player cards
  apply statuses to the Boss, and the Second Printing statuses are written for a fighter with a hand, Focus and a Hide.
  See question 1. Until it is answered, statuses on the Boss work only where their text needs nothing the Boss lacks
  (Ink Blot and Scorch Honor ticks, Speed and DEF changes, Barrier with its printed expiry).
- **Technique 001, *Final-Notice Bell*:** "+2 if the solo Final Boss is Enraged". See question 2. It runs with the
  Stage card's Enrage only until then.

### Tests and done

- One engine test per new vocabulary entry, written against fixture cards (never a boss ID).
- One trial per newly running boss card (`trials.json`), so a later rewrite that breaks a card fails a test.
- A seeded whole-ladder test on the **real** boss pieces (solo and co-op) once `bossReadiness` is empty for the full
  ladder. Until then it is skipped and reports the readiness reasons, which keeps the remaining work visible.
- `npm test` and `npm run build` green. Commit per group (A, B, C, D, E), so each commit is small and reviewable.

### Step 2 as built, part 1 (Dec 7)

- **Coverage.** Before: 484 run, 110 blocked; Boss cards 4 of 45. After: 514 run, 80 blocked; Boss cards 34 of 45: all 3
  Stage cards, all 6 Techniques, all 6 Defenses, 9 of 10 Profiles and 10 of 20 Attacks. No other card changed.
  `bossReadiness` now says only "Boss Arsenal cards that run: 22, the ladder needs exactly 32" (every stage has a running
  Profile).
- **Files.** `engine/bosses/boss-conditions.mjs` (the Boss conditions and their fields), `engine/bosses/boss-marks.mjs` (the marker
  ledger: pure functions over a saved array), `engine/bosses/boss-procedures.mjs` (nine more host procedures, each an exact
  shape, and the one host card move), `engine/bosses/boss-game.mjs` (`BOSS_FACTS` answers each Boss condition,
  `PERFORMED` does each procedure; the Boss's ongoing sources), `engine/effects/effect-program.mjs` (the generic vocabulary).
- **The Boss's ongoing sources** are its Profile and its Boss Guard: the face-up one, plus the one an event is about (the
  Guard an Attack spent, the Guard a new one replaced). They join the Boss's own strikes and hear every declaration,
  strike and seat event, so a Boss Defense's rider runs exactly like a Profile's Boss Rule.
- **Markers** ("the next Boss Attack gets +1", "until Honor the Boss gets +1 DEF", "each player's next Attack against the
  Boss") live in one ledger. "Until the next Honor" means while the round it was made in lasts; "this Boss Turn" while
  that Boss Turn lasts. A card's new marker replaces its own old one, which is how "does not stack with itself" reads.
- **Generic vocabulary** (any card may use it): `recordedTarget/Attacker/DefenderConscious`,
  `targetPermanentEquipmentCount`, `targetControllerHandSizeAtDeclaration` (recorded as the Attack is declared),
  `targetTempoUsed`, `targetControllerInitiateBegunThisRound`; limits shared by `boss+catalogId`, `eventPlayer+catalogId`
  and `eventDefendingPlayer+catalogId`; `targetFighter` on `loseHP` and `removeStatus`; `oncePerWholeAttack`;
  `modifyAttackPower` with `eventAttack` (held for the Attack the source heard declared), `strike: each`,
  `maximumFromSource`, `check: finalCombatCalculation`; `heal` capped at `stageMaxHP`; `loseHP` labelled
  `combat.dealDamage`. One optional core seam, `attackFlowDecided`, tells a ruleset whether an Attack has Flow (the First
  Printing does not define it).
- **Tests.** `tests/engine/boss-cards.test.mjs`: one test per running Boss card (31), each playing the real card
  inside the fixture Boss, plus seeded solo and co-op games with every running real Boss card. Vocabulary tests on
  fixture programs in `tests/engine/effect-program.test.mjs`. The fixture Boss now leaves out every real Profile and Arsenal card
  a test does not keep, so the step 1 tests do not move as more real cards run. Boss cards have no entry in
  `trials.json`: the card trials play Quick Duels, where Boss cards are never dealt. The per-card tests stand in for them
  until a Boss trial harness exists.
- **The First Printing did not move.** Boss Blitz digest `74ea50f6f4a1f9fd1e55b017` and Quick Duel fingerprint
  `faa460963bf8e556baf2bbbc` unchanged.
- **Still blocked (11), and why.**
  - Profile 001 *Archive*: `eventCardType`, `eventControllerSide`, `firstKataPlayByEventPlayerThisRound` are not
    registered. They are easy, but the card gives the Boss Barrier, and Barrier's expiry on a Boss is question 1, so it
    stays off the table until that is answered.
  - Attacks 001 and 003: `targetHasFeetArmor` / `targetOccupiedHands` and `exhaustRecordedTargetEquipmentSlot` (group C/E).
  - Attacks 006, 008, 009, 010, 012, 014, 017, 020: one group E procedure each (`capCurrentStrikeDamage`,
    `nextPaidMarketPurchaseSurcharge`, `ignoreGuardComponent`, `preventRecordedFighterNormalReversal` with the
    `actingController` choice wrapper, `revealAndDiscardRecordedDefenderHandCard`,
    `preventNextVoluntaryInitiateTagByRecordedFighter`, `directHPToOtherActivePlayerFighters`,
    `drawForRecordedDefendingController`); 006 also needs a discard by the target's controller.
- **Read as printed, worth knowing.** "If this strike is Blocked" on a Boss Attack's own program (*Elevator-Door Elbow*)
  uses the interpreter's existing `attackBlocked`: no HP lost **and** a Defense card played. A Boss Rule or Boss Guard
  hearing a strike counts any strike with no actual HP loss as Blocked (the glossary's meaning). Whether a player's DEF
  alone "Blocks" for an Attack's own text is a pre-existing interpreter choice this step did not change.
- **Differences from the plan above.** Profile 001 stays blocked (question 1). Technique 001 runs with the Stage card's
  Enrage (question 2). The groups were not committed one by one: the Boss cards need pieces from several groups at once,
  so part 1 is one commit (A, B, D and the C conditions the running cards use).
- **Review (Dec 7).** No ID or name branching found; the First Printing digest and fingerprint are unchanged; coverage
  regenerates with no change. Fixed and tested:
  - *A Boss described by data needs no code.* A new test plays seeded solo and co-op games with every running Boss card
    renamed (new catalog IDs and names, same programs) and checks that the event log, mapped back, is identical.
  - *"Recorded attacker / defender" now means that fighter.* It used to mean "the event's other fighter", which is right
    for today's cards (they use it only when a player struck or was struck) but would hit the wrong fighter for a
    redesigned Boss Rule that reads the attacker of a Boss Attack. The host now records the event's attacker and
    defender; the conditions read them, and a status, HP loss or removal aimed at a recorded fighter who is the Boss
    itself reaches no one instead of landing on the player.
  - *Player flags are generic.* `targetControllerHasFlag` (with a `flag` field) reads any flag that
    `flagEventPlayerUntilHonor` leaves; `targetControllerHasLargeMarketPaymentFlag` is a named instance of it, so a
    redesigned Boss can name its own flag without engine work.
  - *A Boss procedure may not carry its own limit* (it would be checked but never spent); the conditional around it does.
  - Left as is: "the solo Final Boss" for Technique 001 means the last stage of the planned ladder, the reading the seat
    already uses for stage rules (question 2 is still open). `turnBegunThisRound` answers false during Honor.

### Step 2 as built, part 2 (Dec 7): the whole Arsenal and *Archive* run; the gate is open

- **Coverage.** Before: 514 run, 80 blocked; Boss cards 34 of 45. After: 526 run, 68 blocked; Boss cards **45 of 45**
  (all 20 Boss Attacks, all 10 Profiles). One Location also runs (*Executive Skybridge Queue*, below). `bossReadiness`
  and every fight Story Mode and the Case Files plan are ready, so `modes.json` waits for nothing in `dojo-drama`: Boss
  fights deal the Second Printing wherever the policy deals it (preview players now; everyone once the switch is on).
- **Strike procedures** (`engine/effects/strike-procedures.mjs`, any card may print them; exact shapes, shared with the Boss
  procedures through `engine/effects/procedure-shapes.mjs`): exhaust the struck fighter's Equipment in one slot ("Feet Armor",
  "Accessory": a ready one first; not a use, its passive stays), cap this strike's damage before Barrier, ignore Guard
  granted by Ongoing effects (a Location's Guard to the played Defense; DEF, Armor and the Defense's own Guard stay),
  a surcharge on the struck player's next paid Market purchase this round (after discounts; a free acquisition neither
  pays nor spends it; each card's own one, replaced not stacked; paid or Honor ends it), no Reversal for the struck
  fighter before the next Honor, reveal the hand and discard a card of a type (they choose), no voluntary tag at their
  next Initiate (ends with that turn; K.O. replacement unaffected), direct HP loss for every other active player
  fighter (never a Boss), and a draw for the struck player.
- **The target's controller acts** (`effect-program.mjs`): a `discard` printed with `owner: "originalTargetController"`
  and a labelled choice with `actingController: "originalTargetController"` are handed to that player
  (`host.actAsFighter`): they choose and pay, a choice waits for them, and an option they cannot pay is never offered
  (so "if they cannot, they keep their hand" needs nothing more; `noCardAvailable` must name a cost-free option).
- **Facts about the target:** `targetEquipmentInSlot` (slot named as above) with `targetHasFeetArmor` as a named instance,
  and `targetOccupiedHands`. A restriction can bind one fighter (`restrictFighter`): it holds only while that fighter is
  the active one.
- **Profile 001, *Archive*:** `eventCardType`, `eventControllerSide` and `firstKataPlayByEventPlayerThisRound` are Boss
  conditions (the seat counts each player's Kata plays per round as it hears them). Its Barrier uses decision 241.
- **Statuses on the Boss (decision 241, built):** each Boss Turn begins like an Initiate and ends like a Hide for the
  status ledger, so a Boss's Barrier given between its turns expires at the end of its next Boss Turn; Paper Cut costs
  HP for each Boss Attack declared (it already did); Denied does nothing (the Boss gains no Focus); Stapled is taken by
  the Boss's next Attack, which gets -1 Power unless it is declared in the recorded zone (the Boss is never asked to
  discard).
- **`attackResolved`, a Location event** ("after a combat fully resolves", decision 237): heard by the original
  attacker once the Attack has resolved and, when a Block opened a Reversal window, once that window closed unused or the
  Reversal resolved. Speeds are recorded as an Attack is declared (`actorSlowerThanTargetAtDeclaration`,
  `defenderFasterAtDeclaration`, `declarationSpeedsTied`), and a Location's Guard to a played Defense may be printed
  without its window (a Location hears a Defense only then). *Executive Skybridge Queue* runs; *Live-Demo Boardroom*
  and *After-Hours Disciplinary Pit* still wait for their other pieces (their bet and tax resolvers).
- **Tests.** One test per newly running Boss card in `tests/engine/boss-cards.test.mjs` (the real card in play),
  vocabulary tests on fixture programs in `tests/engine/effect-program.test.mjs`, decision 241 in
  `tests/engine/bosses.test.mjs`, the Location and the Reversal timing in
  `tests/engine/locations.test.mjs`, and in `tests/engine/boss-modes.test.mjs` **real cards only**: the
  gate is open, 16 seeded Boss Blitz games (solo and co-op) on the runtime pack finish with invariants clean, replay
  exactly and reveal all 32 Arsenal cards, and every Story elite, the finale and every Case File plays on the pack the
  browser deals.
- **Read as printed, worth knowing.** In those 16 seeded games the players win every fight (baseline bots). Balance waits
  for the boss redesign, as planned.
- **The First Printing did not move.** Quick Duel fingerprint `faa460963bf8e556baf2bbbc` (balanced table
  `5b3430d35b11f3d30530d647`) and the Boss Blitz digest are unchanged.

---

## Step 3: boss modes in `secondPrintingModes`, and the activities follow the switch

**Goal:** with the switch on, Boss Blitz, Story Mode act elites and the finale, the Case Files and the Quarterly Review
deal the Second Printing. With it off, they deal what they deal today.

### 3a. Session plumbing

- **Engine capability vs policy.** `playsSecondPrintingPack` (`app/play/editions.ts`) checks `mode === "quick-duel"` today.
  It should instead check the Second Printing engine's own list of modes it can run (exported from the engine, e.g.
  `SECOND_PRINTING_ENGINE_MODES`), not the policy. The policy decides what **new** matches deal. The engine's list decides
  what a **saved** session replays on. That way a Second Printing boss save keeps replaying even if the policy later drops
  the mode.
- **One factory.** `createSecondPrintingModeGame(data, config)` (next to `createModeGame` in `engine/game-factory.mjs`)
  picks `SecondPrintingBossGame` for `dojo-drama` and `SecondPrintingGame` otherwise. `EngineSession`'s Second Printing
  branch (`app/mat/engine-session.ts`) stops hard-coding two seats and passes rosters, `bossProfiles`, `bossStages` (as
  `stagePlan`) and `encounters` as the First Printing branch does.
- **Stamps.** `app/career/career-match.ts` stamps `SP:` keys for every session the Second Printing engine plays, boss modes
  included (backlog item 12).
- **The gate.** `secondPrintingRuns(mode)` (`app/play/edition-policy.ts`) also requires `bossReadiness` to be empty for
  `dojo-drama`. Listing the mode before the boss pieces run therefore still deals the First Printing, and a test says
  which pieces are missing.

### 3b. Policy

- Add `"dojo-drama"` to `secondPrintingModes` in `content/edition-policy.json` and update its `$comment` (Boss Fight
  and Case Files no longer fall back). `secondPrintingPlayable` stays `false`.
- This one entry moves Boss Blitz in Play (activity `play`), Story Mode (`story-mode`, through `runEdition`) and the Case
  Files (`case`). Their rules are already `"player"`. No activity rule changes for them.
- `tests/collection/edition-policy.test.mjs`: with the switch on, `editionFor("story-mode" | "case" | "play", ..., "dojo-drama")` is
  the Second Printing. With it off, it is the First Printing, except for a preview pick (question 5).

### 3c. Story Mode and the Case Files

- Story elites and the finale carry `bossProfileId`, `stage` and an `encounter` with no `arsenal`, so they are
  printing-neutral. A test builds every act elite and the finale (`eliteSetup`, `app/story-finale.ts`) on the Second
  Printing engine and plays each to a finish from a fixed seed.
- Each Case File names three Profiles by catalog ID (`content/case-files.json`). A test builds all four ladders in both
  printings. A Profile that no longer fits its stage (after a redesign) fails with the stage named, before a player sees
  it.
- Story finds and offers already follow `run.edition`. Nothing to change there.

### 3d. The Quarterly Review: Equipment chosen by data

- Today `reviewFor(week)` draws the Regional Manager's Equipment from the First Printing catalog
  (`app/data/cards.json`, subtypes Weapon, Gear and Defense Equipment). The Second Printing reuses those catalog IDs for
  different cards, or none (backlog item 5).
- Move the rule into data: `content/quarterly-review.json` gains `"bossEquipment": { "subtypes": ["Weapon", "Gear",
  "Defense Equipment"] }`. `reviewFor(week, edition)` draws one card from **that printing's dealt Equipment** that
  matches it (the First Printing catalog, or the Second Printing cards that run), sorted by catalog ID, using the same RNG
  draw as today. No hand-picked IDs.
- The First Printing draw does not change: a test pins the Equipment, Manager and seed of a run of past weeks.
- `reviewSetup` stamps the printing on the setup. A test builds every week of a year on each printing, and the Second
  Printing position accepts the Equipment (today: `Position seat 1 equipment: unknown card`). The coached auto-battle
  (`coachedPolicy`, Master difficulty) plays one review to a finish on the Second Printing.
- Then `weekly` changes to rule `"main"` and drops `waitsFor`. With the switch off, `"main"` still deals the First
  Printing.

### 3e. The mat, in both themes

- Boss card faces on the mat (the Boss's Profile, its revealed Attack, its Boss Guard, the intent strip and the phase
  card) look cards up in **the session's printing**. For example, `DDB-BDF-CORE-001` is *Cranium Fortress* in the First
  Printing and *Hard-Hat Complaint Box* in the Second. They use the existing Second Printing digital card faces.
- Check light and dark separately, on phone and desktop, with keyboard focus and reduced motion, as `AGENTS.md`
  requires. No new colours: semantic tokens from `app/ui/globals.css` only.
- Play's Step 3 note ("the other formats deal the First Printing") drops Boss Fight once the mode runs.

### 3f. Docs and done

- `docs/second-printing-backlog.md`: mark items 5 (Quarterly Review) and 11 (Boss Fight) built and staged. Update
  `EDITIONS["second-printing"].blurb` in `app/play/editions.ts` ("Quick Duel for now").
- `npm test` and `npm run build` green. Commit 3a to 3c, 3d and 3e separately.

### Step 3 as built (Dec 7)

- **Nothing a player sees changes yet.** `dojo-drama` is listed in `secondPrintingModes`, but the gate holds: the
  Second Printing Arsenal has 22 running cards and the ladder needs 32, so every Boss fight (Boss Blitz, Story Mode act
  elites and the finale, the Case Files) still deals the First Printing, for preview players too. The switch is off.
- **3a, the engine's modes.** `engine/table-modes.mjs` (`SECOND_PRINTING_ENGINE_MODES`: Quick Duel and
  dojo-drama, no imports) is what a saved setup replays on (`playsSecondPrintingPack`). `engine/game-factory.mjs` gains
  `createSecondPrintingModeGame` (a table of mode to game class, no `if` on the mode) and `secondPrintingReadiness`
  (what each mode still waits for: nothing for Quick Duel, `bossReadiness` for Boss fights).
- **3a, the gate.** The build writes `content/editions/second-printing/modes.json`, the readiness of the runtime pack
  the browser deals. The policy reads it as `secondPrintingWaits`; `secondPrintingRuns(mode)` needs the policy to list
  the mode, the engine to play it and nothing waiting. A test checks the file against the live readiness, so it cannot
  drift. Generated rather than computed in the browser, so the policy module stays pure and small.
- **3a, the runtime pack** now carries every Boss piece that runs (Boss cards are dealt only to Boss pools; a test
  checks none reaches a Quick Duel's Market). Coverage does not change: 514 run, 80 blocked, Boss cards 34 of 45.
- **3a, the session.** `EngineSession` builds both printings from one seat config (rosters or fighters, planned
  Profiles, stages and encounters), so a Second Printing Boss session seats a corner of three, co-op rosters and a
  Story encounter, replays exactly and stamps `SP:` card keys (`app/career/career-match.ts` needed no change: it follows
  `playsSecondPrinting`). Quick Duel sessions play exactly as before. `EngineSession.secondPrintingData` lets a Node test
  deal other Second Printing data (the fixture-completed Arsenal).
- **3c.** `tests/engine/boss-modes.test.mjs` builds every Story Mode act elite, the finale and all four Case
  File ladders on the Second Printing engine (today's running Boss cards, the Arsenal filled by fixture Attacks) and
  plays each to a finish from a fixed seed. The two that name *Archive* (Profile 001, blocked on question 1: act V's
  elite and *The Cabinet Walks*) fail with "Boss Profile DDB-BPR-CORE-001 is not dealt in this printing (planned for
  Mini-Boss)" (a clearer message than the old "does not fit", in the shared seat). All of them still build on the
  First Printing.
- **3d, the Quarterly Review.** `bossEquipment.subtypes` in `content/quarterly-review.json`; `reviewFor(week, edition)`
  draws from that printing's dealt cards with the same seeded draw. One difference from the plan: the draw is in each
  printing's **catalog order**, not sorted by catalog ID, because sorting would have moved the First Printing draw (its
  catalog is not in ID order). A test pins six past weeks' Manager, Equipment and seed. `reviewSetup` carries its
  printing; the page draws the Equipment from the printing its table deals and names it from that printing. Every week
  of 2027 builds on the Second Printing with the Manager holding its Equipment, and a coached review plays to a finish
  there. `weekly` is now rule `"main"` (no `waitsFor`): with the switch off it still deals the First Printing.
  Question 6 (one best score per week across printings) is not built.
- **3e, the mat.** The Second Printing reuses First Printing catalog IDs for different cards (248 of the 514 that run
  carry a First Printing name), so the mat looked up the wrong card: a Second Printing fight's receipt showed the First
  Printing face, and its log and commentary named the First Printing card (Quick Duel had this too). `app/session-card-
  name.ts` (`sessionCard`, `sessionCardName`) looks a card up in the data the session deals when that is the Second
  Printing, and exactly as before otherwise. `app/mat/mat-view.ts` (exchange receipt, fight log) and the mat's commentary,
  broken-item notice and scene reveal use it, so the Boss's revealed Attack shows its Second Printing digital face
  (*Duplicate-Form Press*, not *Centerline Cataclysm*). The Boss's Profile, the intent strip and the phase card already
  read the game (the seat's card, the encounter data), and the mat has no separate Boss Guard face. No CSS, no new
  colours: the faces are the existing Second Printing digital faces, so light and dark, phone and desktop, focus and
  reduced motion are as Quick Duel has them. `tests/engine/boss-mat.test.mjs` plays a Second Printing Boss
  fight and checks the receipt and log name the dealt cards (it fails on the old lookup), and that a First Printing
  fight looks cards up as before. Play's Step 3 now says a listed Boss fight deals the First Printing "until all of its
  cards run on the Second Printing engine" (`secondPrintingWaitsFor`), and the note goes once the mode runs.
- **3f.** Backlog items 5 and 11 marked built and staged; item 12 lists the after-match pages (Instant Replay reel,
  Incident Report, K.O. Comic, Sensei's Review) that still name cards from the First Printing and should use the same
  helper. The printing blurb now says Boss fights follow once their cards run and the Quarterly Review follows the
  switch.
- **The First Printing did not move.** Boss Blitz digest `74ea50f6f4a1f9fd1e55b017` and Quick Duel fingerprint
  `faa460963bf8e556baf2bbbc` unchanged.
- **Review (Dec 7).** No ID or name branching; First Printing digest and fingerprint unchanged; saves replay on the
  engine's own mode list. Fixed and tested:
  - *The gate now covers every fight content plans.* `bossReadiness` only asked for a complete shared ladder, but Story
    Mode (act V's elite) and the Case Files (*The Cabinet Walks*) name *Archive*, which waits on question 1. Once the
    Arsenal ran in full, the gate would have opened and those two fights would have failed to start for the player.
    `plannedFightReasons` (`engine/bosses/boss-game.mjs`) runs the Boss seat's start checks from data alone (stages
    on the ladder, each named Profile dealt and fitting its stage, each encounter valid), and the build feeds it every
    fight Story Mode and the Case Files plan (`scripts/lib/planned-boss-fights.mjs`). `modes.json` and COVERAGE.md now list
    them: Boss fights wait for the Arsenal **and** for *Archive* (or for the content to stop naming it).
  - *A different Boss is a data change.* A new test renames every running Profile, writes a new Case File and Story
    elite naming the new IDs, and checks the gate clears and both fights play to a finish, with no code change.
  - The duplicated 3e/3f notes that had landed in step 2's section were removed.
  - Left as is: the Second Printing Quarterly Review draw follows the runtime pack, so a deploy that makes more
    Equipment run can change that week's Equipment mid-week (switch off, so no player sees it yet).

---

## What a later boss redesign changes (and what it does not)

| Redesign changes | Where | Code change? |
|---|---|---|
| A boss's name, art, stats, Stage Fit, Boss Rule | its Profile card (text and program) | No, if the rule uses registered vocabulary |
| Stage HP, bonus, Attacks, Enrage, rewards | the Stage card program (`stageStats`) and the definition's stage list | No |
| The shared Arsenal, or a boss's own Arsenal families | Arsenal cards; an encounter's `arsenal` | No |
| Phases, intents, telegraphs, counters | encounter data (`docs/boss-encounter-contract.md`) | No |
| Which bosses a Case File or Story elite uses | `content/case-files.json`, `content/story/story-mode.json` | No |
| A rule needing a new kind of condition or procedure | `engine/effects/effect-program.mjs` vocabulary, once, as a generic entry | Yes, generic only; COVERAGE.md names it |

---

## Decisions for the owner

1. **Statuses on the Boss.** Second Printing statuses expire "at the affected controller's next-turn Hide", and some read
   a hand or Focus (Stapled: discard a card or use the recorded zone; Denied: Focus gain; Paper Cut: Attack-card plays).
   The Boss has no Hide, hand or Focus. *Recommendation:* the end of each Boss Turn counts as the Boss's Hide (as the
   Archive Profile already prints for its Barrier). Paper Cut counts each Boss Attack revealed and declared. Denied does
   nothing to the Boss. Stapled makes the Boss's next Attack lose 1 Power unless it matches the recorded zone, because it
   cannot discard. Needed for Profile 001 and for every player card that applies a status to a Boss.
2. **"Enraged" when a boss has phases.** An encounter phase may set Attacks per turn, which today replaces the Final
   Boss's Enrage. *Final-Notice Bell* asks whether the Boss "is Enraged". *Recommendation:* Enraged means the Stage card's
   Enrage rule only, unless a phase says `"enraged": true` (a new optional field in the encounter contract), so a
   redesigned boss can choose.
3. **Boss Profile unlocks in the Second Printing.** Bosses stay unlockable (decision 140), but Second Printing tables
   play from every card that runs (no card pool). *Recommendation:* every Profile that runs can be drawn in the Second
   Printing until its collection covers Bosses. The alternative is to carry First Printing Boss unlocks over by catalog ID.
4. **A partial Arsenal.** Until all 32 Arsenal cards, all 10 Profiles and the 3 Stages run, should Second Printing boss
   fights wait, or deal the pieces that run? *Recommendation:* wait (the `bossReadiness` gate), because a smaller Arsenal
   is a different fight. Today's bosses are to be redesigned anyway.
5. **Preview players.** Once `dojo-drama` is listed, a player who picked the Second Printing as a preview gets Second
   Printing boss fights while the switch is off, as Quick Duel does today. *Recommendation:* yes, so the fights are seen
   before the switch. The alternative is a policy option to keep boss modes off for preview players.
6. **The Quarterly Review across printings.** The same week draws different Equipment in each printing. *Recommendation:*
   keep one best score per week, record the printing with it, and draw the Equipment by the rule in 3d. Comparing scores
   only means anything within one printing, and the switch flips once.

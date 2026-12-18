# Splitting engine/game-base.mjs and engine/game.mjs: a plan

Status: **approved by the lead (#250); PR 1 under way.** PRs 3–15 wait until the Bosses lane's V3 pre-live fixes have merged, and each one runs in a window announced to the lead (the line range and module), one move PR in flight at a time.

## Why, and what must not change

`engine/game-base.mjs` (3,559 lines) and `engine/game.mjs` (2,829 lines) are the two largest files in the repository and the core rules runtime:
- the base `Game`, with 264 methods;
- `SecondPrintingGame`, with 250 methods. 56 of them override a base method, and the class makes 64 `super` calls.

Together the two files make up a large share of the health ratchet's "lines over the 500-line limit".

The split only moves code. It must not change:
- **Behaviour.** Every seeded game plays move for move as before. The equivalence digests (`tests/equivalence/digests.json`) are never re-recorded for this work.
- **The public surface.** `Game`, `SecondPrintingGame`, `createGame`, `createSecondPrintingData` and the other exports keep their names and modules. Every method keeps its name and its owner (`Game.prototype` or `SecondPrintingGame.prototype`). Bots, `app/mat/engine-session.ts`, the host adapters (`engine/effects/host/`) and the tests change nothing.
- **The rules.** The engine stays framework-free and deterministic (seeded RNG only), and nothing branches on a card or fighter ID or name. No rule is rewritten while it moves. A function over 60 lines moves whole; splitting it is a separate PR with its own proof (see "Afterwards").

## The mechanism: method modules installed on the class

A class body cannot be spread across files, so each method family moves into a *method module*: a module that exports a class used only as a bag of methods. The real class installs the bag's methods onto its own prototype.

```js
// engine/game/reversal.mjs
// Reversal (rules Ch. 8): the window a Block opens, its candidates and its bonus. Methods of Game (installed by game-base.mjs).
export class ReversalMethods {
  afterDefenseBlocked(defender, attacker, context) { /* moved unchanged */ }
  reversalCandidates(player) { /* ... */ }
}

// engine/game-base.mjs
export class Game { constructor(...) { ... } /* the decision loop */ }
installMethods(Game, ReversalMethods, SeatMethods, KnockoutMethods /* ... */);
```

`installMethods(target, ...bags)` lives in `engine/game/install-methods.mjs`, about 15 lines. It does three things:
- It copies each bag's prototype property descriptors with `Object.defineProperty`, so a moved method stays **non-enumerable, writable and configurable**, exactly like a class method. `Object.assign` would make methods enumerable and would change any `for…in` or spread over a game.
- It **throws on a name the target already has**, and on a name two bags share. A method can never be silently overridden or lost.
- It installs at module load, before any game is constructed.

Rules that keep this exactly equivalent:

1. **No `super` in a method module.** In a bag, `super` would resolve against the bag, not the engine class. In `SecondPrintingGame`, the 56 overriding methods (those that call `super.x()`) stay in the class body in `game.mjs`. Only methods that do not override move. A grep for `super` in `engine/game/` is part of every PR's checks.
2. **No state in a bag.** A bag has no constructor and no fields. Every `this.x` field is still created in `Game`'s or `SecondPrintingGame`'s constructor, so field order and object shape stay the same.
3. **No import cycles.** A method module never imports `game-base.mjs` or `game.mjs`. Shared helpers move first, into their own modules (PR 1 and PR 2), and both sides import those. Health's circular-import count stays 0.
4. **One owner per method.** A base method lives in `engine/game/`. A Second Printing method lives in `engine/game/second-printing/`, so every class-method module sits under one roof. Overrides stay in the `SecondPrintingGame` class body.

Rejected alternatives:
- **A chain of subclasses** (`Game → StatusGame → ComboGame → …`) changes what `super` reaches and how deep the prototype chain is.
- **Free functions with one-line delegating methods** double the surface. They would also add hundreds of lines to the two files the split is meant to shrink.
- **Moving rules into `engine/effects/host/` adapters** is a behaviour-level redesign, not a move. The host stays as it is.

## The seams

Every seam follows a section heading that is already in the code, so each PR reviews as a pure move.

### engine/game-base.mjs (3,559 lines) → engine/game/

| PR | New module | Lines today | What moves |
|---|---|---|---|
| 1 | `game/card-facts.mjs` | 15–213 | the module-level helpers and tables every section reads (`isAttack`, `printedZones`, `effectAction`, `CARD_FAMILIES`, the resolver tables, `combatLedger`, `resolveMode`); `cardFamily` and `HEADLESS_RESOLVER_ACTIONS` are re-exported from `game-base.mjs` |
| 3 | `game/install-methods.mjs` | new | `installMethods`, with its own test (non-enumerable, throws on collision); it arrives with its first user, so it is never dead code |
| 3 | `game/seats.mjs`, `game/knockouts.mjs` | 3330–3554 | seats, rosters, targets, tagging; the knockout procedure and mode victory |
| 3 | `game/reversal.mjs` | 2327–2421 | the Reversal window, practice, Bad Habit |
| 4 | `game/hands-and-market.mjs` | 2422–2730 | Hands and slots, equip replacement, purchase plans, discounts, `buy`, play restrictions and windows |
| 5 | `game/table-setup.mjs` | 281–532 | card pool, the opening Market, players, opening packs |
| 5 | `game/card-moves.mjs` | (in 391–532) | `emit`, shuffle, draw, move, discard, destroy, finish a one-use card, printed Focus |
| 6 | `game/statuses.mjs` | 541–681 | Seat upgrades (perks, refine), statuses, speed changes, delayed damage, the Market refill |
| 6 | `game/progression.mjs` | 682–942 | telemetry, XP, the Belt exam, promotion and training stripes |
| 6 | `game/combo-meter.mjs` | 774–862, 943–969 | the classic Combo meter (card played, attack, block, turn) and `activateCombos` |
| 7 | `game/choices.mjs` | 2731–2850 | pending and structured choices |
| 7 | `game/declaration.mjs` | 2878–3119 | attack zones, `beginAttack`, declaration, the Reaction window, Block reactions |
| 8 | `game/character-abilities.mjs` | 970–1116 | character abilities, Locations (reveal, events) |
| 8 | `game/equipment.mjs` | 1117–1150, 1398–1479 | weapon and armor numbers, passive equipment, watchers, triggers, activation |
| 9 | `game/conditions.mjs` | 1151–1397 | `evaluateConditions` (247 lines, alone) |
| 9 | `game/card-choices.mjs` | 1480–1689, 1937–1956 | card-movement, deck-look, zone and Hit choices |
| 10 | `game/structured-effects.mjs` | 1690–1936 | `applyStructuredEffect` (247 lines, alone) |
| 10 | `game/card-effects.mjs` | 1957–2143 | `applyCardEffects`, speed and combat-stat modifiers, Tempo and turn order |
| 11 | `game/combat.mjs` | 2144–2326 | `resolveAttack`, combat XP, Block triggers |

What stays in `game-base.mjs` (roughly 450 lines):
- the imports and `class Game`'s constructor;
- the decision loop: `getLegalActions`, `applyAction` / `applyActionInner`, `resolveChoice` / `resolveChoiceInner`, `advanceAutomaticEvents`, the default action and choice, `run`, `getState`, `checkInvariants`, `assertInvariants`;
- the `installMethods` call and the `createGame`… exports.

### engine/game.mjs (2,829 lines) → engine/game/second-printing/

| PR | New module | Lines today | What moves |
|---|---|---|---|
| 2 | `game/second-printing/data.mjs` | 38–261 | `createSecondPrintingData`, `engineCard`, starters, `programReasons`, `editionAttackTags`, `timingWindows` and their tables, all re-exported from `game.mjs` (pure functions, no class change) |
| 2 | `game/second-printing/wear.mjs` | 2773–2829 | the wear policies (`ITEM_WEAR`, `PERMANENT_ITEMS`) |
| 12 | `game/second-printing/statuses.mjs` | 367–482 | the status service, restrictions |
| 12 | `game/second-printing/strikes.mjs` | 483–1256 | strike procedures and the bounded repeat (minus overrides) |
| 13 | `game/second-printing/market.mjs` | 1257–1418 | Market discounts, surcharges, costed and topdeck purchases |
| 13 | `game/second-printing/locations.mjs` | 1419–1678 | Locations and Locations at strike time |
| 14 | `game/second-printing/combos.mjs` | 1679–1904 | Learned Combos, Momentum, using a Combo, Combos after a Block |
| 14 | `game/second-printing/combo-learning.mjs` | 1905–2183 | the Belt draft, Breakthrough, the standing offer, Combo Attacks |
| 14 | `game/second-printing/combo-actions.mjs` | 2184–2365 | replays, opposing equipment, committed Defenses, the procurement swap |
| 15 | `game/second-printing/programs.mjs` | 2366–2661 | effect programs and program choices (minus overrides) |

What stays in `game.mjs`:
- the header, the constructor and the 56 overriding methods;
- durability hooks that override;
- `host()`, `getState`, `checkInvariants`;
- the `installMethods` call and the re-exports.

That is a little under 1,000 lines. The overrides are the class's contract with `Game`, so they stay together and stay readable side by side. The follow-up "Afterwards" says how the class body gets under 500.

### Order, and why

1. **PR 1 and PR 2 move pure module-level code first.** No class changes, so the risk is lowest, and every later module needs these helpers.
2. **PRs 3–7 move leaves next:** seats, knockouts, Reversal, Hands and Market, setup, statuses, choices. They are self-contained, and each proves the mechanism on a small diff.
3. **PRs 8–11 come after that: the effects block** (970–2326, 1,356 lines). It is the most entangled part of `game-base.mjs`, so it goes last for the base class. Each PR is still a pure move.
4. **PRs 12–15 move `game.mjs`'s method families.** These come last because they build on the stable base modules.

Each PR moves at most about 600 lines and is generated mechanically from the section's line range. The generator is the splitter this lane already used for #238, #240 and #246; it lists the names each side needs and refuses a cycle. Because the move is mechanical, a PR that falls behind main is regenerated, not hand-merged. Every PR description includes `git diff --color-moved=dimmed-zebra` evidence that the only non-moved lines are imports, `installMethods` lists and header notes.

**Coordination.** Several lanes touch `game-base.mjs` and `game.mjs`. Each move PR is announced before it starts, prepared and verified in one sitting, and merged before the next one begins. If a rules PR lands on a section first, the move is regenerated on top of it.

## The equivalence harness

Every PR runs all of the following before and after, from the same commit of main. Results must be byte-identical.

1. **Equivalence digests.** `tests/equivalence/*` covers engine, away, career, ladder, roster, save, story and forge sparring. It passes as recorded and is never re-recorded.
2. **Per-card simulation.** I run `trialCard` (`engine/card-trials.mjs`) for every Second Printing card on `TRIAL_SEEDS`, with the card stacked in seat 0's hand and deck. The probe hashes **the full event list and decision list of every trial match**, not just the verdict. Two extra snapshots are taken from the same entry points: `data.secondPrinting.support` (which cards run, and why not) and `programReasons` for every card.
3. **Seeded full matches.** This is the 420-game corpus already used for #238:
   - seeds 1–12;
   - 7 policies: Student, Certified, Master and four `coachedPolicy` variants;
   - classic `Game`, plus Second Printing Quick Duel, Tag Team, Standard Clash (3 players, 4 seats) and Dojo Drama.

   For this split it is strengthened. After every decision it hashes `getState()` and `checkInvariants()` into a running chain, and it hashes the winner, the round and the event log. Any change in state shows up at the first diverging decision, not only at the end.
4. **Learned Combos.** 116 seeded games with each of the 59 Learned Combos slotted (#246's corpus, 266 activations), with every event hashed.
5. **Table options and bosses.** I add the house-rule tables to the full-match corpus: Durability on, custom cards, Seat upgrades with a Gold Stars save, and the Boss Blitz entry point. Durability rolls and perk paths are only reached there.
6. **Surface check.** For `Game.prototype` and `SecondPrintingGame.prototype`, I compare every own property name, its descriptor flags and each method's `length` before and after. This proves nothing was dropped, duplicated, made enumerable or moved between the two classes.
7. **Static checks.**
   - `tsc --checkJs --noUnusedLocals` over `engine/` must show no undefined or unused names. This matters because the bot's guard wrapper swallows a `ReferenceError` that a corpus alone would miss; it happened once on #238.
   - A grep must show no `super` in a method module.
8. **The suites.** `npm test`, `npm run test:slow` and `npm run build`. Health may only go down, and is re-recorded only downward.

Items 2–6 are one committed probe, `scripts/measure/engine-split-snapshot.mjs --root <checkout> --out <file.json>`; a slow-tier test keeps its `--quick` run working, and the full run stays out of CI. Each split PR quotes both output digests, the `cmp` result and the `--color-moved=dimmed-zebra` evidence. It runs on a checkout of main and on the branch, then `cmp` compares the two outputs. A run takes about 10 minutes, mostly the corpus.

## Afterwards (not part of this plan's PRs)

- **Long functions get split one per PR,** each with the same harness and the per-card simulation focused on the cards that reach it. These are `evaluateConditions` (247 lines), `applyStructuredEffect` (247), `resolveAttack` (167), `applyCardEffects` (101), `resolveChoiceInner` (101 in the base, 80 in Second Printing) and `resolveStrike` (85). Most become tables of small handlers, keyed by condition kind, effect action or choice kind (never by card), like the fight log's `EVENT_LINES` (#114).
- **The `SecondPrintingGame` class body** (the overrides) can get under 500 lines once its long overrides are split, by grouping the hook-style overrides (`emit`, `startTurn`, `hide`, `draw`, `buy`) behind the table-rule and host seams the engine already has. That design needs its own short plan.

## The lead's answers (#250)

1. The snapshot probe is committed as `scripts/measure/engine-split-snapshot.mjs`, with a short test on a tiny corpus; the full run is not wired into CI. The lead re-verifies a sample of the PRs independently (at least 1, 3, 9, 10 and 12).
2. Base methods go in `engine/game/`, Second Printing methods in `engine/game/second-printing/`: one roof for every class-method module, and no hint of a per-edition engine.
3. Each move PR gets a window announced to the lead (line range and module); the lead keeps other lanes off it and merges it as soon as it is green.

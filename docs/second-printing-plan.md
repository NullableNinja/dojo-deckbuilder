# Second Printing: wiring the v2 cards into the game

Status: **plan, awaiting owner decisions (section 2)**. Update (Dec 6, owner decision 183): the switch to the Second Printing as the default edition is built behind one switch (`content/edition-policy.json`), the First Printing unlocks at Clearance Level 5, and the v1.7 module preview is retired; what waits for the rewritten cards is in `docs/second-printing-backlog.md`. Owner: Claude (Lead Software Engineer). Requested by Tommy, Dec 4, 2026.

## 1. The idea in one paragraph

The game gets two **editions**, chosen in Personal settings and on the Play screen's "Rules & difficulty" step:

- **First Printing** (v1): the original 597 canonical cards and rules, *without* the newer status layer (Ink Blot, Laminate, Scorch and the rest of the v1.7 experiment modules), which Tommy is pulling back out of v1.
- **Second Printing** (v2): the 646 redesigned cards from `redesign/combat-v3/published-models.json`, with the full combat-v3 rules: ten statuses, durability, the new triggers. It's also the home for the reworked status-effect visuals ChatGPT and Tommy are building.

"Printing" fits the paper theme, reads naturally to players ("this match uses the Second Printing"), and doesn't clash with the repo's own "v2" name. Code uses `edition: "first-printing" | "second-printing"`.

**There is no second mat and no second engine.** `AGENTS.md` says `engine/` is the single rules runtime, and the combat-v3 integration audit (`redesign/combat-v3/engine-integration-audit.json`) recommends exactly this: a data factory plus opt-in engine boundaries, driven by the existing mat. An edition is a **data pack plus a resolver set** that the one engine loads per match, recorded in the session setup so saves, replays, postcards, Daily Bouts and Kata Problems always rebuild the right game.

## 2. Decisions needed from Tommy before building

| # | Question | My recommendation |
|---|---|---|
| D1 | Names: "First Printing" / "Second Printing"? | Yes. Code IDs `first-printing` / `second-printing`. |
| D2 | Default edition for new players | First Printing until Second Printing passes the certification gate (section 8), then flip. |
| D3 | Does v1 drop **all five** v1.7 modules (status effects, durability, new cards, retunes, arena dummy) or only the status/visual layer? | Drop status effects and durability from v1 and keep the v1.7 *card* additions only if you want them; otherwise v1 is exactly the canonical 597. This partly reverses owner decision 120 for v1. |
| D4 | Ship Second Printing with only the cards the engine can already run, or wait for all 646? | Ship in waves: a card enters the v2 Market only once the engine runs its program and it has a scenario test. Cards still waiting are shown in the Library as "Not yet in play". |
| D5 | Durability as specced (hidden d100 wear roll, no visible meter) | Implement with the seeded game RNG so replays stay exact, but ask ChatGPT to confirm the "hidden" part; players may want the visible meter. |
| D6 | Fighters and Bosses | Fighters are locked to source (`fighter-lock.json`), so reuse their existing abilities in both editions. Bosses: reuse the current Boss Blitz data in v2 until the 45 boss models get programs. |
| D7 | Who writes the 16 Learned Combos that still have no effect program? | Claude drafts them from their rules text in the same format; ChatGPT reviews them like any other card. Everything else is already written (section 3). |
| D8 | Art for cards without finished illustrations | Render a complete digital card anyway (section 6) with the illustration-cast placeholder, and swap art in as it lands. |

## 3. What exists today (measured Dec 4)

- **Rules data, complete:** `redesign/combat-v3/published-models.json` holds 646 models: 87 Attack, 57 Defense, 70 Kata, 71 Consumable, 69 Weapon, 49 Armor, 26 Gear, 15 Reaction Item, 59 Learned Combo, 56 Location, 41 Fighter, 45 Boss pieces, 1 Junk. Each has cost, Focus, timing, zone, power, tags, rules, flavor, decision/weakness notes, rulings and examples.
- **Effect programs, nearly complete** (re-measured against GitHub `main` after Tommy's Dec 3 push, commit `1f39770`): **589 of 646** models carry an `effectProgram`. Every Attack, Defense, Kata, Consumable, Weapon, Armor, Gear, Reaction Item, Location and Boss piece is programmed.

  | Missing | Count | Plan |
  |---|---|---|
  | Fighters | 41 | Locked to source (`fighter-lock.json`): reuse their existing structured abilities |
  | Learned Combos `DDB-CMB-CORE-001…020` (16 of them) | 16 | Still "proposed data only": Claude writes their programs from the rules text (D7) |

  An earlier draft of this plan said 298 cards were unprogrammed. That figure came from a stale local copy; it is corrected here.
- **What the engine must learn to run (the real size of this project):**
  - 22 actions: `choice` 814, `conditional` 243, `applyStatus` 179, `draw` 147, `exhaustSource` 125, `discard` 118, `modifyAttackPower` 106, `inspect` 68, `removeStatus` 60, `bottomDeck` 48, `gainFocus` 39, `heal` 26, `piercing` 23, `chooseZone` 21, `loseHP` 19, `grantFlow` 19, `destroySource` 17, `destroyJunk` 15, `modifyGuard` 9, `modifySpeed` 7, `repair` 4, `repeatStrike` 2.
  - 11 triggers: `onPlay` 339, `activate` 260, `afterResolve` 203, `passive` 190, `onHit` 112, `onBlock` 97, `onAttackDeclared` 78, `onDefenseDeclared` 49, `onInitiate` 17, `onHide` 11, `onEquip` 5.
  - 10 statuses: Barrier, Ink Blot, Scorch, Wet Floor, Crumpled, Paper Cut, Rush Order, Stapled, Denied, Laminate.
  - **188 named custom resolvers, 164 of them used by a single card, touching 225 cards.** This is the largest single piece of work: the data says *what* each card does, but each of these needs engine code (generic wherever two cards share a shape) and a test.
- **Art:** every model names an art file. About 192 finished independent illustrations exist (`redesign/artwork/`), and 278 models are flagged `artNeedsRevision`.
- **Engine:** `engine/game-base.mjs` already resolves structured effects by trigger and resolver, and has a status layer (`engine/arena-rules.mjs`) and durability (`engine/durability.mjs`) from the v1.7 modules. These become the starting point for the v2 services, re-parameterized from combat-v3's `authoring-contract.json` (caps, ticks, expiry).

## 4. Architecture

```
content/editions/first-printing/   -> today's canonical data (unchanged), experiments off
content/editions/second-printing/  -> generated from redesign/combat-v3 (cards, effect programs, statuses, manifest + hashes)
engine/editions.mjs                -> loads an edition: data, rules switches, resolver set
engine/effects/effect-program.mjs          -> generic interpreter for combat-v3 effectProgram (choice, conditional, limits, 22 actions)
engine/effects/status-service.mjs          -> the ten statuses from authoring-contract.json (data-driven caps/ticks/expiry)
engine/game-base.mjs                    -> small opt-in hooks only where the audit says a wrapper is unsafe (damage classification, final-use settlement)
app/card-face/                     -> one digital card renderer for both editions (section 6)
```

- `SessionSetup.edition` is required on new saves; old saves default to `first-printing`. The replay format version bumps once.
- Edition data is lazy-loaded per match, so neither edition's card set weighs on the other's first load.
- Bots: `choice` and `conditional` need bot answers. Extend `engine/bots/policies.mjs` with a generic chooser (score each option by the preview engine), never a card-specific branch.
- **No branching on card IDs or names, ever.** The 188 custom resolvers become generic resolvers where two or more cards share a shape. True one-offs get a named generic resolver with a data parameter, plus a test.

## 5. Phases

Each phase ends with `npm run build`, `npm test`, both themes on desktop and phone, and a commit to `main`.

**Phase 1: Edition switch (no new cards yet).**
- Add `edition` to the setup, settings and the Play screen's Step 3, and to replay codes, postcards, the Daily Bout, Kata and Orientation.
- First Printing turns the v1.7 modules off (per D3). Second Printing temporarily runs today's game with every module on, which keeps it playable while the real data lands.
- Pin the Daily Bout, Kata Problems and Orientation to First Printing until Second Printing is certified.
- Tests: the First Printing fingerprint matches a recorded pre-1.7 baseline, and old saves load as First Printing.

**Phase 2: The data pipeline.**
- `scripts/build/build-cards.mjs` reads `published-models.json` and writes the edition pack:
  - map types to engine subtypes (Learned Combo to Combo, Armor to Defense Equipment and so on);
  - keep catalog IDs, carry `effectProgram`, rails, rulings and art references;
  - record source hashes.
- A validator rejects unknown actions, triggers, statuses or resolvers, and duplicate IDs (including the known WPN-020/024 shared-id case).
- A coverage report lists every card as **runs**, **rules text only** or **blocked (needs resolver X)**.

**Phase 3: The interpreter.**
- `engine/effects/effect-program.mjs` handles all 11 triggers and 22 actions, `choice`, `conditional`, `then`/`else`, `limit` scopes and durations.
- The status service handles the ten statuses.
- Durability is seeded through `game.rng` (per D5).
- One scenario test per action and per status (positions from `engine/positions.mjs` make these cheap), plus the 15 scenarios in `redesign/combat-v2/PLAYTEST-SCENARIOS.md`.

*Status (Dec 4): built.*
- `engine/effects/status-service.mjs` holds the ten statuses as plain data.
- `engine/effects/effect-program.mjs` is the interpreter. It runs conditions, shared limits, costs before benefits, labelled choices that can wait and resume, conditional branches, card selections, optional costed uses by window, and the remaining contract actions. Its `inspectProgram` is the only judge of what "runs", so the coverage report can never claim more than the engine does.
- `engine/game.mjs` is the host on the shared engine (statuses through the existing combat seams, durability on `game.rng`).
- The strict check found more than the 188 named resolvers: handlers, windows, choice kinds and procedures are also engine work. Today 28 cards run; `COVERAGE.md` ranks the rest.
- Not wired into the Play screen yet. Second Printing (preview) still plays today's game with the v1.7 modules until the pool is big enough for a Market (Phase 4).
- Scenarios 11 to 13 of the combat-v2 list are covered. The others need repeated strikes, ultimates, the Combo market and Momentum, and come with Phase 4.
- Known limit: a choice that must be answered before damage, other than an Attack's own choice when played, takes its first legal answer and logs a `program-auto-choice` event.

**Phase 4: The 188 custom resolvers (the core of the project).**
- Group them by shape before writing code: zone and target permissions, reveal-and-reserve, deck search and selection, equipment choices (ready, exhaust, bounce, mark), repeated or copied strikes, damage classification, and counters and records.
- Implement each shape once as a generic resolver with data parameters. The 164 single-card resolvers should collapse into a few dozen.
- Work in waves by card type so a playable pool grows steadily: Attacks and Defenses, then Katas and Consumables, then Weapons, Armor and Gear, then Reaction Items and Locations, then Learned Combos, then Bosses.
- A card joins the Second Printing Market only when the engine runs its whole program and its scenario test passes. The coverage report tracks this card by card (**runs** / **blocked by resolver X**).

**Phase 5: The last 16 Combos and the fighters.**
- Claude writes programs for the 16 unprogrammed Learned Combos from their rules text, and ChatGPT reviews them (D7).
- Fighters keep their existing structured abilities in both editions. Bosses use their new combat-v3 programs once Phase 4 reaches them, and the current Boss Blitz data until then.

**Phase 6: Digital cards (section 6).** This can run in parallel from Phase 2 onward.

**Phase 7: Bots, balance and certification.**
- Simulator runs per edition: win rates by fighter, first-player advantage, average match length, status uptime, and a dead-card report.
- Tune numbers with ChatGPT, then certify (section 8).
- Fighter pass, to re-check at a larger sample: Auntie Parry (DDB-CHR-CORE-001) is 61% with CARDS R3 (Breathe In's and Three Breaths' next Attack pays Focus and Momentum), up from 59%, inside the ±8% band of `npm run balance`'s 160 games. Every whole-number stat step overshoots (Speed 3→2: 38%, DEF 4→3: 21%; Starting HP is the mode's, not the fighter's), so she is left as she is (lead, Dec 23).

**Phase 8: Release.**
- Second Printing is selectable as "Second Printing (preview)" from Phase 4 onward.
- After certification it becomes the default if Tommy agrees (D2).
- Kata Problems get a Second Printing set, and the Daily Bout alternates editions or offers both.

## 6. Digital cards

One `CardFace` component renders every card from JSON, in both editions and both themes, in hand, Market, inspector, Library and pack openings. Layout follows the approved hybrid frame (`redesign/prototype/hybrid-frame.css`, `VISUAL-DIRECTION.md`):

- **Frame:** a category-tinted paper frame with a tab and type name, and a cost coin. On Second Printing cards, a Focus pip.
- **Header:** title, zone badge, and the stat rail (Power, Guard or Attack Bonus, from `rail`).
- **Labels:** the trigger and limit labels (`triggerLabel`, `limitLabel`).
- **Text:** rules text with keyword chips for statuses and keywords, then flavor.
- **Footer:** the identity footer and catalog ID.
- **Art:**
  - a finished illustration when one exists;
  - otherwise a placeholder built from the illustration cast (Alice, Bob, the paper dummy, the instructional form) chosen by `artCastIds`, with a subtle "Art in progress" stamp;
  - no generated art is required to play.
- **Detail views:** the inspector shows rulings, the worked example, "decision" and "weakness". A status keyword opens its rules card.
- **Performance:** cards render as HTML/CSS (crisp at any size, translatable, accessible) and are cached as images only for pack animations if needed.
- **Collectors' angle:** as final illustrations arrive, the plain digital card and the illustrated "print" can both exist in the Collection, so finished art becomes a collectible variant without blocking play.

## 7. What stays the same

- The 597 canonical cards, their IDs and the `content/` canonical JSON are untouched.
- The engine contract stays deterministic and seeded, with no card-ID branches.
- Career, Merit, packs and cosmetics keep working. Packs gain an edition: First Printing boosters and Second Printing boosters, owned separately.
- Personnel Files, the Living Dojo and banter are edition-agnostic.

## 8. Certification gate for Second Printing

Second Printing stops being a preview only when all of these hold:

1. Every card in its Market pool runs, with a scenario test.
2. 10,000 simulated matches per mode show no crash or soft-lock, and no fighter outside a 42 to 58% win band against the field.
3. The status effects pass a uptime/lethality review with ChatGPT.
4. Owner playtests sign off on desktop and phone in both themes.

## 9. Risks

- **Scale:** 188 custom resolvers across 225 cards. Mitigation: group by shape, waves by card type, and the coverage gate.
- **Hidden durability may frustrate players.** Mitigation: D5.
- **Two card sets double the balance surface.** Mitigation: First Printing is frozen; balance work happens only in Second Printing.
- **Old saves and replays.** Mitigation: the edition defaults to First Printing, and a format bump with migration tests.

## 10. Order of work when the next session starts

1. Phase 1, the edition switch, gated on decisions D1 to D3. If they aren't answered, proceed with the recommendations and mark them provisional in `docs/owner-decisions.md`.
2. Phase 2, the pipeline and coverage report: produces the exact runnable and blocked list, and groups the 188 resolvers by shape for Phase 4.
3. Phase 6 card faces, rendering the whole 646 from JSON in the Library behind an edition filter, then Phase 3.

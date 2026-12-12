# Story Mode: roguelike direction (owner, Dec 6)

Owner: "Keep the 24, and honestly, I'm ok if there are more steps too because I want some of the roguelike elements
included." This note is the build direction for Story Mode v1. Where it differs from `docs/story/story-mode.md`
§5 and §6, this note wins for the board and the run; the story (order, reveals, scenes, text budget) does not change.

Built as planned in `docs/story-mode-build-plan.md` (M1 data and run core, M2 board, M3 finale and polish; decisions 208-212).

## Decisions

- **D-16 is final:** 24 key testimonies and 17 side testimonies.
- **More steps are fine.** The Standard board is longer: four stretches of 4-6 spaces per campaign page (was 3-5).
  The Short board stays as the accessibility and quick-play option. Placed story beats fire at either length.

## The run (roguelike layer)

Story never resets; the run does. Reuse the Corporate Ladder's systems (`app/ladder/ladder-run.ts`, `content/field-test.json`,
`engine/positions.mjs`) and extract shared helpers instead of copying them. No new combat rules.

1. **A run spans one act.** HP, the run deck, Desk Items and rerolls carry across every page of the act, side pages
   included, until the act's Interim Ruling. The next act starts a fresh run.
2. **Checkpoints keep the story.** A won chapter is never lost. A knockout with the Spare Uniform spent ends the run:
   you restart the current page with a fresh run (starter deck, full HP), keeping every chapter, Corkboard item and
   record line already earned. Defeat scenes go to the Night Book as Outtakes.
3. **Build a deck as you go.** After every encounter or elite win: pick one of three cards (the run's edition; the
   Ladder's lucky-find offers). The **Supply Closet** space shreds a card. **Snack-Fu 5000** trades HP for a card. **Lost &
   Found** and the **Reading Room** lend a card for the page. One free reroll per run, as on the Ladder.
4. **Desk Items (the relics).** Elites, and some special events, give a Desk Item that lasts the whole run: story-themed
   names (Karen's second-best pen, the orange lid, a Thursday Dinner leftovers tub, the Rebooter's backup drive, ...)
   over effects the engine already supports through the Ladder's boons and engine positions (Max HP, start-of-bout
   Focus, starting Equipment, a heal after each win, one extra reroll). Hold at most a handful; the run screen lists
   them.
5. **Risk and reward routes.** Every stretch forks: a short risky route (more encounters, an elite chance, more Torn
   Pages and card picks) or a long safe route (rest, Thursday Dinner, fewer fights). **"?" spaces** resolve, seeded, to
   an Office Incident, an encounter or a find.
6. **Office Incidents with choices.** Each act's encounter deck adds short story incidents with a choice whose effects
   are HP, a card, a Desk Item, a Night Book flag or a Witness's gratitude. Each is tied to an event in the register,
   like every other card.
7. **Elites per act.** At least one elite space per campaign page on the risky route; the act's elite boss (§5.5) is
   placed once per act. Elites use the Boss Blitz encounter contract.
8. **Witnesses.** A finished campaign's fighter (and every fighter you beat in it) can be called once per page for a
   one-shot assist (as §6). Calling one is a run choice, not a permanent buff.
9. **Seeded and replayable.** Every run has its own seed (engine/rng.mjs): the same seed deals the same board, offers and
   incidents. A finished act can be replayed as a fresh run for Merit and Outtakes, with the story already filed.
10. **Rewards outside the run.** Merit and tickets follow the existing payroll rules for bouts that pay; nothing in a
   run is sold, and no run power leaves Story Mode.

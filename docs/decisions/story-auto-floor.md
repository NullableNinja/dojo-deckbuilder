# Story Auto's real-engine floor (December 2026)

The lead adopted these floors after the Story Auto win-rate audit (Dec 22). The simulator's stand-in bout (`simBout`) said routine fights were safe. Measured on the real engine, Auto lost about 1 routine fight in 6, and 20% of them were under Quick-file's 75% line. Story Auto must not be penalised (owner priority B).

| # | Rule | Where |
|---|---|---|
| SAF-1 | **The floors are package data.** Routine fights average at least 85% over a chapter, and no single routine fight is under 75%, so Quick-file stays open. Carbons average at least 80%, elites 70% and the boss 75%. An act can lay stricter floors over these. Act III keeps AT3-4: every routine bout and the boss at 85% or better. | `rules.autoFloors`, authored in `scripts/story/story-demo-plan.mjs` and generated into `content/story/packages/act-one-invoices/package.json` (`npm run story:import`); the schema in `scripts/story/story-schema.mjs` |
| SAF-2 | **The measure is the odds sheet's own (#472's "realodds").** Each live chapter gets 14 Auto runs (seeds 1–14). `autoAction` drives the board, and each bout is settled by the real engine from its own seed, so a run goes where Auto takes it. Every first attempt is played from the 8 `ODDS_SEEDS` on Story's table. A boss retried on a Spare Uniform isn't counted again. | `scripts/story/auto-floor.mjs`; `app/story/story-table.ts` (the table, now importable from Node) |
| SAF-3 | **A ratchet keeps main green.** Today's 27 cells under their floor are listed in `content/story/auto-floor-known.json`, each as a chapter, a kind, an opponent (`all` for a kind's average) and a rule. The check fails on a cell missing from the list, which means a new chapter or a bout that got harder, and names its chapter, kind and opponent. It also fails on a listed cell that now passes, which must come off the list (`--shrink`). A cell is never added to the list: fix the content instead. | `npm run story:auto-floor`; `tests/story/story-auto-floor.test.mjs` (slow tier); `tests/story/story-auto-floor-rules.test.mjs` (fast) |
| SAF-4 | **The cost.** 140 runs and 521 bouts on 3 worker threads take **5.9 minutes** on a 4-core container. The workers are capped at 4, or one fewer than the machine's cores (`AUTO_FLOOR_WORKERS` overrides this). Every seed is fixed, so two runs give the same cells. In CI it takes about 7.4 min. That was too much for `verify`'s 20-minute limit (verify was at 18.2 min), so it runs in a `story-floor` job of its own beside verify (`npm run test:story-floor`). That job has a 15-minute limit and isn't in deploy's needs. It always plays on a push to main. On a pull request it plays when anything its bouts load changed, and otherwise it reports success without playing (the lead's call, Dec 22: a red main costs more than a few extra runs). That covers all of `engine/` and `content/`, the app modules the Story bout imports, their scripts and the floor's own files; the set was traced from what the check loads. The test file sits in neither test tier (`jobs` in `tests/slow-tests.json`). | `scripts/story/check-auto-floor.mjs`; the `story-floor` job in `.github/workflows/deploy-pages.yml`; `tests/build/ci-story-floor.test.mjs` |

**Today's list, worst first** (the Story lane retunes the content):

| Chapter | Cell |
|---|---|
| bento-1 | Fights average 60%. CORE-014 is at 48%, and CORE-029 and CORE-012 at 65%. The elite averages 43% and the boss (CORE-001) 43%. |
| ch-026-1 | Fights average 79%. CORE-031 is at 63%, with 9 of 12 bouts under 75%. |
| parry-1 | The boss (CORE-014) is at 59%. Fights average 82%. |
| ch-006-1 | Fights average 79% (CORE-029 at 74%), Carbons 79% and the boss 71%. |
| ch-036-1 / ch-033-1 | The bosses are at 72% and 73%. ch-036-1's fights average 83%, with CORE-040 at 76%, and its elite is at 69%. |
| ch-007-1 / ch-040-1 / ch-005-1 | One opponent each has bouts under 75%: CORE-031, CORE-031 and CORE-033. ch-005-1's elite is at 67%. |

**What moves a cell.** In a quick test, taking 4 HP off an opponent lifted a weak pairing by about 10 points. That doesn't rescue one under about 65%, which needs another opponent in `bouts.fights.opponents` or on a pinned tile. Global `scaling` and `startingHp` are blunt: they also lift chapters already at 90% or better.

**Next.** The simulator gets recalibrated so the designers' checks agree with this one: its bases are refit, and a generated matchup table goes in canonical JSON with a drift check. That is the follow-up PR.

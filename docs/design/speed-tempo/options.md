I did not write options.md. My harness does not allow subagents to write report .md files, so the full options write-up is below. The sim scripts and raw JSON results are in /tmp/claude-0/-home-user-dojo-deckbuilder-2b/c16cb258-74b6-594b-aa7b-7a76e58cecbb/scratchpad/speed-tempo-study/sim/options/. That folder holds rules.mjs (the candidate rules, written as study-only subclasses), screen.mjs, verify.mjs, screen.log, screen2.log and screen-<printing>-<rule>.json. rr.mjs, a full round-robin script, is there too but did not run (see the round-robin caveat below). No repository, commit or merge station was touched.

**Recommendation: Option C, "Initiative".** Use it with Tempo that grows with the Speed lead in both printings. The Second Printing also needs one more lever: an "Evade" printing rule, or a re-price of its 11 Speed-4 fighters during the per-card pass. Speed stays a stat, with one job and one sentence.

## How it was measured
- **Setup:** origin/main exported, Certified bot in both seats, Quick Duel. Fighters were picked by stats or by seeded index, never by ID.
- **The main balance number is the fighter Speed tiers as printed.**
  - SPD4 v SPD3 is each of the 11 Speed-4 fighters against a fixed half of the 28 Speed-3 fighters, both seats: n=308, about ±5.6 points.
  - SPD2 v SPD3 is the 2 Speed-2 fighters against all 28, both seats: n=112, about ±9 points.
  - 50% means a Speed point is priced fairly against the ATK+DEF+SPD=9 budget.
- **Value of one point:** "+1 SPD" is a paired probe with 200 seeds, about ±8 points. Baseline paired values are from the earlier 500-seed study.
- **Round-robin caveat:** the machine was heavily loaded (load average 27 on 4 cores), so I cut sample sizes and skipped the full 41×41 round robin. Read differences under about 6 points as noise.
- **Baseline:**
  - First Printing: SPD4v3 46.8% on this subsample (41.6% on the full field), SPD2v3 59.8%. +1 SPD is worth +20.0, against +29.4 for ATK.
  - Second Printing: SPD4v3 24.4% (25.2% on the full field), SPD2v3 76.8%. +1 SPD is worth +16.4, against +37.0 for ATK.
  - So fast fighters pay a full ATK/DEF point for a Speed point that is worth about 0.5–0.7 of one. The gap is badly out of balance in the Second Printing.

## Candidate rules screened (win rate %, First | Second)
| Rule | SPD4v3 | SPD2v3 | +1 SPD |
|---|---|---|---|
| As printed | 46.8 \| 24.4 | 59.8 \| 76.8 | 20.0 \| 16.4 |
| A-focus: faster fighter +1 Focus each turn | 51.6 \| 27.6 | 53.6 \| 70.5 | 25.0 \| 13.5 |
| A-lead: Tempo = Speed lead, max +2 | 51.6 \| 34.1 | 53.6 \| 70.5 | 25.0 \| 18.5 |
| A-evade: faster defender +1 Guard on every Defense | 58.6 \| 33.8 | 50.9 \| 67.9 | 24.0 \| 21.5 |
| A-lead+evade | 63.6 \| 42.9 | 45.5 \| 61.6 | 29.5 \| 23.0 |
| A-focus+evade | 56.8 \| 36.4 | 42.0 \| 61.6 | 26.5 \| 17.0 |
| B: no Speed, ATK/DEF re-priced | 47.4 \| 45.8 | 58.0 \| 58.0 | n/a |
| C-init: Initiative holds Tempo, ties alternate | 50.3 \| 25.6 | 55.4 \| 74.1 | 20.5 \| 17.0 |
| C-init+lead: as C-init, Tempo +2 at a lead of 2+ | 53.9 \| 33.1 | 51.8 \| 73.2 | 24.0 \| 21.5 |
| C-full: C-init+lead plus Evade on Initiative | 67.2 \| 43.2 | 41.1 \| 62.5 | 32.5 \| 19.5 |

Under C-full, +1 ATK was worth +24.5 in the First Printing and +31.5 in the Second.

- **No single rule balances both printings.** Anything strong enough to fix the Second Printing (adding Evade) overshoots in the First: Speed-4 fighters reach 63–67%.
- **The two printings price stats differently.** ATK and DEF are worth more in the Second Printing.
- **Removing Speed without re-pricing collapses fast fighters.** From the earlier study, Speed levelled to 3 with Tempo off gives SPD4v3 of 19.2% (First) and 11.2% (Second).

## Option A: keep Speed and give it more weight (pick: A-lead)
- **Rule a new player reads:** "Each round the faster fighter goes first, and once a round adds its Speed lead (up to +2) to one Attack, or +1 Guard to one Defense."
- **Data and engine changes:**
  - The Tempo size becomes canonical data, for example `turn.tempo.attackPower: { perSpeedLead: 1, max: 2 }` in dojo-game.json and in the Second Printing runtime.json.
  - A generic resolver in the strike pipeline uses it; the existing `attackTempoSpent` hook already covers this.
  - The bot's strike estimate in engine/bots/difficulty.mjs (line ~188) must read the same function.
  - Labels: the mat breakdown shows "Tempo +2", and the "Tempo ready" chip appears only on the fighter who can use it.
- **Sim results:**
  - First Printing is balanced: 51.6 / 53.6.
  - +1 SPD rises from 20 to 25 (First) and from 16 to 18.5 (Second).
  - Second Printing stays badly off: 34.1 / 70.5.
  - A-lead+evade gets the Second Printing to 42.9 / 61.6, but overshoots the First at 63.6.
- **Risks:**
  - Golden digests (scripts/measure/engine-regression-fingerprint.mjs) and every seeded replay change.
  - Second Printing Locations that set Tempo to "+2 instead of +1" need a stacking rule: the Location sets the base and the lead adds to it.
  - Kata Problems puzzles must be re-checked with the solver.
  - Auto styles must be re-tuned: tests/mat/auto-styles.test.mjs and `npm run auto:styles`.
  - Story and Ladder are not affected through Bosses, which never use Tempo.
  - The tabletop rules text in content/rules.json changes.
- **Estimate:** 10–14 agent-hours.

## Option B: remove Speed and fold it into other stats
- **Rule a new player reads:** "Players take turns going first; the first player rotates each round."
- **Data and engine changes:**
  - Re-price fighters by stats: Speed-4 fighters +1 to their lower of ATK/DEF, Speed-2 fighters −1 from their higher.
  - Delete the Tempo rule, the table setting and the Bulletin's 2 Tempo incidents ("Slow Motion Week", "Power Outage").
  - Re-home every card effect that reads Speed:
    - First Printing: 46 `modifySpeed` effects, 10 `hasTempo`, 9 `isFastest`, 3 `targetSpeedHigher`, plus `isSlowest`, `selfSpeedAtLeast` and `minimumSpeed`. That is about 69 cards.
    - Second Printing: 9 cards, the Tempo spend and Location programs, and the Speed half of Rush Order, Wet Floor and Laminate.
  - Re-home the Green Belt "+1 SPD permanently" reward, Boss Speed, the Fundamentals Dummy's SPD 1, and Forge custom cards with Speed effects.
  - Remove SPD from the stat strip, loadout ledger and card faces.
- **Sim results:**
  - The re-price gives the best Second Printing tier balance of any option: 45.8 / 58.0. The First Printing is 47.4 / 58.0.
  - Caveat: the sim makes everyone Speed 3, so Speed-reading card text is dead rather than re-homed.
- **What gets simpler:** one less stat, no tie rules, no Tempo chip, one less word.
- **What breaks:**
  - About 80 cards need a redesign. AGENTS.md allows card content changes only one card at a time, after Phase 1 is approved.
  - Canonical fighter stats change in both printings.
  - Every golden digest changes, and Kata Problems, Forge, Story and Ladder Boss tuning and the tabletop rulebook all need rework.
- **Estimate:** 40–60 agent-hours, plus the owner's card-by-card reviews.

## Option C (recommended): Speed becomes Initiative, and Tempo goes with it
- **Rule a new player reads:** "At the start of each round, the faster fighter takes Initiative: they act first and hold Tempo, worth +1 on one Attack or Defense that round (+2 if they're 2 or more Speed faster). On a tie, Initiative alternates."
- **Data and engine changes:**
  - `hasTempoAdvantage` becomes "you act before that opponent in this round's locked turn order". In a 2-player match that means holding Initiative, and the same rule extends to Free-for-All and the Six-Fighter Brawl.
  - Tempo size grows with the lead, as in A. Speed is read once, at Honor.
  - Optionally, an "Evade" rule set only in the Second Printing's rules data: the fighter with Initiative gets +1 Guard on every Defense. It is a printing rule read from data, not an ID branch.
  - The mat shows one Initiative and Tempo marker on exactly one fighter, and the reason: "Initiative: SPD 4 vs 3" or "tie, referee".
- **Sim results:**
  - C-init+lead balances the First Printing: 53.9 / 51.8.
  - In the Second Printing it reaches 33.1 / 73.2, still short. Adding Evade there (C-full) gives 43.2 / 62.5. Alternatively, re-price the 11 Second Printing Speed-4 fighters during that printing's per-card pass.
  - +1 SPD is worth 24 (First) and 19.5–21.5 (Second).
- **Risks:**
  - Mid-round Speed changes (Rush Order, Green Belt, equipment) no longer grant Tempo that same round. They count from the next Honor.
  - Against a Boss, a player at equal Speed now always holds Tempo, because players already win Speed ties against Bosses. That is a buff in Story and Ladder and needs a difficulty re-check.
  - Golden digests change, Kata Problems need a solver re-check, Auto styles need re-tuning, and both printings and content/rules.json are affected.
- **Estimate:** 12–16 agent-hours, plus 3–4 for Evade in the Second Printing and 3–4 for the naming migration below.

## Naming plan: "Tempo" means one thing
- **Speed** is the stat.
- **Initiative** is who acts first this round. It is a new word for Speed's turn-order job.
- **Tempo** is only the once-a-round bonus. The glossary entry "Tempo Advantage" becomes "Tempo".
- **The table setting** becomes a house rule, "No Tempo", that switches the rule off. The Bulletin's "Slow Motion Week" copy already says "Tempo has been suspended", so it reads consistently.
- **The Auto battle style "Tempo"** is renamed "Hustle": "Stays quick, spends every Focus, keeps the hand moving." Its id `tempo` can stay as an alias for saved preferences, or be migrated, which means updating tests/mat/auto-styles.test.mjs.
- **The "Tempo ready" chip** shows only on the fighter who holds Tempo.

**Decisions for Tommy:**
1. Is C's one-sentence rule clear?
2. Should the Second Printing get the Evade rule, or a re-price of its Speed-4 fighters?
3. Is "Hustle" the right new name for the Auto style?
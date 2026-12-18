# Decisions: bosses-v3/quarterly

Folded into docs/owner-decisions.md by the lead. IDs are left for the lead to assign.

| ID | Decision | Why |
| --- | --- | --- |
| — | The Quarterly Review moves to Bosses V3 behind the same switch as Boss Blitz (`content/bosses/v3/roster.json` `live`), and only in the Second Printing; off, it is today's Quick Duel unchanged. | One switch for the whole V3 stack; V3 deals only Second Printing cards. |
| — | On V3 the review is the week's Regional Manager raid: `agendaEncounter(week seed)`, the week's Equipment on the Boss seat (an engine position), the same for everyone that week. The reel still shows the week's fighter as the Manager. | docs/bosses-v3.md §5; the agenda and seed were built and tuned in steps 2–3. |
| — | A raid needs a team of three (the Boss game refuses fewer, and the tuning measured three). Your picked fighter leads; the first two fighters you own after it, in catalog order, back it up, topped up from the catalog. The page says "Backed by …". | The conservative default: no new picker on a page W2-08 just reworked. Whether players pick all three is a question for the owner. |
| — | A raid attempt saves its team with the attempt (`CoachedAttemptSave.team`). | A paused attempt resumes by replaying its calls; a bench rebuilt from a changed collection would deal a different bout. |
| — | No extra coaching call at each new agenda item yet. | Calls are capped at `coaching.calls` (4) and validated on read; agenda calls need that contract changed. Proposed for a follow-up. |
| — | Co-op Boss Blitz tuning is split out of this PR. | Measured: two teams of three clear every V3 stage 100% (Certified Auto, 10 seeds per encounter) at co-op HP 1.4×, 2×, 2.6× and 3.2× of solo; validation caps co-op HP at 400. HP is not the lever: co-op needs more Boss pressure (a rules design choice). |
| — | The module lives apart (`app/today/quarterly-raid.ts`), imported only by the review page. | `quarterly-review.ts` is imported by Home, Today and the shell; the V3 encounters stay out of those bundles. |

## Bosses V3 is economy-neutral: the Quarterly Review and Boss Blitz (Dec 18) (economy lane, P2)

**Lead decision (Dec 18):** Bosses V3 is economy-neutral. Expected Merit per Quarterly Review week, and per Boss Blitz
attempt, stays within ±10% of today's figures (Bosses V2, the switch off). Any deliberate change goes to the owner as a
proposal, not a code change. This came from the V3 stack review's finding P2.

All figures come from `scripts/measure/bosses-v3-economy.mjs`. Every attempt is played by Certified Auto and paid by the
real economy: the mat's receipt (`matchReceipt`) and payroll, without day bonuses, which are the same whatever was
played.
- **Quarterly Review:** 40 seeded weeks of 2027, three leads each, so 120 attempts per switch position. Each is set up
  by `weeklySetup` and played as the review plays it (`startReview`, the coached agent on its opening plan).
- **Boss Blitz:** "Your ladder" and every Case, 20 seeds each.

### What was wrong

- **The match pay.** With V3 live, the review deals the Regional Manager raid in `dojo-drama`. Its receipt filed that
  mode and the Boss stage, so payroll applied the Boss stage multipliers and the effort ×2.
  - A watched (coached) attempt paid 9 instead of 6 for a loss.
  - A raid taken over on the mat paid as a Boss Blitz final: 120 instead of 40 for a loss, and 300 instead of 100 for
    a win.
- **The milestones.** The raid deals far more damage: a median of 53 against today's 20. So today's 20 / 40 / 60
  thresholds became routine, and a week's milestones paid 3.4 times as much.

### What changed

| # | Change | Where |
|---|---|---|
| Q-1 | An event can pay as another mode: `MATCH_EVENTS[kind].paysAs`. The receipt files that mode and no Boss stage. The weekly review pays as a Quick Duel on any Boss rules. It's a field on the event, never a branch on its id. | `app/result/match-events.ts`, `app/career/career-match.ts` |
| Q-2 | The week's damage milestones are chosen by the attempt's Boss revision. `earnRules.weeklyBoss.milestonesByBossRevision["3"]` is V3's table, and every other revision keeps today's. | `content/packs.json`, `engine/economy/wallet.mjs` `weeklyMilestones`, `applyWeeklyBoss` |
| Q-3 | V3's thresholds are 52 / 65 / 95 / 100 / 130 damage, with the same rewards as today's 20 / 40 / 60 / 90 / 120. Each sits where V3 players reach it about as often as today's players reach today's. | `content/packs.json` |

### The Quarterly Review, old and new

One attempt a week, per attempt:

| | Today (V2) | V3 before the fix | V3 now |
|---|---|---|---|
| Median damage | 20 | 53 | 53 |
| Match pay (a watched attempt) | 6 | 9 | 6 |
| Milestone Merit | 34.8 | 119.6 | 34.9 |
| Ticket Stubs from milestones | 0.17 | 1.17 | 0.17 |
| Booster Tickets from milestones | 0.02 | 0.03 | 0.02 |
| **Merit a week** | **40.8** | **128.6 (+216%)** | **40.9 (+0.4%)** |

Share of attempts reaching each milestone:

| Milestone (reward) | Today's threshold | Share today | V3 threshold | Share on V3 |
|---|---|---|---|---|
| 1 (40 Merit) | 20 | 53% | 52 | 55% |
| 2 (60 Merit + Ticket Stub) | 40 | 13% | 65 | 16% |
| 3 (80 Merit + Ticket Stub) | 60 | 4% | 95 | 2% |
| 4 (100 Merit + Booster Ticket) | 90 | 1% | 100 | 1% |
| 5 (150 Merit + Booster Ticket) | 120 | 1% | 130 | 1% |

A raid taken over on the mat now pays a Quick Duel by hand, as today: 40 for a loss, 100 for a win.

**Plain English:** the Quarterly Review pays the same on the new Bosses as it does today. The match pays as a Quick Duel,
and the damage goals move up to match the bigger fights.

**Re-check after the Manager's retune.** The Bosses lane is retuning the Regional Manager's agenda (target median
60-90 damage). V3's damage is bunched around 50-55, so the first threshold is sensitive: moving it by one point
changes the week's pay by about 3%. `tests/today/quarterly-v3-neutral.test.mjs` (slow tier) recomputes these 40 weeks
and fails above ±10%, so a retune that moves the damage fails CI until the table is re-measured with
`node --experimental-strip-types scripts/measure/bosses-v3-economy.mjs`.

**Edges:**
- Milestones are paid once per week and damage (`weekly:<week>:<damage>`). A week that mixed revisions could reach
  both tables, but the switch is global, so a week never mixes them.
- A real player makes up to three coached attempts a day, each with its own calls. The measure is one watched attempt
  on the opening plan per (week, lead), the same for both revisions, so the comparison holds. The absolute figures are
  a lower bound.

### Boss Blitz, per attempt: outside ±10% today, fix decided, built after the retune

| Per attempt | Today (V2) | V3 | Change |
|---|---|---|---|
| "Your ladder": win rate | 100% | 25% | |
| "Your ladder": Merit | 300 | 146 | **−51%** |
| "Your ladder": Merit per round | 19.2 | 10.7 | −44% |
| A Case: win rate | 100% | 45% | |
| A Case: Merit | 300 | 193 | **−36%** |
| A Case: Merit per round | 19.7 | 12.4 | −37% |

Where V3 attempts end ("Your ladder", out of 20): rival loss 5, mini-Boss loss 9, final-Boss loss 1, win 5. Cases,
out of 80: rival loss 1, mini-Boss loss 31, final-Boss loss 12, win 36.

**Plain English:** today Auto clears every Boss Blitz attempt, so each pays the full final-Boss win. V3's Bosses beat
the player more often, so an attempt pays about half on a ladder and two thirds on a Case. Per-bout rates are
unchanged; only the wins became rare.

**Lead decision (Dec 18): restore neutrality, sized after the retune.** Restoring ±10% is inside the rule already set,
so it is the lead's call, not an owner question. Only a deliberate change of pay would go to the owner.
- **The shape: credit the Bosses beaten, plus an effort multiplier.** A loss pays the win Merit of the last Boss
  beaten: a loss to the mini-Boss pays the rival's win, and a loss to the final Boss pays the mini-Boss's win. On top,
  V3's Boss Blitz effort bonus gets its own multiplier. It rewards progress through the ladder when wins are rarer, it
  never pays a loss like a win, and it's generic: a stage-credit rule in `earnRules.modes`, with the receipt carrying
  the stages cleared and no Boss ID anywhere.
- **The multiplier lives in content,** keyed by the same Boss revision as the Quarterly table. It isn't hard-coded.
- **Not built yet.** The win rates above (ladder 25%, Cases 45%) predate the Bosses lane's P6 retune, which targets
  ladder 35-45% and Cases 30-40% across at least four teams. A fix sized today would be sized against the wrong rates.
  When P6 lands, `scripts/measure/bosses-v3-economy.mjs` is re-run on P6's teams and seeds, and the one multiplier
  that puts both the ladder and the Cases inside ±10% is picked and built. If no single multiplier fits both, the lead
  hears the numbers first.

For scale, on today's pre-retune rates the credit with a ×2.5 effort bonus measures "Your ladder" about 247 (−18%) and
a Case about 314 (+5%). Raising only the effort bonus (×3.5) measures about 256 (−15%) and 337 (+12%).

| Boss Blitz, per attempt | Today (V2) | V3, no change | V3 with the decided shape |
|---|---|---|---|
| "Your ladder" | 300 | 146 (−51%) | measured after P6, within ±10% |
| A Case | 300 | 193 (−36%) | measured after P6, within ±10% |

Tests: `tests/today/quarterly-pays-as.test.mjs` checks that the weekly receipt files Quick Duel with no Boss stage
(watched, taken over, and today's review) and that the milestone table is chosen by revision.
`tests/today/quarterly-v3-neutral.test.mjs` is the measured ±10% guard.

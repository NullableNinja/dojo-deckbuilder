# Auto mode audit: every mode Auto can play that has no floor yet (owner priority B)

Folded into docs/owner-decisions.md by the lead at the end of the push. Report only: nothing in the game changes here.
The Daily Bout (docs/decisions/daily-auto-goal.md), the Job Board (Economy's floors) and Story Mode
(docs/decisions/story-auto-floor.md) have their own floors and are not repeated.

**Measured on main `a3657496`** (Dec 22, before Economy's Auto look-ahead change, K redeals), on the real engine through
`EngineSession`, with Auto in the player's seat (`controllers: [{ kind: "auto", style }]`) and each mode's own computer
in the others. 800 bouts per mode per style (95% interval about ±3 points at 80% and ±3.5 at 50%), all five styles.
Bout set-ups were rebuilt the way each mode launches them (`matSetup`, the Second Printing, the mode's table and
difficulty). Fighters and teams are drawn at random from the 41 base fighters, with no career, upgrades or card pool.

## Which modes have an Auto button

From `autoAllowedFor` (app/mat/engine-session.ts: one human seat, an event that does not say `auto: false`) and
the launches that pass `NEEDS_THE_PLAYER`.

| Mode | Event / mode | Opponent | Pays on Auto | In this audit |
| --- | --- | --- | --- | --- |
| Quick Duel (Play) | none / quick-duel | the player's choice (Student, Certified, Master) | yes, by the general Auto rules | measured at all three |
| Tag Team (Play) | none / tag-team | the player's choice | yes (effort ×2) | Certified |
| Free-for-All (Play) | none / standard-clash | the player's choice | yes (effort ×1.25, +15 Merit an extra opponent) | 3 seats, Certified |
| Boss Blitz | none / dojo-drama | the Bosses (original rules; V3 is not live) | yes (stages ×1, ×1.25, ×1.5; effort ×2) | measured |
| Cases | case / dojo-drama | the Case's Bosses, Certified | yes | all 4 Case files |
| Weekly Incident | incident / quick-duel | Certified | yes | all 5 incident tables |
| Quarterly Review | weekly / quick-duel | Certified, Manager at 250 HP | as a Quick Duel plus the damage milestones; level credit 0.346 | default coaching, no calls |
| Temp contract | temp-contract / quick-duel | Student → Certified → Master by hires | yes, plus hire pay | not re-measured (scripts/measure/temp-contract-measure.mjs) |
| Corporate Ladder | field-test, ladder-grudge | tiered by floor | field-test yes (owner row 145: Merit only by design); grudge no | not re-measured (has a band: ladder-measure Balanced 52–64%) |
| Personnel Files, Forge practice | personnel, forge | Certified | no | covered by Quick Duel at Certified |
| Boss preview | boss-preview | V3 Bosses | no | not measured (preview of V3) |

Not Auto: Orientation, The Fundamentals, Kata Problems and the Forge draft tryout (`auto: false`), the Quarterly
Review's Take over (`NEEDS_THE_PLAYER`) and Postcard friend duels (two human seats).

**Pay on Auto** is the same rule in every paying mode (content/packs.json earnRules.autoPlay):
- Merit is paid at 80% plus 20% × the share of turns played by hand.
- A Booster Ticket or Ticket Stub needs half the turns played by hand.
- An unwatched Auto turn earns none of the effort bonus, counts 10% toward the level, and is charged to the Timesheet.
- Watched Auto counts in full toward the level.

Only Story's events (handRateEvents) pay as by hand. The Daily Bout and the Job Board now say this before Fight
(docs/decisions/auto-pay-line.md); the modes below do not.

## Win rates (Auto in the player's seat, 800 bouts a cell)

| Mode | Balanced | Offensive | Defensive | Tempo | Combo hunter | Intended (docs) |
| --- | --- | --- | --- | --- | --- | --- |
| Quick Duel vs Student | 59.8% | 51.5% | 57.0% | 56.2% | **66.5%** | none per mode |
| Quick Duel vs Certified | 49.4% | 39.2% | 42.5% | 45.6% | **55.1%** | "every Auto style at least 25% against Certified" (docs/auto-battle-plan.md) |
| Quick Duel vs Master | 45.6% | 41.6% | 34.6% | 38.8% | **51.6%** | none |
| Tag Team, Certified | 56.5% | 51.4% | 44.6% | 49.4% | **66.6%** | none |
| Free-for-All, 3 seats, Certified | 34.9% | 28.9% | 30.5% | 29.4% | **39.1%** | none (a fair share is 33%) |
| Weekly Incident (Certified) | 48.0% | 40.6% | 40.0% | 41.4% | **55.5%** | none ("a Certified computer rival") |
| Boss Blitz (original rules) | 100% | 100% | 100% | 100% | 100% | "solo players win about 62%" (docs/game-modes-design.md); V3: full ladder 25–40% |
| Cases (4 files) | 100% | 100% | 100% | 100% | 100% | V3: each Case 25–45% |

- **Weekly Incident by table (Balanced):** fast-belts 45%, market-scramble 47%, no-tempo 49%, open-market 49%, power-outage 50% (n = 160 each).
- **Quarterly Review (default coaching, no calls, Balanced):** the Manager is beaten in 0.6% of bouts, which is expected: the score is damage. Median damage is **16** (p25 9, p75 27).

| Damage milestone | 20 | 40 | 60 | 90 | 120 |
| --- | --- | --- | --- | --- | --- |
| Share of reviews that reach it | 40.8% | 11.6% | 4.0% | 1.9% | 0.8% |

## What it says

1. **The Quarterly Review is the one that punishes Auto.** It is always Auto: the player coaches but never plays a turn. Yet uncoached Auto reaches the first damage milestone (20) in only 41% of reviews, and the Booster Ticket milestone (90) in 2%. The V3 target (median 60–90) is for V3, which is not live; under today's rules no target is written. Coaching calls raise this, so these numbers are a lower bound, but the mode pays mostly by milestones.
2. **Boss Blitz and Cases are won every time** by every style under the original Boss rules: 4,000 bouts each, no losses. That is far above the 62% the design notes record and the V3 bands (25–45%). It is not an Auto punishment; it is a balance question for the Bosses lane. It is worth a cross-check with their own measure before anyone acts on it: the bouts are real (three Boss stages, each defeated, `victory` filed), but the team ends at full HP, which looks like the original Bosses no longer threaten a Second Printing team.
3. **The Weekly Incident sits near a coin flip for Balanced** (48%) and near 40% for three styles. No incident table is an outlier (45–50%). It pays like a match and is the same pairing for everyone that week, so a player's real chance is that one pairing's, which this average hides.
4. **Combo hunter is the strongest style everywhere** (by 5–10 points over Balanced), and Balanced is second. Offensive and Defensive trail. The Daily's "Balanced is best at it" holds only for the Daily's goals (docs/decisions/daily-auto-goal.md), where Balanced met 86% against Combo hunter's 77%.
5. **Quick Duel, Tag Team and Free-for-All are fair.** Their opponent is the player's choice, every style clears the documented 25% against Certified (the lowest is 39%), and Free-for-All's 35% is a fair share of three seats.

## Recommended floors (data plus a ratchet, as Story and the Job Board do)

Floors are content data checked by a slow test, with today's misses listed as known so main stays green. They are
measured on fixed seeds at 800 bouts a cell, and a miss outside the 95% interval fails.

| Mode | Floor | Today |
| --- | --- | --- |
| Quarterly Review | Default-coaching Auto reaches the first damage milestone in at least 60% of reviews, and its median damage is at least that milestone. (The milestone may move rather than the Manager.) | **fails** (41%, median 16) |
| Weekly Incident | Balanced at least 50% averaged over the tables, every table at least 45%, and every style at least 40%; also each week's fixed pairing at least 45% for Balanced | borderline (48%; 3 styles at 40–41%) |
| Quick Duel vs Certified | Balanced at least 45%, every style at least 35% (raises the documented 25%) | passes |
| Quick Duel vs Student | Balanced at least 55% | passes |
| Tag Team, Certified | Balanced at least 50%, every style at least 40% | passes |
| Free-for-All, 3 seats | Balanced at least a fair share (33%), every style at least 25% | passes |
| Boss Blitz and Cases | No floor under the original rules (100% today). When V3 goes live, its own bands apply (docs/bosses-v3.md), and those sit far under 80% by design: whether owner priority B moves them is the owner's call. | — |
| Ladder, Temp contracts | Wire their existing bands (ladder-measure, temp-contract-measure) into the same ratchet rather than a new floor | not re-measured |

Disclosure: the Auto pay line (docs/decisions/auto-pay-line.md) could go on the Weekly Incident and Boss Blitz
launches too. They pay by the same rule and say nothing of it before the bout.

## How it was measured (to reproduce)

Per bout: `new EngineSession({ ...matSetup(launch, { rulesVersion, table: withEdition(table, "second-printing"), difficulty }), humanSeats: [], controllers: [{ kind: "auto", style }], career: false })`, then `runToEnd(12000)`.
- Seat 0 is Auto; the other seats keep the mode's computer.
- A win is `winner === 0`.
- `EngineSession.cardPoolSource` and `careerSource` are switched off.

The launches per mode:
- **Quick Duel, Tag Team, Free-for-All:** default table (tempo, locations, balanced Market).
- **Boss Blitz:** `mode: "dojo-drama"`, a random team of 3.
- **Cases:** each file's team, Bosses and table, Certified.
- **Weekly Incident:** each `INCIDENTS` table (app/home/bulletin.ts), Certified.
- **Quarterly Review:** `weeklySetup(week, lead, owned)` through `startReview` (app/today/quarterly-coaching.ts) with no coaching calls, for weeks W01–W52.

Seeds are fixed (`100000 + 37 i`) and fighters are drawn with the engine's seeded `Rng`. The script was a scratch
file in the Daily lane's session; it can be committed as scripts/measure/auto-mode-audit.mjs if the lead wants the
floors built.

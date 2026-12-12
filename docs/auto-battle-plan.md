# Auto battle and Take over on the real mat: plan

Status: **built** (Dec 11, branch `auto-battle`): seat controllers, the five styles and their habits, Take over from
here and the restart, background finishing and filing, the saved control log, the Merit split and the Daily Bout's
Assisted mark (§4 steps 1, 2, 4 and 5), and the mat (step 3): the AUTO button, the style sheet, the Take over bar with
speed and Skip, the Leave sheet, filing at match end, the "finished" card on the mat and on every page, and the launch
request's `auto` option for every mode in §1. The Ladder fold-in (step 6) is next. Built on the owner's request of Dec 11 ("I want the
user to be able to step into the battle at any time and take over… switch to auto battle and it'll pop-up the screen and
take over… let them choose a 'style of play'"), the lead engineer's defaults of the same day, and decisions 133, 145, 147,
148, 182, 185, 187, 209, 225 and 232 in `docs/owner-decisions.md`.

Scope: auto battle and take over **on the real mat** (`app/mat/match-table.tsx` and its phone, tablet and desktop
layouts), as a capability any mode switches on through its launch request. Story Mode v2's board, saves and accounts,
mode unlocks, the Forge and the card programs belong to other teams; this plan touches none of their files
(`app/story-*`, storage adapters, unlock gating, `app/card-forge*`, `content/editions`). Story Mode v2 gets the feature
by launching its bouts with the request described in §3.9.

---

## 1. What you will see (for the owner)

### On a phone, in the middle of a fight

The mat looks like the approved combat mockup: the round and the Initiate / Yell / Ascend steps along the top, the
opponent's strip, the two fighters on the scene, your strip with HP and Focus, your hand fanned along the bottom, and the
big action button in the thumb zone.

**The Auto button.** A new square paper button sits in the top bar, between the turn steps and the fight-log button. It
says **AUTO**. It is there in every match against the computer (the list is in "Where Auto is" below) and never in a
match against a friend.

**Choosing a style.** Tap AUTO and a sheet slides up from the bottom: **"Hand the fight to Auto. How should it fight?"**
Five style cards, one line each:

| Style | What it does |
|---|---|
| **Balanced** | The best play on offer, every time. (The default.) |
| **Offensive** | Hits first and hard, buys power, takes small hits to keep its swings. |
| **Defensive** | Blocks everything it can, buys armour and guard, wins by outlasting. |
| **Tempo** | Stays faster than the opponent, spends every point of Focus, keeps the hand moving. |
| **Combo-hunter** | Learns Combos, sets them up and cashes them in. |

Each card shows three small paper gauges (Attack, Guard, Focus use) so the difference is visible at a glance. The last
style you used is already picked. Tap **Start Auto** (the orange button) and your fighter starts playing on its own,
from exactly where you are, even halfway through a defense window. The match never pauses to switch.

**While Auto plays.** A strip of ink-blue paper tape across the bottom reads **AUTO · OFFENSIVE**. Your hand stays on
screen, dimmed, so you can see what you hold; when Auto picks a card, that card stands up out of the fan for a moment
before it is played, the same way your own tapped card does. Every Auto play appears in the fight log exactly like
yours, and the log notes when Auto took the seat and when you took it back. Under the tape:

- **Take over** (the big orange button, where your action button was).
- **1× · 2× · 4×** speed. 1× is a readable pace, about the speed of the computer opponent today.
- **Skip to result**: the rest of the match is played at once and you go straight to the K.O. and the result.

**Taking over.** Tap **Take over** and two choices appear:

- **Take over from here** (the default): you have the seat this instant, in exactly the position Auto left it, mid-turn
  or mid-window included.
- **Start this bout over**: the same match from the first bell (same fighters, same shuffle, same Market), with you
  playing. What Auto did is thrown away.

You can switch back and forth as often as you like.

**Switching apps.** If Auto is on and you switch to another app or tab (or lock the phone), Auto keeps going and
finishes the bout without you, at full speed. When you come back, a paper card waits on the mat:
**"Your fighter finished the bout."** It shows the result (won or lost, the round, your HP left) and what it paid, with
**See the result** (the usual K.O. moment and result certificate) and **Watch it back** (the bout reel replay). A quick
glance at a notification (under 3 seconds) does not count as leaving: the bout carries on where you left it.

If Auto is off when you switch apps, nothing changes from today: the match waits for you.

**Leaving the mat.** "Leave the mat" in the menu now asks: **Hand it to Auto and go** (pick a style, Auto finishes the
bout, you go wherever you were going), **Keep it for later** (the match is saved and waits, as when you reload), or
**Abandon this match** (today's behaviour). If Auto finishes while you are on another page, the same "Your fighter
finished the bout" card appears at the top of whatever page you are on, and the bout is already filed: its Merit is
paid, a Story Mode board or a Corporate Ladder run has its result, the Daily Bout has its score.

**Closing the app.** If the app is closed or reloaded while Auto has the seat, the bout is finished when you next open
the game, and the card is waiting. Because Auto plays from the match's seed and its style, the bout ends exactly as it
would have if the phone had stayed on.

### What it pays

Merit is split by the share of your turns you played yourself:

- all your turns played yourself: **100%** of the match's Merit, as today;
- all of them on Auto: **75%**;
- anything in between, in a straight line. Played 2 of 8 turns yourself: 81%. Half: 87.5%.

A turn counts as yours if you made every decision in it yourself; a turn you handed to Auto at any point counts as Auto.
The payroll shows the split on its own line ("Auto played 6 of 8 turns: 81% of Merit"). There is no daily cap on this.
Card stamps count only the cards you played yourself.

**Daily Bout.** A Daily Bout score made with any Auto turns is marked **Assisted** on the Daily Bout board and its share
card, next to the score.

### Where Auto is

| Match | Auto? |
|---|---|
| Quick Duel and the Play formats (Tag Team, Free-for-All, Boss Blitz) against the computer | Yes |
| Story Mode bouts (board encounters, elites, act elites, the finale's bout) and story chapters | Yes |
| Corporate Ladder bouts fought on the mat | Yes |
| Career matches, Personnel sparring, Job Board contracts, the Weekly Incident | Yes |
| Boss Blitz and Case Files | Yes |
| The Daily Bout | Yes (marked Assisted) |
| Kata Problems (a puzzle), The Fundamentals (an exam), Orientation Day (a lesson) | No: they need you |
| Fight a Friend (pass-and-play), postcard duels, online duels | Never: another person has a seat |
| The Quarterly Review | Already a coached auto-battle in the bout reel; unchanged |

### Tablet and desktop

The same controls: the AUTO button sits in the mat's top bar beside the sound toggle, the style sheet opens as a centred
dialog, and the Take over bar takes the place of the action buttons under the hand. Nothing else on those mats moves.

---

## 2. What exists today (the map)

### 2.1 Bot policies and their knobs

- **`engine/bots/difficulty.mjs`** is the one bot. `difficultyPolicy(level)` builds a policy
  `{ chooseAction(game, legal), chooseChoice(game, pending) }` from a profile: `student`, `certified`, `master`.
  Profile fields: `skipDefenseChance`, `reactionChance`, `shuffledAttacks`, `readsOpponent`, `peeksAtHand` (Master only,
  decision 48), `defenseStyle` ("biggest" | "efficient"), `market` ("sticker-price" | "balanced" | "planned" |
  "power" | "guard"), `learnComboChance`, `combosWithLeftoverFocus`, `activatesEquipment`, `choosesTargets`,
  `lookahead` (Master tries each option on a `cloneGame` copy, plays the turn out with Certified judgement and scores
  the table with `evaluate`: own HP + 0.45 XP + 0.25 Focus against the average opponent), `randomUpkeep` (Student).
- **`coachedPolicy(level, habits)`** lays a game plan over a level. Only four habits may change, validated by
  `GAME_PLAN_HABITS` / `validateGamePlan`: `skipDefenseChance`, `reactionChance`, `defenseStyle`, `market`.
- Card knowledge comes only from printed data (stats, subtypes, zones, structured effects); no card ID or name is read.
- **Randomness:** `chance(game, salt)` hashes the RNG state, the event count and the turn counter **without advancing
  the RNG**. A probe on Dec 11 wrapped Certified and Master policies on both printings (24 full matches) and checked
  `game.rng.state` before and after every call: it never moved. A policy's choice is therefore a pure function of the
  table, its profile and the salt.
- **`engine/bots/bots.mjs`** holds the older `cardScore` weights (`aggression`, `economy`, `fortress`, `balanced`), still used by
  the "power" and "guard" markets. `engine/bots/policies.mjs` has `baselinePolicy` (the engine's default action) and
  `randomLegalPolicy`.
- **Speed of a whole match on auto** (probe, this container, median / worst of 6 matches): First Printing Certified 35 /
  44 ms, Master 69 / 110 ms; Second Printing Certified 82 / 138 ms, Master 200 / 362 ms. A phone is several times
  slower, so finishing a match at once costs well under two seconds even in the worst case.

### 2.2 How the Corporate Ladder and the Quarterly Review run bots

- **Corporate Ladder** (`app/ladder/ladder-page.tsx` `autoBattle`): a fresh `EngineSession` with `humanSeats: []` and a
  `seatPolicy(mine, theirs)` wrapper (your agent at Master, the opponent at the floor's difficulty) plays the whole bout
  synchronously in a blink, taking an HP snapshot per `stepBots(200)` step. The bout is filed at once (run, Personnel,
  career receipt with `auto: true`, Forge ledger), then `app/mat/bout-reel.ts` turns the event log into beats that
  `app/mat/bout-reel-dialog.tsx` animates (2× speed, Skip, Escape; reduced motion honoured; "Watch auto-battles play out"
  can turn it off). "Fight it yourself" queues the same seeded bout onto the mat instead.
- **Quarterly Review** (`app/today/quarterly-coaching.ts` `CoachedBout`): the same seat wrapper, with your seat on
  `coachedPolicy("master", plan.habits)`. At rounds 3, 5, 7 and 9 it stops for a coaching call and swaps your policy
  (`coach(planId)`); the week's seed plus the calls decide the bout. Plans are data in `content/quarterly-review.json`.
  This is the precedent for this plan: **a switch of policy for one seat in the middle of a match, replayable from the
  seed and the switches.**
- **Instant Replay** (`app/replay/replay-reel.ts`) builds the reel from the engine's replay of a saved match: the "Watch it
  back" button in §1 reuses it.

### 2.3 How the mat drives the human seat

- `app/play/play-setup.tsx` hosts the mat: `takeLaunch()` (from `app/play/launch-queue.ts`) or a saved duel (`"resume"`) becomes
  `<QuickDuelMat start=…>`.
- `QuickDuelMat` (`app/mat/match-table.tsx`) builds the `EngineSession` with `humanSeats: [0]` and saves
  `session.save()` to localStorage (`ENGINE_DUEL_STORAGE_KEY`) after every move; it clears the save when the match ends
  or on **Leave the mat** (which abandons the match).
- `QuickDuelTable` reads `session.legalFor(HUMAN)` and the pending choice, and the human acts through `act(action)` and
  `choose(optionId)`. The computer moves in one `useEffect`: when the human is not to act, a `setTimeout` of
  `max(650 ms, the beat on screen + BEAT_GAP_MS 250)` (150 ms with reduced motion) calls `session.stepBots()`, which
  stops at each visible beat. A friend's standing orders (`autoChoice`, postcards) answer that friend's windows.
- Layouts: `app/mat/phone-mat.tsx` (top bar `pm-top`, HUDs, arena, hand fan, `PhoneDock` "Next legal action" in the thumb
  zone), the tablet portrait layout in `app/mat/tablet-mat.css` (decision 244), and the desktop mat in
  `quick-duel-table.tsx`. `app/mat/mat-view.ts` turns engine state into phase words, the latest exchange and
  `fightLog(game, human)`.

### 2.4 Where a seat's choices enter the engine session

`app/mat/engine-session.ts` `EngineSession`:

- `setup.humanSeats` is fixed at construction; `isHuman(seat)` and `humanToAct()` read it.
- `waitingOn()` names the seat the game waits on (the pending choice's player, else the active player outside Honor).
- `act(action)` / `choose(optionId)` → private `apply(decision)` → `game.applyAction` / `game.resolveChoice`, then the
  decision is pushed onto `decisions`.
- `stepBots()` moves every non-human seat with **one** policy (`setup.difficulty`, or a wrapper passed to the
  constructor), retrying the other options if the engine refuses the preferred one.
- `save()` is `{ format: 1, setup, decisions }`; `restore(saved)` rebuilds by replaying the decisions. Who made a
  decision is not recorded.

### 2.5 How a hidden tab behaves today

Nothing on the mat listens for `visibilitychange` or `pagehide` (the only listeners are the banter idle timer and Paper
Foley's mute). So:

- The human seat simply waits.
- The computer's `setTimeout` steps are throttled in a hidden desktop tab (at least 1 s each, and once a minute after
  five minutes under Chrome's intensive throttling), and frozen outright on a phone when the app is switched or the
  screen locks (iOS freezes the page at once; Android Chrome soon after).
- Navigating to another page unmounts the mat but keeps the localStorage save; `#play` resumes it on the next visit.
  A reload resumes it too. **Leave the mat** clears it.
- A match that ends while its result panel is not yet open is noted for Story Mode only (`app/result/finished-bouts.ts`,
  decision 232); its **Merit is recorded only when the payroll panel mounts** (`app/career/career-payroll.tsx` calls
  `recordSessionResult`). A tab closed between the K.O. and the payroll loses that match's pay today. This plan fixes
  that as a side effect (§3.7).

### 2.6 How results and pay are filed

- `app/result/match-events.ts`: the event registry (label, `pays`, `shared`, `banter`, `returnTo`).
- At match end the mat notes the bout (`noteFinishedBout`) and files Personnel (`recordPersonnel`). The rest is filed by
  React components on the result certificate: the payroll (`recordSessionResult` and `recordForgeMatch` in
  `app/career/career-payroll.tsx`) and each kind's verdict (`app/result/match-verdicts.tsx`: `DailyReceipt` files the Daily Bout
  score, `FieldTestVerdict` the Ladder bout, `CaseVerdict`, `JobVerdict`, `ExamVerdict`, `QuarterlyVerdict`,
  `StoryVerdict`, and `StoryModeVerdict`; Story Mode's board also files noted bouts on its next visit).
- `app/career/career-match.ts` `matchReceipt(session, { auto })` builds the receipt: `auto` files on the `auto-battle` table
  (`content/packs.json`: `meritShare` 0.6, `bonuses: false`, `dailyMeritCap` 750, merit only) and stamps no cards;
  otherwise `vs-bots` with `played` from the seat's decisions. `engine/economy/collection.mjs` `applyMatchResult` applies table
  share, bonuses, caps and tickets.

---

## 3. The design

### 3.1 Seat controllers in the engine session

A seat's **owner** and its **controller** become two things:

- **Owner** (unchanged): `setup.humanSeats`, who the seat belongs to. It decides pay, Personnel, the result's "you".
- **Controller**: who is making the seat's decisions right now: `{ kind: "person" }` or
  `{ kind: "auto", style: "<style id>" }`. Computer seats are `{ kind: "computer" }` and keep the match's difficulty.

A small framework-free module, **`engine/seat-control.mjs`**, holds the pieces the browser, the simulator and online play
share:

- `ControlLog`: an append-only list of `{ at, seat, controller }`, where `at` is the number of decisions taken when the
  switch happened. The controller of a seat at decision *i* is the last entry for that seat with `at <= i`.
- `controllerPolicy(controller, { difficulty, styles })`: the policy for a controller (computer → `difficultyPolicy`,
  auto → the style's policy from §3.3). Cached per controller, so a switch back and forth does not rebuild anything.
- `turnLedger`: per owned seat, each of the seat's turns with who decided in it (§3.8). A seat's turn is its own turn
  (from the engine's `turns` counter when it became the active player) plus every window it answers before its next turn.
  A choice the seat answers as its own turn opens, before its first action (a Second Printing upkeep program), is that
  turn's (review, Dec 11: it had been counted with the turn before, so handing over as a turn opened charged both).

`EngineSession` (`app/mat/engine-session.ts`) changes:

- `controllerOf(seat)`, `setController(seat, controller)` (appends to the log; a no-op if unchanged; refused for a seat
  the setup does not allow Auto on, §3.9).
- `waitingOn()` is unchanged. `personToAct()` replaces `humanToAct()` (kept as an alias): a seat is waiting **and** its
  controller is a person.
- `stepBots()` moves every seat whose controller is not a person, each with its own controller's policy, so an Auto
  seat and the computer opponent alternate as the game asks. It already stops at each visible beat; it also stops right
  after any decision of an Auto seat when the caller asks for a paced step (`stepBots({ pace: "decision" })`), so the mat
  can show each Auto choice.
- `runToEnd()`: steps until the match is over or a person must act (used by Skip and by background play). Guarded by the
  same 3000-step limit as the Ladder.
- **Mid-window switches are ordinary.** A defense, reaction, reversal, zone or card choice is a pending choice for its
  seat. If Auto takes the seat while a choice is open, Auto answers it on its next step; if the person takes the seat
  while Auto was about to answer, the mat cancels its timer and the choice is the person's. Nothing in the engine knows a
  switch happened.
- `save()` adds the log: `{ format: 1, setup, decisions, control?: ControlLog }`. `restore()` replays the decisions,
  applying each log entry at its `at` index, so the controller and the turn ledger come back exactly. A save without
  `control` is a match played by a person throughout (every save made before this feature).

The Corporate Ladder's and the Quarterly Review's `seatPolicy` wrappers become two uses of the same thing
(`humanSeats: [0]`, seat 0 on Auto from decision 0), and are folded into it in the last build step (§4, step 6). Their
event streams must not move (a test pins them).

### 3.2 The determinism contract

1. **An Auto decision is reproducible from the table, the seed and the style.** Policies read the table and use
   `chance()`, which never advances the RNG (§2.1). The style's policy is built from data alone.
2. **Switching controllers never touches the RNG.** The RNG moves only inside `applyAction` / `resolveChoice`. A switch
   adds a log entry and nothing else, so the rest of the match differs only by the choices made.
3. **Tests that pin it** (§3.13): (a) a seat on Auto from the start gives the same decisions as the Ladder's wrapper with
   the same style; (b) a match where the person takes over at decision *k* and then plays exactly what Auto would have
   played is identical, event for event and RNG state for RNG state, to the all-Auto match; (c) save, reload and restore
   at any decision, with any switches, gives the identical game; (d) the 200-game Quick Duel fingerprint and the Ladder
   and Quarterly Review digests do not move.

### 3.3 The five styles, as data

Styles live in **`content/auto-styles.json`**:

```json
{
  "$comment": "Auto battle styles (docs/auto-battle-plan.md §3.3). Each style is a game plan for coachedPolicy: habits only, read from printed card data, validated by engine/bots/difficulty.mjs GAME_PLAN_HABITS. Never a card or fighter ID.",
  "base": "master",
  "peeksAtHand": false,
  "default": "balanced",
  "styles": [
    { "id": "balanced", "name": "Balanced", "line": "The best play on offer, every time.", "gauges": { "attack": 2, "guard": 2, "focus": 2 }, "habits": {} },
    { "id": "offensive", "name": "Offensive", "line": "Hits first and hard, buys power, takes small hits to keep its swings.", "gauges": { "attack": 3, "guard": 1, "focus": 2 },
      "habits": { "market": "weighted", "marketWeights": { "attack": 4, "guard": 1, "focus": 1, "speed": 1 }, "defendFrom": 3, "practice": "eager", "reactionFrom": 4, "evaluation": { "ownHp": 0.7, "foeHp": 1.4 } } },
    { "id": "defensive", "name": "Defensive", "line": "Blocks everything it can, buys armour and guard, wins by outlasting.", "gauges": { "attack": 1, "guard": 3, "focus": 1 },
      "habits": { "market": "weighted", "marketWeights": { "attack": 1, "guard": 4, "focus": 2, "equipment": 2 }, "defenseStyle": "biggest", "defendFrom": 0, "practice": "never", "reactionFrom": 1, "evaluation": { "ownHp": 1.5, "foeHp": 0.8 } } },
    { "id": "tempo", "name": "Tempo", "line": "Stays faster than the opponent, spends every point of Focus, keeps the hand moving.", "gauges": { "attack": 2, "guard": 1, "focus": 3 },
      "habits": { "market": "weighted", "marketWeights": { "speed": 4, "focus": 2, "attack": 2, "cost": -1 }, "spendFocus": "all", "practice": "eager", "evaluation": { "focus": 0, "speed": 1 } } },
    { "id": "combo-hunter", "name": "Combo-hunter", "line": "Learns Combos, sets them up and cashes them in.", "gauges": { "attack": 2, "guard": 2, "focus": 3 },
      "habits": { "market": "weighted", "marketWeights": { "kata": 3, "focus": 2, "attack": 2 }, "learnCombo": "always", "spendFocus": "save-for-combo", "evaluation": { "momentum": 1 } } }
  ]
}
```

The numbers above are the **starting point**; step 2 of §4 tunes them against the measurements in §3.4 and the file
records the tuned values. The sheet in §1 reads `name`, `line` and `gauges` from this file, so renaming a style or adding
a sixth is a data change.

**Base level.** Auto plays with Master's judgement (the Corporate Ladder's agent plays at Master, decision 133) but with
`peeksAtHand: false`: it sees only what you can see on the table. Master's look-ahead decides attack order, zones,
Defenses and Reactions by simulation, so habits that only changed Certified's rules would vanish under it; the
`evaluation` weights carry the style into the look-ahead's scoring of the table instead.

**New habits** (added to `GAME_PLAN_HABITS` in `engine/bots/difficulty.mjs` with strict validators; all read printed stats,
subtypes and structured effects only; the Quarterly Review's coaching plans can use them too):

| Habit | Values | What it changes |
|---|---|---|
| `market: "weighted"` + `marketWeights` | weights −5..5 for `attack`, `guard`, `focus`, `speed`, `cost`, `kata`, `equipment` | One generic Market score from printed Attack Power, Guard, Focus value, Speed effects, price, subtype. Replaces the hard-coded `aggression` / `fortress` weight triples for these uses. |
| `defendFrom` | integer 0–6 | The smallest expected damage (the bot's own `attackEstimate − blockEstimate` with no card) worth spending a Defense card on. 0 = block everything. A judgement, unlike `skipDefenseChance`'s coin flip (decision 185 found blind skipping only loses HP). |
| `reactionFrom` | integer 0–6 | The same threshold for Reactions and Equipment activations in the Reaction Window. |
| `practice` | `"eager"` \| `"spare"` \| `"never"` | Turning Defenses into Focus in Yell: any Defense (the richest in Focus), only a Defense beyond the best one in hand, or never. (`"eager"` is today's behaviour.) |
| `spendFocus` | `"all"` \| `"planned"` \| `"save-for-combo"` | At Ascend: the set that buys the most cards (best such set first); today's purchase plan; or keep back what the offered Combo costs to learn. |
| `learnCombo` | `"always"` \| `"leftover"` \| `"never"` | Learning an offered Combo: at once, only with Focus no purchase wants (today's Certified and Master), or never. With `"always"`, a Second Printing draft or Breakthrough learns the Combo its own cards can set up best (the engine's `comboDeckFit`: the Attack it plays, the cards it selects, the Equipment it spends or counts, read from printed data), then one used in its own Yell, then the cheapest in Momentum; it keeps what it knows when no offer beats its least usable Combo, and forgets the least usable. |
| `useCombos` | `"always"` \| `"judged"` | `"always"` takes every Combo the engine offers in a Defense window, even where Master's look-ahead would weigh it (`"judged"`, today's), and cashes an Ascend-window Combo before buying. |
| `evaluation` | multipliers 0–3 for `ownHp`, `foeHp`, `xp`, `focus`, `speed`, `momentum` | The weights of the look-ahead's table value (`fighterValue` / `evaluate`). Defaults reproduce today's numbers exactly (Speed and Momentum count 0). Momentum is counted in Hits' worth (one Hit or Block fills `perHit`), so a weight of 1 values a Hit like 1 HP. |

**Not peeking reaches the look-ahead.** Master's look-ahead plays each option forward on a copy of the table, and a
plain copy holds the opponent's real hand, so `peeksAtHand: false` alone changed nothing. A policy that does not peek
now looks ahead on a copy where each opponent's hidden hand is dealt again from the cards it could be (its hand and
deck together), and its own deck is put in an order it cannot know either (review, Dec 11: the copy had kept the real
next draws, so a card that draws was weighed on cards no player could see), both seeded from the table without
advancing the game's RNG, and every option is weighed on the same deal. Master (which peeks, decision 48) is unchanged
to the decision.

Every habit's default reproduces today's behaviour, so `balanced` with `{}` is today's Master minus peeking, and the
existing Certified, Master and Quarterly Review games do not move.

### 3.4 Measuring the styles

A seeded report, **`scripts/measure/auto-styles-report.mjs`** (`npm run auto:styles`), plays each style in seat 0 against the
same opponents (Student, Certified and Master, each fighter pair from a fixed list, 60 seeds per cell, both printings,
the default Quick Duel table with Tempo, Locations and the balanced Market) and prints one row per style and printing:

- **attacks per own turn**, **Defense use** (share of Defense windows in which it held a Defense that it answered with
  one), **Reactions used per game**;
- **purchases per turn**, the **share of purchases that guard** (Defenses, Armor, guarding Gear) and **Focus left
  unspent at the end of Ascend**;
- **Combos per game** (learned with Focus, or used: `learn-combo`, `activate-combo`, a Combo after a Block, a
  `combo:` Reversal or Defense option);
- **damage per incoming Attack**, **HP lost per round**, average rounds, **win rate** per opponent level.

**Acceptance as proposed** (kept for the record; the tuned rows are below):

| Style | Its signature against Balanced, same seeds |
|---|---|
| Offensive | attacks per turn at least +15%; Defense use at least 10 points lower |
| Defensive | Defense use at least 10 points higher; HP lost per round at least 15% lower |
| Tempo | Focus left at end of Ascend at most half of Balanced's; purchases per turn at least +15% |
| Combo-hunter | Combo attempts per game at least 2× Balanced (Second Printing); at least 1 per game |
| Every style | win rate within [Balanced − 15, Balanced + 5] points against each opponent level, and at least 25% against Certified |

**What the measurements showed** (Dec 11, step 2). Three of the proposed rows measure something Balanced already does:

- Balanced (Master judgement, blind) already answers about **9 Defense windows in 10** in which it holds a Defense, so
  Defensive cannot be 10 points higher; what Defensive does differently is **buy guard** (Defenses, Armor, guarding
  Gear) and never pass a block worth a card. HP lost per round barely moves with any style (the opponent's attacks set
  it), and damage per incoming Attack moved by under 5% either way.
- Balanced already ends its Ascend with **0.2 to 0.5 Focus** unspent, so "half of Balanced's" is noise. Tempo's
  difference is the number of cards it buys.
- In the Second Printing every policy already uses **every Combo the engine offers** (in Yell, after a Block, as a
  Reversal); Momentum (filled only by Hits and Blocks) is the limit, so 2× is out of reach for any bot. Combo-hunter
  blocks more and keeps the Combos it can use, for a modest gain. Since the calm-combos change (a Combo comes from a
  Belt draft or, rarely, a quiet Breakthrough, and every Combo costs the full meter) cheapness no longer separates
  Combos, so the hunter learns the ones its own cards meet the needs of: with a full meter and a known Combo it cashes
  one in about half of its Yells against Balanced's two in five: 1.40 Combos a game against Balanced's 1.12 (vs
  Certified) and 1.07 (vs Master) over 60 seeds. In the First Printing Balanced learns a Combo in under 0.05 games in
  1; Combo-hunter learns two in every game.

**Acceptance as tuned** (checked by the report and summarised in its last lines; `tests/mat/auto-styles.test.mjs` runs a
12-seed version that asks for each direction, so a later bot change cannot quietly flatten the styles):

| Style | Its signature against Balanced, same seeds, each printing |
|---|---|
| Offensive | attacks per turn at least +10%; Defense use at least 10 points lower |
| Defensive | Defense use at least Balanced's; guard bought at least 8 points more often (share of purchases) |
| Tempo | purchases per turn at least +5% |
| Combo-hunter | First Printing: at least 1 Combo learned per game (Balanced: about 0); Second Printing: Combos used at least 5% more often |
| Every style | win rate within [Balanced − 15, Balanced + 5] points against each opponent level, and at least 25% against Certified |

**Final table** (60 seeds per cell, `content/auto-styles.json` as committed, re-measured in review on Dec 11 after the
blind look-ahead stopped reading its own next draws; win rate against Student / Certified / Master; the other columns
averaged over the three opponents):

| Printing | Style | Win S / C / M | Attacks / turn | Defended | Guard bought | Buys / turn | Combos / game |
|---|---|---|---|---|---|---|---|
| First | Balanced | 80 / 52 / 37% | 1.56 | 92% | 41% | 1.21 | 0.00 |
| First | Offensive | 75 / 53 / 47% | 1.91 | 62% | 26% | 1.20 | 0.00 |
| First | Defensive | 63 / 38 / 33% | 1.44 | 94% | 53% | 1.16 | 0.01 |
| First | Tempo | 77 / 37 / 33% | 1.56 | 92% | 40% | 1.28 | 0.02 |
| First | Combo-hunter | 57 / 23 / 35% | 1.65 | 97% | 39% | 0.80 | 1.99 |
| Second | Balanced | 63 / 63 / 45% | 1.81 | 90% | 32% | 1.41 | 1.85 |
| Second | Offensive | 62 / 48 / 42% | 2.02 | 62% | 23% | 1.46 | 1.51 |
| Second | Defensive | 57 / 53 / 43% | 1.70 | 98% | 42% | 1.33 | 1.81 |
| Second | Tempo | 55 / 43 / 50% | 1.78 | 89% | 24% | 1.61 | 1.74 |
| Second | Combo-hunter | 65 / 52 / 57% | 1.95 | 98% | 27% | 1.45 | 2.01 |

Every signature row passes. **37 of 44 checks pass**; the seven misses are win-rate cells. A cell's 60-seed win rate
is good to about ±6 points, so the two above the band are within noise; the others are real:

- **Combo-hunter on the First Printing** loses 23 to 29 points against Student and Certified and wins **23%** against
  Certified (under the 25% floor): learning two Combos with Focus costs it about a third of its purchases. (Against
  Master it is within the band.)
- **Defensive against Student** on the First Printing (−17) and **Tempo against Certified** on the Second (−20) sit
  outside the band.
- Above the band: **Offensive against Master** on the First Printing (+10) and **Combo-hunter against Master** on the
  Second (+12). Both beat a Balanced that is weakest against Master, where blind play costs most (below).

Peeking, for the record: Balanced with peeking (Master) wins 50% against Master on the First Printing and 53% on the
Second; blind, 37% and 45%.

**Today's knobs are not enough**, which is why the new habits exist. A probe on Dec 11 (60 seeds per row, the existing
habits on a Certified base against Certified):

| Printing | Habits | Win | Attacks / turn | Defended | Buys / turn | Focus left | Combos used / game |
|---|---|---|---|---|---|---|---|
| First | none (Certified) | 63% | 1.54 | 51% | 1.04 | 0.61 | 0 |
| First | `market: power` | 47% | 1.67 | 50% | 1.18 | 0.88 | 0 |
| First | `market: guard`, `defenseStyle: biggest` | 32% | 1.49 | 53% | 1.20 | 0.83 | 0 |
| Second | none (Certified) | 50% | 1.72 | 49% | 1.21 | 0.37 | 1.60 |
| Second | `market: power` | 43% | 1.99 | 45% | 1.51 | 0.52 | 1.57 |
| Second | `market: guard`, `defenseStyle: biggest` | 47% | 1.79 | 49% | 1.42 | 0.60 | 1.50 |

Attack rate and Defense use barely move; no existing knob changes Combo play (Combos were learned in at most 0.02 games
per game in any row, and Second Printing Combo use stays between 1.45 and 1.60 a game whatever the habits); and the
"guard" market costs 31 win points on the First Printing. The new habits target exactly those gaps, and the
evaluation weights let the styles survive Master's look-ahead. The report also prints Balanced with and without peeking,
so the cost of `peeksAtHand: false` is on record.

### 3.5 Take over

- **From here.** `session.setController(seat, { kind: "person" })`. The mat cancels any Auto timer, announces the
  change, and moves focus to what needs you (§3.11). Nothing else happens: same decisions, same RNG, same position.
  While the Take over choice is open the table holds (Auto and the opponent wait), so "here" is the position the
  player saw when they pressed Take over; "Let Auto play on" carries on from it.
- **From the start.** A new `EngineSession` from the **same setup** (seed, fighters, table, position, encounters, Care
  Package) with no decisions and the seat on a person. The match id (`matchIdFor`: mode, seed, fighters) is the same, so
  pay can never be filed twice: the abandoned run never finished and filed nothing. The face-off and the Care Package
  reveal play again as at any first bell. A confirm line says what is lost ("Start this bout over? What Auto did is
  thrown away."). Offered only while the match is running.
- A launch may start a bout on Auto (Story Mode v2's "Watch", §3.9); taking over from the start then still means the
  person plays from the first bell.

### 3.6 Pace, speed and Skip

- While a person holds the seat, nothing changes: the computer's pace is today's.
- While Auto holds the seat, the mat steps with `stepBots({ pace: "decision" })` and waits between steps
  `max(AUTO_BEAT_MS / speed, the beat on screen + BEAT_GAP_MS)`. `AUTO_BEAT_MS` is 900 ms at 1×: the chosen card stands
  up for 400 ms (the Design Lab's upright card, AGENTS.md), then plays. 2× and 4× divide every wait (the opponent's too)
  and shorten the beats the mat already times (`beatUntil`). With reduced motion the card is highlighted instead of
  lifted and nothing lunges or shakes; the pace is the same.
- The speed is a per-viewer convenience (localStorage, try/catch), default 1×.
- **Skip to result** calls `session.runToEnd()`, then lets the last visible beat (the K.O.) play and continues to the
  comic and the result as usual. If a person seat would have to act (only possible if Auto was switched off during the
  skip), it stops there.

### 3.7 Background play

> **Since Dec 11 (`docs/auto-battle-reel-plan.md`):** a bout handed to Auto as the player leaves the mat no longer
> finishes at once. It plays on in a floating bout-reel pop-up above every page, and its result waits there instead of
> under the header. The hidden-tab and closed-app finish below is unchanged.

**One runner, framework-free: `app/mat/auto-runner.ts`.** `finishUnattended(saved)` restores a saved session, checks that
every owned seat is on Auto, calls `runToEnd()`, and passes the finished session to `fileFinishedMatch` (below). It
returns the finished save and what was filed.

**When it runs:**

1. **Hidden tab or switched app.** The mat listens for `visibilitychange`. When the page is hidden with Auto holding the
   seat, it notes the time and marks the save `unattended: true`. On `visible`: if it was hidden for 3 s or more, the
   mat calls `runToEnd()` at once (the result is the same as if it had kept playing, §3.2) and shows the "Your fighter
   finished the bout" card; under 3 s, play carries on. A desktop tab that stays hidden keeps a 3 s timer which, when it
   fires (throttled timers still fire), finishes the bout and files it then, so the result is waiting even if the tab is
   never shown again. On a phone, where the page is frozen, the work happens at the next wake-up or launch, which gives
   the same result.
2. **Leaving the mat with Auto on, or "Hand it to Auto and go".** The mat's save is marked `unattended: true` and
   `finishUnattended` runs before the mat unmounts. The page you go to shows the card.
3. **Reload or a fresh launch.** On boot, the app shell reads the in-progress duel save; if it is `unattended`, it calls
   `finishUnattended` before anything renders the mat, files the result, clears the save and shows the card. A save on
   Auto that was **not** unattended (a reload while watching) resumes on the mat, still on Auto.

**Filing in one place: `app/result/match-filing.ts`.** `fileFinishedMatch(session)` runs the moment a match ends, on the mat
or in the runner, and is idempotent by result id (`matchId:decisions`):

- the career receipt (`recordSessionResult`, with the turn split of §3.8) and the Forge ledger;
- `noteFinishedBout` and Personnel;
- each event kind's own filing, from a registry of **pure filers** by kind: the Daily Bout score (`fileDailyResult`,
  with `assisted`), the Corporate Ladder bout (`recordBout`), the Case File, the Job Board contract. Story Mode kinds
  need nothing more: their board already files noted bouts on its next visit (decision 232; no `app/story-*` change).

The verdict components on the result certificate (`app/result/match-verdicts.tsx`) and the payroll panel read what was filed
instead of filing on mount. This also closes the gap in §2.5: today Merit is recorded only when the payroll panel
mounts; from now on it is recorded when the match ends.

**The card.** `fileFinishedMatch` keeps the last finished-while-away bout in localStorage
(`…:auto-finished-v1`: the finished save, the payroll and its event's `returnTo`). The app shell shows it as a paper card
under the header (the same lane as toasts, decision 191) on whatever page you are on, until you open or dismiss it.
On the mat it sits over the arena before the K.O. moment. **See the result** opens the result certificate from the
finished save (the payroll shows what was filed); for a mode with a home (`returnTo`, e.g. Story Mode's board) the
certificate's button leads there as today. **Watch it back** opens the bout reel built by `app/replay/replay-reel.ts`.

### 3.8 The Merit split and the assisted mark

- The session's turn ledger gives, for the owned seat, `turns` (own turns that had any decision) and `autoTurns`
  (turns in which Auto made at least one decision). `selfShare = (turns − autoTurns) / turns`.
- `matchReceipt` adds `control: { turns, autoTurns }` to the receipt (absent when every turn was the person's). A
  receipt with control files on the usual `vs-bots` table; the old `auto` flag stays for the Ladder's blink
  auto-battle.
- `content/packs.json` gains `earnRules.autoPlay: { "allAutoMeritShare": 0.75 }`. In `engine/economy/collection.mjs`
  `applyMatchResult`, every Merit line is multiplied by `allAutoMeritShare + (1 − allAutoMeritShare) × selfShare`, and
  the payroll gets an `auto-share` line carrying the turns and the rate for the receipt. No daily cap.
- **Bonuses** (first win of the day, every third win, Belt promotions, the Master win) stay on and are scaled the same
  way; the win streak counts. **Tickets and Stubs** are paid when at least half the turns were yours, the rule the Ladder
  already uses (`ticketsNeedFoughtShare` 0.5, decision 147); below that the match pays Merit only. **Card stamps** count
  only `played` cards from decisions a person made (`cardsPlayed` reads the control log).
- **Daily Bout:** `DailyResult` gains `assisted?: true` when `autoTurns > 0`; the Daily Bout board and its share text show
  an **Assisted** stamp beside the score (ink on paper, not green). Older results have no mark.

### 3.9 Which modes get Auto, and how a mode opts in or out

The decision is made once, when the session is set up, and stored on the setup as `auto: { allowed: boolean, … }` so a
resumed save knows it (the engine never reads it, like `event` and `career`). In order:

1. **Seats.** Never when more than one seat belongs to a person, or the launch is between friends (`friends` meta:
   pass-and-play, postcards, online). Never for a seat a person does not own.
2. **Event kind.** `app/result/match-events.ts` gains `auto?: false` per kind: set for `kata`, `exam` and `orientation`.
   Every other kind, and an ordinary match, allows it.
3. **The launch request.** `LaunchRequest` (`app/play/launch-queue.ts`) and `QuickDuelStart` gain
   `auto?: { offer?: boolean; start?: { style?: string } }`. `offer: false` hides Auto for that bout (a mode that needs
   the player, such as a future story bout that is a lesson). `start` begins the bout with the owned seat on Auto, in the
   given style or the player's default: Story Mode v2's "Watch" button sends `auto: { start: {} }`; its "Take over"
   sends nothing. A request can only narrow rules 1 and 2, never widen them.

Story Mode v2 needs no change on the mat side: it queues its bout with `auto` as above and keeps filing results from
`finished-bouts` as it does today.

### 3.10 The mat (phone first)

- **Phone** (`app/mat/phone-mat.tsx`, `app/mat/phone-mat.css`): the AUTO button in `pm-top` (44 × 44 px minimum; text label,
  not an icon alone); the style sheet as a bottom sheet through `useModalDialog`, a radio group of five style cards,
  **Start Auto** in ember; under Auto, `PhoneDock` renders the Take over bar instead of the action buttons: ink-blue tape
  (`AUTO · STYLE`), **Take over** in ember, the 1× / 2× / 4× segmented control and **Skip to result** as ghost paper
  buttons, each at least 44 px. The hand fan stays, dimmed and not playable (cards can still be inspected). The Leave
  sheet and the "finished" card use the same paper sheet and card primitives.
- **Tablet** (`app/mat/tablet-mat.css`): the same bar in the hand strip; the hand is always visible there (decision 244).
- **Desktop** (`app/mat/match-table.tsx`): the AUTO button beside the sound toggle in the mat toolbar; the style sheet
  as a centred dialog; the Take over bar where the action buttons sit.
- **Themes:** new colours are tokens in `app/ui/globals.css` with light and dark values designed together (the tape, the
  dimmed hand, the Assisted stamp). Auto is ink-blue structure with an ember action; never green (guard semantics only).
- Checked at 390 × 844, 360 × 780 and 430 × 932, tablet portrait and 1360 × 900, light and dark, with no horizontal
  overflow, screenshots for each step under the workflow's `auto-shots/<step>/`.

### 3.11 Accessibility

- The AUTO button is a real button with `aria-haspopup="dialog"`; while Auto is on, its name is "Auto is playing your
  seat, Offensive. Take over" and it opens the Take over choice. The style cards are a `radiogroup` (arrow keys move,
  Enter or Space picks); the sheet traps focus, Escape closes it and focus returns to the AUTO button.
- **Announcements** through the mat's existing polite live region: "Auto has your seat: Offensive style." / "You have
  the seat." / "Bout restarted from the first bell." / "Speed 2×." Each Auto play is announced as the computer's plays
  are today (one line per visible beat, not per decision).
- **Focus:** turning Auto on moves focus to **Take over**. Taking over moves focus to what needs you: the open window's
  first option, else the dock's primary action, else the hand. Restarting puts focus on the mat's heading after the
  face-off.
- **Reduced motion:** no card lift, no lunge, no shake; the finished card appears without sliding. Speed and Skip still
  work.
- **Haptics:** a short guarded `buzz` on a controller change, never the only signal.
- **Time:** Auto never makes a person act faster; it only ever plays a seat the person handed over.

### 3.12 Saves and compatibility

- `SavedSession` stays `format: 1` with an optional `control` log and an optional `unattended` flag; an older save is a
  person-played match. An older build reading a new save ignores the fields and treats Auto turns as made by a person,
  which only affects pay attribution (it would pay 100%). Acceptable for a static site whose saves are per device.
- Postcards and online lockstep never carry a control log (Auto is never allowed there).
- Instant Replay, Sensei's Review and the Incident Report read `decisions` and are unchanged; the replay of an Auto
  match is the same match.

### 3.13 Tests

- `tests/engine/seat-control.test.mjs`: the controller log; switching at any decision; mid-window switches; the determinism
  tests of §3.2; save / restore round trips with switches; `runToEnd`.
- `tests/mat/auto-styles.test.mjs`: the data file validates; every habit default reproduces today's policy (fingerprint and
  Master digests unchanged); the 12-seed signature checks of §3.4.
- `tests/mat/auto-pay.test.mjs`: the share line (0, ¼, ½, 1 of turns), bonuses scaled, tickets at ≥ half, stamps only for
  a person's plays, the Daily Bout's `assisted`.
- `tests/mat/auto-runner.test.mjs`: an unattended save finishes and files once (again after a "reload"), a watched Auto save
  resumes, the finished card's record.
- `tests/match-events` additions: who may have Auto (seats, kinds, launch narrowing).
- Browser checks with Playwright per §3.10, including switching to Auto mid-window, Take over both ways, Skip, a hidden
  tab (`page.evaluate` dispatching a `visibilitychange` with a stubbed `document.visibilityState`), a reload while on
  Auto, and the finished card on another page.

---

## 4. Build steps

Each step ends with `npm test` and `npm run build` green, a commit, and (for steps with UI) the browser checks above.

1. **Seat controllers.** `engine/seat-control.mjs`; `EngineSession` controllers, paced `stepBots`, `runToEnd`, the
   control log in saves; the determinism tests. No UI.
2. **Styles.** The new habits in `engine/bots/difficulty.mjs` (defaults unchanged, fingerprints unchanged),
   `content/auto-styles.json`, `scripts/measure/auto-styles-report.mjs`; tune the weights until every acceptance row in §3.4
   passes; record the final table in this file.
3. **The mat: Auto, styles, Take over, speed, Skip.** Phone first, then tablet and desktop; accessibility; both themes.
   Launch-request and registry opt-in (§3.9).
4. **Filing at match end and background play.** `app/result/match-filing.ts` with the per-kind pure filers (verdicts and the
   payroll read instead of filing); `app/mat/auto-runner.ts`; visibility handling, the Leave sheet, boot-time finishing, the
   finished card.
5. **Pay.** The receipt's control split, `earnRules.autoPlay`, the payroll line, card stamps, the Daily Bout's Assisted
   mark.
6. **Fold in the Ladder and the Quarterly Review wrappers** (event streams pinned), and the owner-decision paragraph.

### Built so far (Dec 11)

- **Step 1, seat controllers.** `engine/seat-control.mjs` (controllers, the control log, the per-controller policy
  cache, the turn ledger); `EngineSession` `controllerOf`, `canAuto`, `setController`, `personToAct` (`humanToAct`
  kept as an alias), `stepBots({ pace: "decision" })` with each seat on its own controller's policy, `runToEnd`,
  `restart()` (Take over "from the start"), `allOnAuto`, `turnSplit`, the `marks` beside the decisions, and the
  `control` log in saves (an older save is a person-played match; a malformed log is ignored). `autoAllowedFor(setup,
  { offer })` and `MATCH_EVENTS[kind].auto: false` (Kata Problems, The Fundamentals, Orientation Day) decide who may
  hand a seat to Auto; `setup.auto.allowed` can only narrow it. The mat already lets a seat on Auto play at the
  computer's pace, because the session no longer waits on a seat a person is not playing.
- **Step 2, styles.** The habits above in `engine/bots/difficulty.mjs`, `content/auto-styles.json` (loaded and checked by
  `app/mat/auto-styles.ts`), `scripts/measure/auto-styles-report.mjs` (`npm run auto:styles`), the tuned table above.
- **Step 4, engine side.** `app/result/match-filing.ts` `fileFinishedMatch` (career receipt with its split, Forge ledger, the
  noted bout, Personnel, the Daily Bout score with `assisted`), idempotent by result id in memory and in storage;
  `app/mat/auto-runner.ts` (`finishUnattended`, `finishSavedDuel` for boot and return, `markUnattended`, the finished-away
  record, `AwayClock` with the 3-second grace). Not yet wired into the mat or the app shell, and the verdicts and the
  payroll still file on mount (all idempotent); the per-kind filers for the Ladder, Case Files and Job Board, and the
  verdicts reading instead of filing, come with the UI side of step 4.
- **Step 5, pay.** `MatchReceipt.control`, `earnRules.autoPlay` (`allAutoMeritShare` 0.75, `ticketsNeedSelfShare` 0.5,
  in `content/packs.json` and its schema), `autoPlayShare` in `engine/economy/collection.mjs` (every line, bonuses included,
  scaled; the `auto-share` payroll line; the split kept on the stored receipt), card stamps only for a person's plays,
  the payroll's line label, and `DailyResult.assisted` (set from the mat's verdict and the filing; the share text says
  "Assisted"). The Assisted stamp on the Daily Bout board is UI and comes with step 3.
- **Tests:** `tests/engine/seat-control.test.mjs`, `tests/mat/auto-styles.test.mjs`, `tests/mat/auto-pay.test.mjs`,
  `tests/mat/auto-runner.test.mjs`.
- **Step 3, the mat, and the UI side of step 4.** `app/mat/auto-battle-controls.ts` (the mat's one door to the seat
  controllers, pace and speed, the fight log's Auto marks), `app/mat/auto-battle-ui.tsx` (`useAutoSeat`, the AUTO button,
  the style sheet with its "leave" purpose, the Take over bar and choice, `LeaveMatSheet`), placed by
  `app/mat/phone-mat.tsx` and `app/mat/match-table.tsx` on the phone, tablet and desktop mats. `app/mat/mat-session.ts` builds
  a launch's session: `auto.offer: false` is stored as `setup.auto.allowed: false`; `auto.start` hands the seat to Auto
  before the first bell in the given style or the player's last one. Every launcher sends its choice
  (`OFFERS_AUTO` / `NEEDS_THE_PLAYER` in `app/play/launch-queue.ts`): the Daily Bout, the Corporate Ladder, the Job Board,
  the Weekly Incident, Personnel sparring and Case Files offer Auto; Kata Problems, The Fundamentals and Orientation Day
  do not. Story Mode v2 sends `auto: { start: {} }` for "Watch" from its own files.
- **Filing at match end.** The mat calls `fileFinishedMatch` in the effect that runs when the match has a winner
  (`{ pays: false }` for a puzzle mat with no result screen); the payroll slip, the Daily Bout receipt and the Ladder,
  Case File and Job Board verdicts show what was filed (`app/result/match-kind-filers.ts` holds those three kinds' own
  filing). The Forge Five's record is kept with the filing so the receipt still shows a forged card's stamps.
- **Background play on screen.** "Leave the mat" asks: Hand it to Auto and go (the style sheet, then Auto finishes and
  files the bout and the card waits on Play), Keep it for later (the save waits; Play resumes it), Abandon. Leaving the
  mat any other way with Auto holding the seat hands it over the same way. A save left to Auto is finished at boot by
  the app shell on any page but Play (`AutoFinishedLane`, which loads the runner only then), and on Play by the mat,
  which opens on the card. The card (`app/mat/auto-finished-card.tsx`, `app/mat/auto-finished.ts`) shows the result, the round,
  HP left, the Merit paid and the split, with See the result (the certificate from the finished save) and Watch it back
  (the bout reel, `app/mat/auto-reel.tsx`, one-on-one bouts).
- **Merit split words** in `app/result/merit-split.ts` ("81%", "87.5%"): the payroll's line, the certificate's split line and
  the card. The Daily Bout board stamps an assisted score **Assisted** (ink on paper) beside the score, on the receipt
  and in the 14-day calendar.
- **Polish:** no Inspect tab on Auto's pick (an Auto tab instead), a clearer dim on the hand (`--pf-auto-hand-opacity`),
  Auto's pick on the phone rises only within the hand's band, focus moves to the mat's heading after a restart.
  Checked in the browser at 390 x 844, 360 x 780, 430 x 932, tablet 820 x 1180 and 1360 x 900, light and dark, with
  Quick Duel, Free-for-All and Tag Team (screenshots in the workflow's `auto-shots/mat-finish/`).

---

## 5. Decisions taken in this plan (proposed for the record)

- Auto plays with Master judgement but does not peek at the opponent's hidden hand.
- Hidden for 3 s or more with Auto on counts as "away": the bout is finished at once; a shorter glance does not.
- "Leave the mat" offers Hand it to Auto, Keep it for later, or Abandon (today it abandons).
- A turn counts as Auto if Auto made any decision in it.
- A Corporate Ladder bout fought on the mat counts as "fought yourself" (the run's share for its Booster Ticket) when you
  played at least half of your turns yourself; a bout Auto played most of is filed like one its bout reel played.
- Tickets and Stubs need at least half the turns played yourself; bonuses are scaled, not dropped; no daily cap.
- Merit is filed when the match ends, not when the payroll panel opens (fixes a pay loss on closed tabs).
- The Corporate Ladder's instant auto-battle and its reel stay as they are (60% on the `auto-battle` table, 750 a day).
- The Quarterly Review stays a coached auto-battle in the reel.

## 6. Questions for the owner

1. **One Auto rate everywhere?** A Corporate Ladder bout played on the mat in full Auto would pay 75%, but the Ladder's
   one-tap auto-battle pays 60% with a 750-a-day cap. Should the one-tap auto-battle also pay 75% with no cap, so there
   is one rule? (Default: leave it at 60% until you say.)
2. **Should Auto peek?** The computer's Master opponent looks at your hand (decision 48). Should your Auto fighter be
   allowed the same edge, or play fair (the default)?
3. **Tickets on Auto.** Default: Booster Tickets and Stubs only when you played at least half the turns yourself. Or
   should Auto matches pay tickets in full, like Merit, at 75%?
4. **The 3-second grace.** Is a 3-second glance away the right line between "checking a notification" and "I left"?
5. **Starting a bout on Auto from Play.** Besides the AUTO button on the mat, do you want "Start on Auto" in Play's
   setup (so a Quick Duel can be handed off before the first bell)? Default: only on the mat, and through a mode's launch
   (Story Mode v2's Watch).

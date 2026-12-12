# Corporate Ladder: the half-floor plan (recommendation)

Design synthesis, Dec 12, against origin/main 91b619c6 (read only, from `/home/user/dojo-v2-check3`; nothing in any
repository was changed). It merges three studies and two judges' reports into one plan:

- `half-floors/` (mezzanines, Floor N½). Player judge 8/10, ranked first.
- `richer-stops/` (same 57 stops, deeper stops). Player judge 7.5/10; economy judge ranked it first at 7.5/10.
- `double-stops/` (two forks per floor, 166 stops on the map). Player judge 6/10, ranked last.

The owner's ask (Dec 12): *"Corporate Ladder needs (I think) more content. I was thinking that instead of adding more
floors we could double the stops per floor? Make it a Floor 1 / Floor 1.5 type thing maybe? Idk maybe workshop it?"*

The owner's standing direction from the same day: *"Stretch the curve: we want online playing to be prioritized for
level increases."*

## 0. The answer, for Tommy

**Yes to Floor 1½, built the way the half-floors study did it.**
- After each floor boss from 1 to 6 there is a short **half floor**: Floor 1½ is the Loading Dock Stairwell, 2½ the
  Toner Annex, and so on up to 6½, the Executive Elevator Lobby.
- Each half floor is a quick stretch of **new kinds of stop**, not more of the same:
  - a landing incident;
  - a **fork** between two named routes, with every stop shown before you pick;
  - a merchant that takes **Petty Cash**;
  - a **Coffee Break** with three choices;
  - the **door** upstairs, which can pay off an errand.
- Each storey shows about twice the stops it does today: 15 to 17 on the map, against 7 to 9.
- **There are still 7 floors and 7 bosses.** "Floor 3 reached", Department references, commendations and the
  auto-continue gate keep their meaning, because a half floor counts as the floor above it.

**The floors themselves get richer too.** These ideas come from the other two studies:
- The office incident deck grows from 12 to 49. It is split by floor, has rare cards, holds some back for new players,
  and deals ones you have never seen first.
- Every elite carries a named **twist** on its stop card. The bosses from Floor 3 up carry a **Case** and a title.
- The Infirmary becomes a choice of Rest, Stretch or Tidy.
- A daily **Building Notice** is the same for everyone that day. It is the Ladder's first reason to come back daily.

**Measured** (60 seeded runs per row, every bout played on the real engine, real Standing Orders), compared with today:

| | Today | **Half-floor plan** |
|---|---|---|
| Pass rate (balanced / defensive / offensive) | 45% / 43% / 60% | **48% / 50% / 58%** |
| Median floor reached | 3 | **6** |
| Different events in one run (in a passed run) | 5.1 (9) | **16.6 (27)** |
| Different events met in 10 runs | 12 | **69** |
| Share of a run's events that the previous run also showed | 45% | **23%** |
| Decisions per run (in a passed run) | 13 (23) | **41 (66)** |
| A passed run by hand | 4.3 h | **4.7 h** with grudge matches watched as a reel (5.4 h fought by hand, 4.6 h on the quiet route) |
| A passed run on auto: Watch 1x / Brief | 8.6 min / 9 s | 10.1 min / 18 s |
| Merit per passed run, by hand / auto | 4,805 / 2,035 | **4,775 / 2,023** (unchanged) |
| Timesheet days per passed auto run | 2.7 | **2.7** (unchanged) |

**The Ladder does not become a better Merit farm.** Merit per passed run and Timesheet use are unchanged, and the new
stops pay in run power, Petty Cash, errands and story. Hand Merit per hour falls from about 1,026 to 821 to 991,
depending on the route, because the half floors take time and pay no Merit. That fits "online play first for level
increases".

**Cost:** about **52 agent hours** for Phase 1, in 8 milestones (range 47 to 59). Phase 2 (threads, Desk Items, a second
content wave) adds about 18. The plan should land **after cut-over M5** moves the Ladder to the Second Printing, so
that every card-dealing stop follows the run's printing from day one.

## 1. What comes from where

| Piece | From | Why it made the cut |
|---|---|---|
| Half floors after bosses 1-6, counting as the floor above | half-floors | It is the owner's own idea. It doubles the stops a storey shows without a second boss, and it keeps handFloor, records, references and commendations meaningful. |
| Landing → fork → 2 route stops → merchant → Coffee Break → door | half-floors | Each stop takes about 30 seconds. Each storey is a natural phone sitting, with the door as the save point. |
| Petty Cash and the merchant | half-floors | This is the Capybara Go gold loop the Ladder lacks. It never leaves the run and is never Merit. |
| Grudge match: optional, off the clock, a loss is not fatal | half-floors | It adds fights without Merit or Timesheet use. **New here:** it plays as a reel by default, with a take-over button, so hand time stays close to today's. |
| Errands with payoffs at the door or on the next landing | half-floors | They are small quests across storeys. |
| Route cards that show every stop, stamp and prize | double-stops | A fork is a content choice, not a gamble. This is the answer to SM2-044 (§11, Q3). |
| Elite twists, banded so Floors 1-2 get the fair ones | double-stops | Fights differ, and the floor-2 wall gets no taller. |
| `npm run ladder:check` validator | double-stops | The data cannot ship broken: every errand pays off, decks are big enough, and so on. |
| Shared event layer lifted from Story v2 into `engine/run/` | richer-stops | One engine, one event system: decks, rarity, `requires`, flags, second beats. |
| Banded office deck (49), rarity, held back, unseen-first ×4, second beats | richer-stops | This is the main drop in repeats. |
| Building Notice (daily, the same for everyone) | richer-stops | It is the only daily hook among the studies. |
| Boss Cases and floor-boss titles | richer-stops | It is a back-half difficulty lever, and a title never fixes a fighter. |
| Infirmary choice (Rest / Stretch / Tidy) | richer-stops | It turns 7 tap-to-continue stops into choices. Stretch is tuned to +1 Max HP (§3). |
| "Safe above my line" incident rule for Standing Orders | half-floors | Today's rule turns down every errand on auto. |
| Simulator as a CI gate (`scripts/measure/ladder-measure.mjs`) | richer-stops | Every content batch moves balance, so CI has to catch it. |
| **New in this synthesis:** Reputation (opponents from Floor 4 gain half the Max HP you gained) and Floor 1 opponents −2 HP | this plan | The three studies all made the run easier and left the back half a victory lap. These two data knobs spread the danger up the building (§3). |

Left out of Phase 1:
- **Threads and Desk Items** (richer-stops) move to Phase 2. They are good, but they add a perk economy on top of Petty
  Cash, and the economy judge flagged Desk-Item creep.
- **Double-stops' two-forks-per-floor map** (166 stops, up to 105 walked, 39 bouts on the fight-every-time walk) is not
  used. Its route cards and twists are kept.
- **House-rule twists** (Market Scramble, Fast Belts, Care Package) stay out of Phase 1. Only three have engine
  variants, and Care Package is unconfirmed on the Second Printing.

## 2. The design

### 2.1 The shape of a run

```
Floor 1 (7 stops, today's kinds)            → boss → Floor 1½ (6 stops visited, 8 on the map)
Floor 2 (8)                                 → boss → Floor 2½
…
Floor 6 (8)                                 → boss → Floor 6½
Floor 7 (9)                                 → boss → run passed
```

- **Visited in a full run:** 57 floor stops + 36 half-floor stops = 93 (8 more fork nodes on the map, 105 in all).
- **Fights in a full run:** 27 floor bouts, as today, plus up to 6 optional grudge matches.
- **Half-floor path:**
  - Landing: an incident from that half floor's own deck.
  - Fork: two named routes, each two stops, dealt from four layouts per run.
  - The Petty Cash Window or the Night Janitor's Cart: the merchant.
  - Coffee Break: 8 menus of three choices. It is renamed from the half-floors study's "Breakroom", because Floor 4 is
    already The Break Room.
  - Door: stairs or elevator, or an errand's payoff.
- **Healing:**
  - The full heal on a new floor happens on entering the half floor, as today's code does at that moment.
  - HP spent on the half floor carries into the next floor. That is the half floor's tension.

### 2.2 The fork and its route cards

- Each route card shows:
  - a stamp (FIGHT or QUIET);
  - a name ("The Back Stairs");
  - "2 stops · 1 optional bout";
  - every stop, with a chip ("Off the clock", "Pays off at the door");
  - the prize.
- A long press or "Details" opens a sheet that describes every stop.
- **Both routes are always two stops.** Length never signals risk. The four layouts mix the stops: the Office Pool
  wager can sit on the quiet route, and an errand can sit on the fight route. A fork is therefore a choice between
  kinds of content, not "short and risky or long and safe".
- **Standing Orders row "At a fork":**
  - the route with the grudge match while I am above my HP line, else the quiet one (default);
  - always the quiet route;
  - stop and ask me.
- Routes are chosen by their data tags (`fight`, `quiet`, `risk`), never by an ID.

### 2.3 New stops and events (Phase 1, all written and simulated)

| Kind | Count | Notes |
|---|---|---|
| Office incidents (floor stops) | 49 (12 today + 4 half-floors + 33 richer-stops) | Banded early, mid or late. Rarity weights C3/U2/R1. 2 held back until 3 finished runs. 3 have a second beat. |
| Landings | 14 | 2 per half floor, plus 2 for any half floor. |
| Doors | 8 | |
| Office Pool wagers | 6 | Petty Cash or HP on a coin flip. |
| Errands and payoffs | 6 + 6 | Each errand pays off at its own door or on the next landing. |
| Coffee Break menus | 8 | Three choices each. |
| Merchants | 2 | The Petty Cash Window and the Night Janitor's Cart, keepers by role. |
| Grudge match variants | 3 | Grudge, Scouting Report, Performance Improvement Plan. |
| Elite twists | 10 | early: 4 fair; mid: 7; late: 6. |
| Boss Cases | 5 | Floors 3-7, plus a title per floor boss. |
| Building Notices | 5 | Seat-only Memos: Fire Drill, Casual Friday, All-Hands, Wellness Week, Quiet Floor. |
| Infirmary choices | 3 | Rest (heal 12), Stretch (+1 Max HP, heal 6), Tidy (shred, heal 4). |

That is **83 dealable events** (today 12). The best 30 new pieces are listed in `gallery.html`. Every card is dealt by
rule ("a card from your printing's Market", "Equipment from your printing"); none is named.

### 2.4 Difficulty: spreading the danger up the building

Three tuning passes, all data knobs, with the default style (balanced):

| Setting | Pass | Lost on F1 / F2 / F3+ | Median floor | End Max HP |
|---|---|---|---|---|
| Today | 45% | 9 / 18 / 6 | 3 | 33 |
| All new content, untuned | 58% | 12 / 11 / 2 | 7 | 54 |
| + Stretch gives +1 Max HP (not +2) | 47% | 11 / 17 / 4 | 3 | 45 |
| + Reputation 0.5 from Floor 4 | 40% | 11 / 17 / 8 | 3 | 44 |
| **+ Floor 1 opponents −2 HP (recommended)** | **48%** (seed 2: 53%) | **4 / 16 / 11** | **6** | 47 |
| Same, Reputation 1.0 | 45% | 4 / 16 / 13 | 6 | 47 |
| Untuned, merchant prices ×1.5 | 55% | 13 / 13 / 1 | 7 | 52 |

- **Reputation** works as follows: from Floor 4, an opponent's HP rises by half the Max HP you have gained this run
  ("Your reputation precedes you"). It is the one lever that bites on the back half, because the snowball is in Max HP.
  Today's +3 opponent HP and the half-floors study's back-half step did nothing.
- **Floor 1 opponents −2 HP** cut first-floor deaths from 9 to 4. A Capybara Go-style run should rarely end in the first
  15 minutes; the audit's own first browser run was knocked out at stop 4.
- **The result:** about today's pass rate, but players see more of the building (median floor 3 → 6) and losses spread
  from Floor 1 to Floor 6. Offensive drops from 60% to 58%, defensive rises from 43% to 50%: the Auto styles land closer
  together, and offensive runs now die on every floor instead of only on Floors 1-2.
- **Still to watch:** the Floor 2 elite is still the biggest single killer (23 of the lost bouts against today's 28).
  The early elite twists ("The Union Rep": no step up, +6 HP) are the next knob.
- **Noise:** 60 runs give about ±6 points, and seed 2 measured 53%.

### 2.5 Content pacing (repeat players)

Unseen-first dealing makes a new player meet almost the whole pool in their first 10 runs: about 8 new pieces a run,
then 0.3 a run in runs 11-30.
- `heldBack` tiers (55% open, then 15% after 3 runs, 15% after 6 and 15% after 10, picked by a stable hash, never by
  ID) spread the discovery out. Measured (`sim/rec/out/tuned-paced.json`, recommended): new-to-you events per run go
  from 8.0 / 0.3 (runs 1-10 / 11-30) to **6.5 / 1.1**, with 2.1 a run in runs 11-20. There are still no repeats inside
  a run, and the pass rate is 50%.
- Story v2's lesson holds: plan about 12 new events a month, plus Phase 2's threads.

## 3. Simulated metrics against today

`sim/rec/rec-sim.mjs` is built on the half-floors simulator, which reproduces the audit run for run. Its `--mode=off`
reproduces today again: 45.0% pass, losses 9/18/4/1/1 by floor, 5.1 incidents a run, 76% repeats. Each row is 60 seeded
runs with fighters rotated through all 41 and real engine bouts. The recommended setting is `--stretch=1 --rep=0.5
--f1hp=-2`.

| | Today | **Plan, balanced** | Plan, defensive | Plan, offensive | Plan, quiet route | Plan, every bout won |
|---|---|---|---|---|---|---|
| Pass rate | 45% | **48%** | 50% | 58% | 58% | 100% |
| Median floor (mean) | 3 (4.3) | **6 (4.7)** | 7 (4.6) | 7 (5.4) | 7 (5.0) | 7 |
| Lost on F1 / F2 / F3 / F4+ | 9 / 18 / 4 / 2 | **4 / 16 / 7 / 4** | 9 / 13 / 5 / 3 | 8 / 3 / 4 / 10 | 5 / 12 / 7 / 1 | — |
| Stops visited (passed run) | 32 (57) | **57 (93)** | | | | 93 |
| Bouts per run (passed run) | 15.9 (27) | **17.4 (27)** + 3.7 grudge | | | 18.9 (27) + 0 grudge | 27 + 6 |
| Different events per run (passed run) | 5.1 (9) | **16.6 (27)** | 16.3 | 19.8 | 18.1 | 27 |
| Events repeated inside a run | 0 | **0** | 0 | 0 | 0 | 0 |
| Different events met in 10 runs | 12 | **69** | 70 | 73 | 70 | 77 |
| Office incidents shown in 10 runs that were repeats | 76% | **45%** | | | | 60% |
| Share of a run's events the previous run showed | 45% | **23%** | 27% | 28% | 25% | 43% |
| New-to-you events per run, runs 1-10 | 1.2 | **8.0** | 7.6 | 7.8 | 7.6 | 8.3 |
| Decisions per run (passed run) | 13 (23) | **41 (66)** | 40 | 49 | 48 (72) | 66 |
| Decisions per hand hour | 5.3 | **11.9** | 11.8 | 11.9 | 15.4 | 12.3 |
| Hand time, passed run | 4.3 h | **5.4 h; 4.7 h with grudge matches as reels** | 5.4 / 4.7 h | 5.4 / 4.7 h | **4.6 h** | 5.4 / 4.6 h |
| Auto, passed run: Watch 1x / 2x / Brief | 8.6 / 4.6 min / 9 s | **10.1 / 5.7 min / 18 s** | 10.8 / 6.0 / 18 s | 9.4 / 5.3 / 18 s | 10.2 / 5.7 / 18 s | |
| Hand Merit per passed run | 4,805 | **4,775** | 4,784 | 4,780 | 4,779 | 4,771 |
| Hand Merit per hour | 1,026 | **821** | 825 | 839 | 991 | 884 |
| Auto Merit per passed run (Timesheet days) | 2,035 (2.7) | **2,023 (2.7)** | 2,027 (2.7) | 2,026 (2.7) | 2,025 (2.7) | 2,022 (2.7) |
| Petty Cash earned / spent / items bought per run | — | 20.4 / 22.4 / 7.3 | | | | 34 / 37 / 11.7 |
| Errands taken / paid off per run | — | 2.0 / 1.9 | | | | 3.4 / 3.4 |
| End-of-run Max HP / cards added / Equipment | 33 / 4.1 / 3.1 | **47 / 9.1 / 5.1** | 44 / 11.3 / 6.9 | 50 / 11.0 / 7.8 | 56 / 10.9 / 4.6 | 77 / 16.7 / 9.2 |

How to read these:
- **The repeat share across 10 runs rises with how much a run shows.** The plan shows 3 to 5 times as many events per
  run. "Different events met" and "share of the previous run" are the fairer measures of "I have seen this before".
- **Today's columns come from this simulator's `--mode=off`** (`sim/rec/out/today-*.json`). Balanced and defensive
  match the audit run for run. Offensive measures 60% here, against the audit's 68% (the half-floors study measured 60% too). I did not trace the
  cause, so the comparison uses this simulator's 60% on both sides.
- **Coffee Break menus repeat 78% in 10 runs** (there are 8). The second content wave should double them.
- **Pacing** (§2.5, `--pace=on`, recommended) trades a little early variety for discovery that lasts: 6.5 new events a
  run in runs 1-10, 2.1 in runs 11-20 and 1.1 in runs 11-30, against 8.0 / 0.4 / 0.3 without it.

## 4. Auto-continue, Standing Orders, the Timesheet and Merit

- **Merit:** unchanged per bout and per commendation.
  - Grudge matches pay **0 Merit** and are **never charged to the Timesheet**.
  - The Ladder's "Skip to the end" and Brief rules are unchanged: a skipped grudge match pays nothing, because it pays
    nothing anyway.
  - Half-floor stops never touch the Timesheet.
- **handFloor:** a half floor counts as the floor above it. Auto-continue may climb Floor N½ only when
  `handFloor ≥ N+1`, which is exactly today's rule at that moment. No new gate.
- **New Standing Orders rows,** all data in `autoContinue`:
  - At a fork (§2.2).
  - Merchant: buy what my style would buy, best value per Petty Cash first / Save my Petty Cash.
  - Infirmary: Rest below 70% HP, else the best value / Always rest.
- **New stop toggles:** Before a grudge match (off) and A fork (off).
- **One rule change: "Play it safe" means "safe above my line".** It picks the best value among the choices whose worst
  case stays above the HP line. With today's rule, auto turns down every errand. The change is one comparator in
  `pickIncident`, and it improves today's incidents too.
- **Watch and Brief:**
  - Each half-floor choice is one logged step: "Took the Back Stairs", "Bought Shredder time for 4 Petty Cash".
  - Brief goes from 9 to 18 seconds for a passed run.
  - Watch goes from 8.6 to 10.1 minutes: grudge reels plus about 40 more steps at 700 ms.
- **The Run Report adds:**
  - one line per half floor (the route taken, the errand, the grudge result);
  - the day's Building Notice;
  - the twists and Cases beaten.
  This matters most on auto, where Brief view goes by in seconds.

## 5. Data and schema changes

Everything is data in `content/field-test.json` (plan 3), plus a new `content/ladder-events.json` for decks. The engine
reads it generically and never branches on an ID.

```jsonc
// content/field-test.json, plan 3 (additions; today's fields stay)
{
  "plan": 3,
  "floors": [{ "id": "copy-room", "band": "early", "boss": { "title": "The Key Operator" }, "eliteTwists": "early",
               "opponentHp": 16 /* Floor 1: 14 → 12 */ }],
  "halfFloors": [{ "id": "loading-dock", "name": "The Loading Dock Stairwell", "number": "1½", "after": 0, "intro": "…" }],
  "halfFloorShape": {
    "head": [{ "kind": "event", "deck": "landing" }],
    "tail": [{ "kind": "shop" }, { "kind": "event", "deck": "coffee-break" }, { "kind": "event", "deck": "door" }],
    "layouts": [{ "id": "back-stairs", "lanes": [
      { "id": "a", "name": "The Back Stairs", "stamp": "fight", "tags": ["fight", "risk"], "stops": [{ "kind": "rival" }, { "kind": "event", "deck": "wager" }], "prize": "…" },
      { "id": "b", "name": "The Long Corridor", "stamp": "quiet", "tags": ["quiet"], "stops": [{ "kind": "event", "deck": "errand" }, { "kind": "boon" }], "prize": "…" }] }]
  },
  "stopKinds": {                     // a closed set of resolvers, an open set of kinds (double-stops §7.1)
    "rival":     { "resolver": "fight", "label": "Grudge match", "merit": 0, "timesheet": false, "lossHpShare": 0.25, "defaultView": "reel" },
    "shop":      { "resolver": "offers", "label": "Merchant", "currency": "cash" },
    "infirmary": { "resolver": "incident", "deck": "infirmary" }
  },
  "pettyCash": { "perWin": { "bout": 1, "elite": 1, "boss": 2, "rival": 2 }, "start": 0 },
  "shops": [{ "id": "petty-cash", "name": "The Petty Cash Window", "keeper": "Accounts Payable", "offers": 4,
              "stock": [{ "label": "Requisition form", "effects": { "card": "market" }, "price": 3, "weight": 4 }] }],
  "rival": { "variants": [{ "id": "grudge", "opponent": "beaten-this-run", "them": { "hp": 3, "focus": 1 }, "difficultyStep": 1, "win": { "equipment": "random", "cash": 2 } }] },
  "eliteTwists": { "early": [{ "id": "union-rep", "name": "The Union Rep", "text": "…", "them": { "hp": 6 }, "difficultyStep": 0 }] },
  "bossCases": [{ "id": "the-auditor", "bands": ["mid", "late"], "you": { "hp": -3 }, "prize": { "maxHp": 2 } }],
  "bossCasesFrom": 2,                // floor index
  "reputation": { "fromFloor": 3, "opponentHpPerMaxHpGained": 0.5 },
  "buildingNotice": { "deck": "notice", "seed": "localDate" },
  "incidentDeck": { "rarityWeights": { "C": 3, "U": 2, "R": 1 }, "unseenWeight": 4, "pacing": [[0.55, 0], [0.15, 3], [0.15, 6], [0.15, 10]] },
  "autoContinue": { "orders": [ /* …today's…, */ { "id": "fork" }, { "id": "shop" }, { "id": "infirmary" }],
                    "stops": [ /* …, */ { "id": "before-rival", "default": false }, { "id": "fork", "default": false }],
                    "incidentRule": "safe-above-line",
                    "findValue": { /* …, */ "cash": 2, "flag": 4, "edgeFocus": 4, "edgeOpponentHp": 1.5 } }
}

// content/ladder-events.json: one schema for every deck (Story v2's event shape, board-free)
{ "events": [{ "id": "paper-jam-tray-2", "deck": "office", "bands": ["early"], "rarity": "U", "heldBack": 0,
               "places": ["loading-dock"], "requires": { "flag": "…" }, "payoff": "door | next-landing",
               "title": "…", "text": "…",
               "options": [{ "label": "Open every panel", "then": { "text": "…", "options": [ … ] } },
                           { "label": "Kick it", "effects": [{ "kind": "hp", "amount": -2 }, { "kind": "bout.next", "you": { "focus": 2 } }] }] }] }
```

**New generic effects** (Story v2's `{ kind, … }` form, shared through `engine/run/effects.mjs`):
- `cash`
- `flag.set`
- `bout.next`: a one-bout Twist on the engine position (either seat's HP, Focus, XP or Equipment).
- `bout.boss`: the same, for the next floor boss.
- `rerolls`

Cards are dealt by rule (`card: "market"`, `equipment: "random"`, `shred: "starter"`, `copy: "added"`), never by name.

**Run record** (`FieldRun`, all fields optional so old records still read):
- `plan: 3`
- `edition` (M5)
- `cash`
- `flags`
- `pending` (errands)
- `edges` (next-bout and next-boss twists)
- `lanes` (half floor → route)
- `notice` (the Building Notice, copied on at start)
- `fresh` (the never-seen event IDs, copied from the career at start, so dealing never reads live state)
- `startMaxHp` (for Reputation)
- `beat` (a second scene in progress)

**Career** (`FieldBest`):
- `eventsSeen` (counts)
- `runsFinished`

**Stops stay one flat list.**
- `STOPS` gains `{ segment: "half", lane?, deck? }` entries in place.
- `advance` skips the route not taken.
- `run.stop` stays one index, so `currentStop`, `floorReached` and the orders log need no change.
- The layouts are dealt from `stepRng(seed, 9000 + floor)` at run start, so a run replays exactly.

## 6. Engine and app work

- **`engine/run/`** (new, framework-free, seeded):
  - Lift the board-free part of `engine/story/events.mjs`, `conditions.mjs` and `effects.mjs`: decks, rarity, `requires`,
    flags, `then` beats, `bout.next`.
  - Add `twists.mjs` (a Twist into seat positions, sharing one type with the Job Board's `Twist`).
  - Add `ladder-path.mjs` (the plan walker).
  - Story keeps its board effects; **Story's golden digests must not move.**
- **`engine/positions.mjs`:** no change. Opponent HP, Focus, XP and Equipment are already seat fields on both printings.
- **`app/ladder/run-kit.ts`:**
  - `dealEffects`, `applyEffects` and `describeEffects` call the shared resolver.
  - `settleGamble` sums every numeric key; today it sums only `hp`, so a cash stake plus a cash prize loses the stake.
  - Finds become effects, which removes today's switch on the find ID.
- **`app/ladder/ladder-run.ts` becomes thin wiring:**
  - plan 3 stops;
  - the route skip;
  - dealing by deck, band, place and career;
  - errands;
  - cash on wins;
  - grudge setup;
  - twists, Cases and Reputation in `boutSetup`;
  - the Notice;
  - the Infirmary choice;
  - plan-2 runs finish on plan 2.
- **`app/ladder/ladder-orders.ts`:**
  - `decide` switches on the resolver, not the stop kind;
  - the fork, merchant and Infirmary rows;
  - the safe-above-line comparator;
  - log words;
  - validator entries.
- **UI** (`app/ladder/ladder-map.tsx` and `.css`, `app/ladder/ladder-page.tsx`, `ladder-orders-ui.tsx`, the bout reel):
  - a vertical path on phones with route cards and half steps on the rung strip (the mockup);
  - the merchant screen, reusing the offer cards;
  - the grudge-match sheet (watch the reel or take over) and its non-fatal loss result;
  - the Notice slip and sheet;
  - twist and Case chips on stop cards;
  - Coffee Break and Infirmary choices;
  - Petty Cash in the kit row;
  - Run Report lines;
  - the reel's place line ("The Toner Annex, Floor 2½").

## 7. How it lands on both printings

- **Order:** build after cut-over M5 merges, or as its second half on the same branch. M5 gives the run an `edition`
  and makes card dealing follow a data rule (subtype, rarity, price) for that printing. This plan never calls
  `"first-printing"` directly:
  - every card, Equipment, shred and copy goes through `dealEffects(…, run.edition)`;
  - the grudge opponent's and the twists' Equipment come from `equipmentFor(run.edition)`;
  - the merchant's stock names rules, not cards.
- **Twists and Cases use only seat fields** (HP, Focus, XP, Equipment count), which `engine/positions.mjs` supports on
  both printings. Phase 1 uses no house-rule twists. If Phase 2 adds them, the validator checks each one against the
  run's printing (the richer-stops probe showed Market Scramble and Fast Belts run on both, and Care Package is
  unconfirmed on the Second Printing).
- **An old run finishes on its plan and printing.** A plan-2 run in progress keeps the plan-2 table, the same rule M5
  uses for printings, and is not set aside.
- **Tests run a seeded full run on each printing,** through every layout (§9).

## 8. Milestones (agent hours)

Named L1-L7, so they do not clash with the cut-over's M1-M8.

| # | Milestone | Ships | Agent hours |
|---|---|---|---|
| L0 | Rebase on cut-over M5. Read its dealing rule and `run.edition`. Re-run this simulator against M5 to confirm the baselines. | nothing visible | 1-2 |
| L1 | `engine/run/`: lift Story v2's event layer, add the new effects, `twists.mjs`, the summing `settleGamble` fix, finds as effects. Story digests unchanged. | nothing visible | 7-9 |
| L2 | Plan-3 data, the `content/ladder-events.json` schema, `npm run ladder:check`. The office deck goes to 49 (banded, rarity, held back, unseen-first, second beats); the Infirmary choice; elite twists; boss Cases and titles; the Building Notice; Floor 1 −2 HP. | **Slice A** (a shippable "richer floors" release on its own: about 3× the events per run, no new map) | 8-10 |
| L3 | Half floors in the run model: flat stops, route skip, landings, doors, wagers, errands and payoffs, Petty Cash, the merchant, grudge matches (off the clock, reel by default), Reputation, plan-2 runs finish on plan 2. | with L4 and L5 | 7-9 |
| L4 | Standing Orders: the fork, merchant and Infirmary rows; stop toggles; safe-above-line; resolver-based `decide`; Brief, Watch and Run Report lines. | with L3 | 4-5 |
| L5 | UI: vertical half-floor map with route cards and half steps; merchant; grudge sheet and result; Notice slip; twist and Case chips; Coffee Break. Light and dark designed together; 360, 390 and 430 phone, tablet and desktop; keyboard, focus restore, Escape, reduced motion, 44px targets. | **Slice B** (the half floors) | 11-13 |
| L6 | Tests and CI gate (§9), plus `scripts/measure/ladder-measure.mjs` with bands on pass rate (balanced 40-56%), repeats and Merit per passed run. | with each slice | 5-6 |
| L7 | Content review with the owner in batches, in the office voice; boss titles; 6 bout-flavor lines per floor; then `npm run build`, `npm test`, a browser pass in both themes at phone and desktop widths, and the owner-decision write-up. | | 4-5 |
| | **Phase 1 total** | | **47-59, plan on about 52** |
| P2 | Threads (4 × 3) and Desk Items (12) on the shared layer; a second content wave (about 40: landings, Coffee Break menus, doors, held-back rares); the Sticky-Note Trail / Building Directory collection; optional Reception (Floor ½) if Floor 1 still kills too often. | | 16-20 |

## 9. Tests

- **Determinism:** the same seed and choices give the same run, stop by stop, on each printing (First and Second),
  through all four layouts and both routes.
- **No ID branches:** a lint test that `app/ladder/ladder-run.ts`, `app/ladder/ladder-orders.ts` and `engine/run/*` contain no literal
  event, card or fighter IDs. Renaming a route or event in the data changes no decision (a double-stops idea).
- **`decide` stays pure.** Auto-continue and a tap make the same call (`applyStep` through `chooseRoute`).
- **The validator (`ladder:check`):**
  - every errand has a payoff and can pay off;
  - every `requires` flag can be set earlier;
  - each deck has at least as many cards as the stops that can draw from it on one walk;
  - every effect key is described;
  - every twist uses only seat fields valid on both printings;
  - no event repeats inside a run.
- **The economy:** grudge matches file 0 Merit and no Timesheet charge; Merit per passed run stays within ±3% of plan 2
  (simulator CI band); handFloor gating at N½ matches today at the same moment.
- **Migration:** a plan-2 run in progress finishes on plan 2; old `FieldRun` and `FieldBest` records still read.
- **Story v2:** golden digests unchanged after the `engine/run/` lift.
- **UI:** the Playwright pass the mockup's `shoot.cjs` already runs (no sideways scroll, no target under 44px, focus
  into and out of sheets, Escape), in both themes, plus reduced motion.

## 10. Risks

1. **Hand length.** A passed run is +0.4 h by hand with grudge matches watched (+1.1 h fought by hand, +0.3 h on the quiet
   route).
   - Mitigations: a storey is a 35-45 minute sitting with the door as the save point; grudge matches are reels by
     default; there is a quiet-route Standing Order.
2. **Hand Merit per hour falls** (1,026 → 821 to 991), because the half floors pay no Merit. This is intended under
   "online play first", but players who farm the Ladder by hand will notice. This is owner question 2.
3. **Content runs dry for regular players without pacing and a monthly drip.** Pacing is a data knob (§2.5). Plan
   about 12 events a month after launch.
4. **Floor 2's elite is still the main wall** (23 lost bouts, against 28 today). The next knob is its early twist pool.
5. **Phone screen budget.** The half-floor path, route cards and Notice fit at 390 in the mockup, and route cards stack
   below 360. The audit's pinned "Take reward" overlap must be fixed in the same pass.
6. **Collision with M5.** M5 touches `offersFor`, `dealEffects` and `eliteReward`. Build after it, as planned.
7. **Simulator limits.**
   - ±6 points on pass rate.
   - The hand player is modelled by the orders.
   - Flavor lines are counted, not written.
   - Second beats are flattened into one choice.
   - Bouts are dealt from the First Printing, as today's Ladder; L0 re-runs on M5.

## 11. Questions for the owner

1. **Difficulty target.** The plan lands at about today's pass rate (48-53% on the default Auto style, against 45%), with
   the danger spread up the building: the median run now reaches Floor 6, not 3. Keep that, or go easier (about 58%,
   with Reputation off), the way Capybara Go runs feel?
2. **Grudge matches: off the clock and watched by default.** They pay no Merit and never touch the Timesheet. A loss
   costs HP, not the run. They play as a reel unless you take over. Hand Merit per hour therefore falls from about
   1,026 to 821, or 991 on the quiet route. Is that the right reading of "online play first for level increases"?
3. **Is the fork far enough from SM2-044?** You rejected "short and risky or long and safe" forks for Story v2. Here both
   routes are always two stops, every stop is shown, and the layouts mix wagers and errands across routes, but one
   route does carry the optional fight. Keep it, or make every half floor a single fixed path?
4. **A daily Building Notice on the Ladder?** It is the same for every player that day and is shown on the Ladder home.
   It is the only daily hook in the plan. Keep it, or leave dailies to the Job Board and the Daily Bout?
5. **Order of release.** Ship Slice A first (richer floors: 49 incidents, twists, Cases, Notice, Infirmary choice;
   about 20 hours after M5), then Slice B (the half floors), or wait and ship both together?

## 12. Files

- `plan.md`: this plan. `gallery.html`: the page for the owner (light and dark).
- `recommended/mockup/floor-1-5.html`: a clickable phone mockup of Floor 1½, with route cards, the Building Notice,
  the grudge sheet, the merchant and the next-floor preview.
  - Query: `?theme=light|dark&pick=a|b&open=a|b|rival|shop|notice|next`.
  - `recommended/mockup/shoot.cjs` takes the shots and checks no sideways scroll, no target under 44px, focus into and
    out of sheets, Escape and no console errors. Both themes passed.
- `recommended/shots/{light,dark}-0[1-6]-*.png`: 390×844 at device scale 2.
- `sim/rec/rec-sim.mjs` (simulator), `sim/rec/rec-data.mjs` (the plan's content, assembled from the three studies'
  data), `sim/rec/run-{a,b,c}.sh`, and `sim/rec/out/*.json` (summaries; `runs-*.json` per run).
  - Example:
    `node --experimental-strip-types sim/rec/rec-sim.mjs --runs=60 --stretch=1 --rep=0.5 --f1hp=-2 --style=balanced`.
- Inputs: `audit.md`, `half-floors/`, `richer-stops/`, `double-stops/`.

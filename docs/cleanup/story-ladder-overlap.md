# Story Mode vs the Corporate Ladder: overlap study and a simpler mode map

Read-only study, Dec 12. Source: `origin/main` 82be3f5f (decision 325), `origin/ideas-10` 2e62f625; `ladder-design` has
nothing beyond main. Nothing in any repository was changed.

Owner question: *"I'm worried the corporate ladder and story mode will have too much overlap... Can you research this?"*
Owner framing: *"one big interconnected cleanup project ... cleaning up the game (cleaning the modes so it's easier to
see / play)."*

## 0. The answer in one screen

**Yes, the worry is right.** The overlap is not in the fantasy. It is in the run kit. Both modes now ship the same
roguelite parts under different names:

- a map;
- elites and bosses;
- a shop and a run-only currency;
- a rest stop and a Supply Closet;
- event decks with rarity and held-back tiers;
- a Spare Uniform;
- a daily seeded hook;
- auto-play with Take over.

They also run on **two copies of the engine layer** (`engine/run/*` and `engine/story/*`, with two RNG helpers and two
effect vocabularies) and **two auto policies**: Standing Orders in `app/ladder/ladder-orders.ts` and Auto-steer in
`engine/story/sim.mjs`.

Players can still tell the two modes apart by *who you are*, *what you decide* and *what you take home*. Those are the
axes that successful games use to keep similar modes apart (§3). So the fix is to **sharpen and reserve** those axes, not
to merge the two modes.

**Two identities, one sentence each:**

- **Story Mode: "Live their story."** You play a borrowed protagonist through a finite, authored chapter board. You
  decide where to go and what to say. You take home the plot, World Changes and Gold Stars.
- **The Corporate Ladder: "Climb with your own fighter."** You bring a fighter you own into an endlessly replayable climb.
  You decide your deck and your risk, and you can delegate both to Standing Orders. You take home Merit, Pay Grades and
  bragging rights.

**Rules that keep them apart (the "reserved words" list, §4):**

1. **Plot lives only in Story.** The Ladder gets flavour, never canon reveals. World Changes are a one-way bridge from
   Story into the Ladder.
2. **Character growth lives only in Story** (XP, levels, perks, dice, Desk Items). **Deck growth is the Ladder's job**
   (draft, shred, equipment, Petty Cash). The Ladder's Phase 2 "Desk Items" are dropped and replaced with Pay Grades
   (idea 10).
3. **Delegation is the Ladder's identity.** Standing Orders, auto-continue, the Timesheet and offline sparring all live
   there. Story's auto is assistive only: it always stops at a story choice.
4. **The daily hook is not a mode feature.** The Night Shift (Story) and the Building Notice (Ladder) leave their modes
   and become one game-wide **Memo of the Day** on the **Today** board. That board also absorbs the Daily Bout and the
   Quarterly Review.

The effect on the menu: the Play drawer goes from 6 places to 4, and Today goes from 3 places to 1. The 10 new ideas add
**zero** top-level tiles, because each one goes into an existing home (§6).

**Effort for the cleanup:** about **54 agent-hours** in old estimates (range 45 to 66), which is about **1.8 hours of
real wall-clock** at the team's 1/30 ratio (1.5 to 2.2 h). The cost of building the 10 ideas is separate.

---

## 1. Feature-by-feature comparison (as built on main)

| Axis | Story Mode v2 (the Saga) | Corporate Ladder v2 | Overlap |
|---|---|---|---|
| **Fantasy** | Third person. You play the arc's protagonist on a "Story loan" (framework §0.10). Arcs interconnect (decision 278). | Your own fighter, chosen from those you own, climbs a 7-floor office tower. Plan 3 is in `content/field-test.json`. | Low. This is the strongest differentiator today. |
| **Board / map** | One drawn board per chapter, 24-40 spaces, with loops, hubs, wings, laps and a board goal. Movement is a die tray: pick, roll, keep one, pocket, nudge (`engine/story/board.mjs`, `dice.mjs`). | A linear floor path plus half floors, with a **fork between two named routes** (`engine/run/ladder-path.mjs`). There are no dice. | Medium. Both are "a map with branches", but the movement verbs are genuinely different (dice vs. forks). Keep that. |
| **Stops / events** | Fight, elite, event "?", shop (vending machine), rest, **Supply Closet**, hazard, witness, crossroads, tube, story stop. The events are 60 global plus 12 or more per chapter (`engine/story/events.mjs`). | Bout, elite, boss, **Office Incident**, lucky find, **Supply Closet**, **vending**, Infirmary (Rest/Stretch/Tidy), landing, fork, merchant, Coffee Break, door, wager, errand. There are 103 events (`content/ladder-events.json`, `engine/run/events.mjs`). | **High.** The Supply Closet and the vending machine have the same name in both modes, and the rest stop and the Infirmary do the same job. The event schemas are near twins: `engine/run/events.mjs` imports `../story/conditions.mjs`. |
| **Run currency / shop** | Receipts 🧾, shops, Desk Items, Keepsake. | Petty Cash, the Petty Cash Window, the Night Janitor's Cart. Desk Items are planned for Phase 2. | **High.** Two currencies do the same job, and Desk Items are about to land in both. |
| **Growth in a run** | XP, 5-7 level-ups a chapter, a pick of 3 perks, Masteries, build dice, cards added/removed/copied. | Deck only: finds, closet, vending, shred, Equipment, Max HP (Stretch). | Medium. Story is "character growth" and the Ladder is "deck growth". This split is clean today and should be written down so it stays clean. |
| **Fights** | 3-4 a chapter (2 fights, 1 elite, the boss) as the protagonist. Optional Carbon challenge. | 27 floor bouts plus up to 6 grudge matches. Elite twists and boss Cases. | Medium. The elites and bosses do the same job. |
| **Auto-battle** | Ringside (Step, 1x, 2x, 4x, Skip). Quick-file at 75% odds or better. Per-kind defaults. | Bout reel (Watch/Brief) and the shared result page (decision 306). | **High in code.** The two reels are separate, and that belongs in the "one auto-play" study. |
| **Auto-progress** | Auto-roll and Auto-steer (off by default). It never answers a story choice, event, shop, Keepsake or boss. | **Standing Orders** and auto-continue, with an editable stop list, an HP line, fork, merchant, Infirmary and grudge rows, offline sparring, and the Timesheet. | Medium. The purposes differ (Story assists you; the Ladder delegates for you), but there are two policy engines. |
| **Take over** | Take over and Hand back at any beat (decisions 319, 323). | Grudge matches: take over. Floor bouts: the bout reel and the mat. | Same feature, which is good. It should be one implementation. |
| **Rewards** | Gold Stars, first clear only (`saga:chapter:*`). **Merit is uncapped and never charged to the Timesheet** (decision 280). Replays pay ½ then 0 (decision 301). Consolation shards. World Changes. | **Merit:** hand play is uncapped, auto pays 60% charged to the Timesheet at 750 a day. Commendations per floor and for a pass. Booster Tickets. Department references. | **Medium-high.** Both are Merit sources. Story is finite, so it cannot be farmed. The Ladder is the repeatable source. |
| **Retry / safety** | Spare Uniform, retry token, head start (consolation). | Spare Uniform, 1 reroll, full heal on each new floor. | Same word, same job. That is fine because it is game-wide. |
| **Progression across runs** | The Saga advances arc by arc, permanently. The Arc Ledger, Corkboard and Highlight Binder. | Department references (+1 Max HP), handFloor (the auto-continue gate), held-back event tiers, commendations. | Low. |
| **Daily hook** | The **Night Shift**: one seeded board a day, the same for everyone, no streak. | The **Building Notice**: a daily modifier, the same for everyone. | **High, and it also overlaps the Daily Bout, Job Board and Quarterly Review.** That makes five daily or weekly hooks. |
| **Session length** | A chapter is 14-20 rolls: 5-7 minutes on the board, 10-15 minutes with its bouts (framework Q7). | A passed run is about 4.7 hours by hand, or 10 minutes Watch 1x / 18 seconds Brief on auto. One storey (a floor plus its half floor) is about 30-40 minutes by hand. | Different. Story is "one chapter a sitting"; the Ladder is "one storey a sitting, or let it run". |
| **What the player decides** | Which dice to throw, which landing to keep, the route on a looped board, story choices, level-up perks, shops, Keepsakes, and whether to watch or fight. | Fork routes, finds and offers, the shop, the Infirmary choice, whether to take a grudge, and **writing Standing Orders** (the policy itself). | Partial. Both have "pick 1 of 3" and shop choices. Their signature decisions differ: dice and story choices in Story, policy and risk line on the Ladder. |
| **Printing** | Second Printing. | Second Printing (cut-over M5). | Same, which is good. |

### Code view (the one-engine angle)

| Concern | Story | Ladder | Note |
|---|---|---|---|
| Event deal | `engine/story/events.mjs` (107 lines) | `engine/run/events.mjs` (74) | The Ladder copy was "the board-free part of Story's event layer". There should be one dealer. |
| Run effects | `engine/story/effects.mjs` (168) | `engine/run/effects.mjs` (256) | There are two effect vocabularies for HP, cards, currency and flags. |
| Seeded RNG helpers | `engine/story/streams.mjs` | `engine/run/seeds.mjs` | There are two. |
| Run state and bookkeeping | `engine/story/run-state.mjs`, `chapter-run.mjs` | **`app/ladder/ladder-run.ts` (737 lines)** | The Ladder's run rules still live in `app/`, against the one-engine rule. |
| Auto policy | `engine/story/sim.mjs` Auto-steer | **`app/ladder/ladder-orders.ts` (367)** `decide`/`applyStep` | The Ladder policy is in `app/`. |
| Old Story | Classic boards, the Renewal Hearing and the Night Book (`app/story-mode*.ts*`, about 2,000 lines, `paper-fu-story-mode-v1`) | n/a | The owner said "Retire the old story boards". |

---

## 2. Where the overlap hurts (ranked)

1. **The shared stop vocabulary blurs the modes in the player's head.** A Supply Closet, a vending machine, a rest stop,
   elites, a shop with a run currency and an "event" card look the same in both modes. Screenshots of the two modes at
   phone size would differ mainly in their map art.
2. **The daily layer is crowded.** The Daily Bout (with a streak), the Job Board (3-5 a day), the Quarterly Review (weekly),
   the Night Shift (a Story daily) and the Building Notice (a Ladder daily) add up to five hooks, plus Lost & Found and
   Department Rivalry from the ideas list. Decision 236 already said "dailies are one quiet row".
3. **Desk Items are about to exist twice.** Story has 24. Ladder Phase 2 planned its own. Two perk economies under one
   name would make "what does this mode give me" impossible to answer.
4. **Two engine layers for the same rules** (§1, code view). Every new event kind, effect or auto rule has to be written
   twice or drift. This is the clean-code and one-engine half of the cleanup.
5. **The reward split is muddy.** Both modes pay Merit, and they use opposite Timesheet rules (Story is exempt, the Ladder
   is charged). The rule is correct (Story is finite, the Ladder is endless), but nothing tells the player that the
   Ladder is *the* Merit job.
6. **Boss-shaped modes are in triplicate outside these two:** Boss Blitz (a Play format), Case Files (a series of four
   Boss Blitz cases) and the Quarterly Review (the weekly boss).

Overlap that is **fine** and should stay shared: Take over / Hand back, the Spare Uniform, the result page, Ringside
speeds, and the Second Printing. These are **game-wide verbs**. The test for a shared verb: the player should learn it
once and expect it everywhere.

---

## 3. How successful games keep similar modes apart

All of these are genre and structure observations only; nothing is copied (Story plan §2 IP rule).

| Game | Its modes | The separating axis | Lesson for Paper-Fu |
|---|---|---|---|
| **Inscryption** | Story acts (each act changes genre), then **Kaycee's Mod**, the pure roguelike added later | Story is authored, finite and full of surprises. The endless roguelike reuses the cards and has **no plot**. | **This is the closest analogue.** Story = the acts. Ladder = Kaycee's Mod. The same parts are fine as long as the endless mode carries no plot. |
| **Hades** | A single run loop. The story progresses in the hub between runs. | The story is **delivered by** the run rather than run beside it. | This is the opposite of Paper-Fu's two modes. We are not proposing a merge, but it is why the Ladder must never grow its own plot. One plot source only. |
| **Slay the Spire** | Standard run, **Ascension** (difficulty layers on the *same* mode), **Daily Climb** (a seeded run with modifiers), Custom | Difficulty and daily twists are **layers on one mode**, not new modes. | Pay Grades = the Ladder's Ascension. Memo of the Day = a Daily Climb modifier. Neither becomes a tile. |
| **Monster Train** | Run, Covenant ranks (ascension), daily challenge, Hellforged/Endless (DLC) | The same as above, plus unlocks per clan. | Pay Grades are per fighter (like per-clan Covenant). |
| **Balatro** | Run, Stakes, **Challenges** (fixed-rule puzzles), seeded runs | Puzzles and fixed setups are a *separate learning job* from the run. | Kata Problems (and Redo the Meeting drills) are the "Challenges" job, filed under Learn, never under Play. |
| **Into the Breach** | A campaign of islands, difficulty, Advanced-edition challenges | Short, perfect-information puzzles inside a run, with mastery layered on top. | The same lesson as above: puzzles are mastery, not a mode. |
| **Capybara Go** (owner reference) | Main chapters (finite, one tap a day), plus time-boxed events and daily resource dungeons in separate menus | Chapters advance the **account**. Dailies are **short and resource-shaped**, and they sit in one place. | Story = chapters (finite, account progress, Gold Stars). Today = the short dailies, in one place. |
| **Marvel Snap** | Ranked, Conquest (a gauntlet with its own medals), friendly/Deck Duel, events | Each mode answers "what am I optimising?": rank, medals or fun. | Each Paper-Fu mode should have **one** headline reward: Story → Gold Stars; Ladder → Merit; Today → streak and tickets; Learn → cosmetics and titles. |
| **Hearthstone** | Adventures (solo story), Arena (draft), Dungeon Run / Duels (roguelike), Mercenaries | Too many overlapping solo-roguelike modes split the audience. **Duels was retired in 2024** and Mercenaries stopped getting content. | The cautionary tale. The Hiring Round (a draft) must not become a third run mode next to Story and the Ladder. Make it a Ladder run option. |
| **Legends of Runeterra** | PvP; Path of Champions (a PvE roguelite) | The studio cut down to the mode players actually loved. | With one player in hard beta, fewer and deeper modes beat many thin ones. |

**The pattern.** Winners keep **one authored, finite story mode** and **one replayable run mode**, and express
everything else in one of three ways:

- difficulty **layers** on the run mode (Ascension, Stakes, Covenant);
- **daily seeds or modifiers** in one place;
- **puzzles and challenges** filed as learning.

They separate modes by **identity** (whose story, whose deck), **decision type** and **reward currency**, not by map
art.

---

## 4. Distinct identities, and the "reserved words" that enforce them

| | **Story Mode** | **Corporate Ladder** | **Today** (Job Board) | **Learn** (Fundamentals + Kata) |
|---|---|---|---|---|
| One sentence | *Live their story:* play the protagonist through the Saga, one chapter board at a time, and change the world. | *Climb with your own fighter:* an endless, replayable tower you can fight by hand or run on Standing Orders. | *Today's work:* a few short contracts, the Contract of the Day and the week's Quarterly, in 5-10 minutes. | *Get better:* exams, puzzles and redoing your own lost turns. |
| Who you are | The arc's protagonist (on loan) | A fighter you own | A fighter you own | A set position |
| Signature decision | Dice (which to throw and which to keep), route on a looped board, story choices | Your deck and your risk line, written down as Standing Orders | Which contract to take | Find the line |
| Growth | **Character**: XP, levels, perks, dice, Desk Items, Keepsake | **Deck**: draft, shred, Equipment, Petty Cash; across runs, **Pay Grades** | None | None |
| Headline reward | **Gold Stars**, World Changes, plot | **Merit** (the game's repeatable Merit job), commendations, Pay Grade stamps | Streak, tickets, a fee | Card backs, titles |
| Auto | Assistive (Auto-roll / Auto-steer stop at every choice) | **The identity**: Standing Orders, auto-continue, offline, Timesheet | Watch or fight each contract | None |
| Length | One chapter is 10-15 minutes | One storey is 30-40 minutes by hand, or let it run | 5-10 minutes | 1-3 minutes per problem |
| Finite? | Yes (arcs) | No | Resets daily | Yes, but grows |

**Reserved words** (a data and copy rule, checked by `story:check` and `ladder:check`):

| Story only | Ladder only | Game-wide (shared on purpose) |
|---|---|---|
| Desk Item, Keepsake, Receipts 🧾, level-up / perk, Mastery, dice / wheel, lap, witness, World Change, Gold Star, Carbon, Night Book | Petty Cash, Standing Orders, Timesheet, auto-continue, fork / route card, grudge match, Pay Grade, Coffee Break, Infirmary, Building/Department references, Office Incident | Take over, Hand back, Spare Uniform, Merit, the result page, Watch speeds, Memo (as a rules modifier) |

Renames needed to honour the table (stop names are presentation copy, not card copy, so this is not a bulk card
rewrite):

- Story's **Supply Closet** becomes **Lost Property**. The Ladder keeps Supply Closet: it is an office.
- Story's **shop** icon stops being a vending machine. It becomes a board-themed stall (a bake sale, the Snack-Fu
  counter).
- Story's **rest** stays "rest"; the Infirmary is the Ladder's word.

---

## 5. Concrete changes: what moves, merges or is removed

### Removed

- **The Classic Story boards**, the Renewal Hearing and the Night Book view (`app/story-mode*.ts*`, `story-board.tsx`,
  `story-runner.tsx`, `story-act-map.tsx` and others) are removed, as the owner asked. Saves:
  - `paper-fu-story-mode-v1` is migrated once into the Saga ledger as read-only "Filed before the Saga" receipts.
  - Classic chapters already won count as `storyFinishes` (decision 301), so replay Merit stays correct.
  - No Gold Stars are paid for Classic wins unless the owner says so (framework Q3).
  - `paper-fu-story-archive-v1` stays readable from the Arc Ledger.
- **Ladder Phase 2 Desk Items** are dropped from the plan. Pay Grades replace them.
- **Job Board Dispatch.** The owner is leaning toward removing it. Its idle job is already covered by Ladder
  auto-continue and offline sparring. This depends on the Job Board case study.

### Moved

- **The Night Shift** leaves Story. Its daily seeded board becomes **"Night Shift", the Contract of the Day on
  Fridays/weekends**, on the Today board. The alternative is to retire it if the owner prefers. This choice is an owner
  call, because it was built recently (decision 278).
- **The Building Notice** leaves the Ladder and becomes the game-wide **Memo of the Day**. It is one Seat-only Memo,
  shown on Today and applied to the Contract of the Day and to Ladder runs started that day. It is the seed of backlog
  item 6, "Office Memos".
- **The Quarterly Review** moves into Today as its pinned weekly contract. Its record is unchanged
  (`paper-fu-quarterly-review-v1`).
- **The Ladder's run rules** move from `app/ladder/ladder-run.ts` and `app/ladder/ladder-orders.ts` into `engine/ladder/`. The pure
  `decide`/`applyStep` behaviour stays the same, proved by `ladder:measure` and its fingerprint.

### Merged

- **The Daily Bout and the Job Board become "Today"** (one place, one record set):
  - The Daily Bout becomes the board's pinned **Contract of the Day**: seeded, the same for everyone, and it keeps its
    streak (`paper-fu-daily-v1` is kept as is).
  - The 3-5 regular contracts follow it.
  - The Quarterly contract is pinned for the week.
- **Case Files merges into Boss Blitz.** Boss Blitz stays a Play format, and Case Files becomes its "Cases" series tab
  (`paper-fu-cases-v1` is kept).
- **One engine run layer.** `engine/run/` becomes the shared home for:
  - the event dealer;
  - the effect vocabulary;
  - seeds and streams;
  - consolation;
  - the auto-policy runner (rules as data rows).

  `engine/story/` keeps only the board, dice, laps and the Saga. `engine/ladder/` keeps the path, forks, Petty Cash and
  Standing Orders. Both policies (Auto-steer and Standing Orders) become rows of data evaluated by one engine function.
  This is the same work the "all auto play from the same code" question asks for, so the two should be scheduled as one
  milestone.

### Kept as is

Take over / Hand back, Ringside speeds, the result page, the Spare Uniform, Story Merit's Timesheet exemption plus the
replay rule, the Ladder's Timesheet charge, and World Changes feeding new Ladder events. That bridge is good: Story
changes the world, and the Ladder is where you feel it.

---

## 6. The 10 new ideas: a home for each, and no new tiles

The owner asked for all 10. Note that the owner is the only player, so the social ideas need a solo stand-in.

| # | Idea | Home | Why there |
|---|---|---|---|
| 1 | **Hiring Round** (draft; 3 wins or 2 losses) | **Ladder: the "Temp contract" run start.** You draft a temp deck instead of bringing your fighter's own. Short-run rules come from data. | It is a run with deck growth, which is the Ladder's job. A separate tile would repeat Hearthstone's Arena/Duels sprawl. |
| 2 | **Redo the Meeting** (take over a finished bout from any turn) | The **result page and Instant Replay**, plus **Learn**: a redo is filed as "your own Kata Problem". | It is a learning verb. It pays nothing (as the ideas doc says). |
| 3 | **Hit Your Numbers** (quarterly damage quotas, Perks) | **Today:** a Contract of the Day *format*, rotating weekly. | Score attack is a daily-challenge shape. The Perks vocabulary must be JSON first. |
| 4 | **Office Pool** (predict a bracket) | **Today:** the weekly Quarterly slot alternates between the boss and the Pool. | It is a weekly spectacle. With one player, the bracket fights are engine bouts, which needs no community. |
| 5 | **Escalate to HR** (double the stakes) | **Fight a Friend** only, as a house rule. | It means nothing against a bot (the ideas doc says so). Park it until PvP play happens. |
| 6 | **Lost & Found** (a daily blind pick) | **Collection → Pack Counter**, a daily freebie. | It is a collection reward, not play. |
| 7 | **Temp Agency** (ghosts on Ladder floors) | **Ladder**, as ghosts of **your own past runs** (from the Highlight Binder and Ladder records) until there are other players. | It is Ladder-only content. The cloud version waits for players. |
| 8 | **Exit Interview** ("Former Employee" from a lost run) | **Ladder**: a lost run files an opponent that appears in later runs. Pair it with #7. | It gives the Ladder its own memory without a plot. |
| 9 | **Department Rivalry** (community meter) | The **Bulletin** on Home. Solo version: you against the bot departments. | It has no audience yet, so it is lowest priority. |
| 10 | **Pay Grades** (per-fighter burden levels) | **Ladder**: its Ascension, stamped on the Personnel File. | It replaces Phase 2 Desk Items and gives the endless mode its long tail. Story never gets a difficulty ladder (assist and Easy only). |

---

## 7. Proposed mode map (menu tree)

```
Bottom bar:  Home · Story · ▶ PLAY · Cards · Desk          (unchanged, nav-shell plan)

Home
├─ Continue (the one thing in progress: a Story chapter, a Ladder storey or a live bout)
├─ Today row  → Today
└─ Bulletin (World Changes posts, Department Rivalry)

Story  (tab)                         "Live their story."
├─ The Saga: arcs → chapters → board          (Classic boards retired)
├─ Arc Ledger (with Highlight Binder; "Filed before the Saga" receipts)
├─ World Changes · Corkboard
├─ Personnel Files                            (Pay Grade stamps shown here)
└─ Backstory

PLAY  (tab / Play screen: one ticket, one Fight)
├─ Quick Duel  · Game: Duel · Tag Team · Free-for-All · Boss Blitz (incl. Cases)
├─ Corporate Ladder                  "Climb with your own fighter."
│    ├─ Start a run: your fighter  |  Temp contract (Hiring Round draft)
│    ├─ Pay Grade (per fighter)  · Standing Orders  · Timesheet
│    └─ Floors (ghosts / Former Employees appear here)
├─ Fight a Friend (pass-and-play, postcard; Escalate house rule)
└─ (Story tile on the Play page links to the Story tab: the flagship, one tap)

Desk drawers
├─ Play:    Quick Duel · Story Mode · Corporate Ladder · Fight a Friend           (6 → 4)
├─ Today:   Today  [Memo of the Day · Contract of the Day (ex-Daily Bout, streak)
│                   · 3-5 contracts · weekly: Quarterly Review / Office Pool
│                   · weekend: Night Shift board]                                 (3 → 1)
├─ Collect: Card Library · Collection (+ Lost & Found) · Wardrobe · Card Forge
│           · Personnel Files · Instant Replay (+ Redo the Meeting)
└─ Learn:   The Fundamentals · Kata Problems (+ "Your redos") · Quick Start
            · Full Rules · Field Manual (Modes tab explains the four jobs)
```

Count of sealable modes in `content/modes.json`: 16 now, **12** after the change. Daily Bout, Case Files, Quarterly
Review and Job Board collapse into "Today" plus "Boss Blitz". Their `evidence` records are **unioned** into the
surviving mode, so nothing that a player has opened ever seals again. Old routes (`#daily`, `#review`, `#cases`,
`#jobs`, `#campaigns/story/classic|hearing|night-book`) redirect to their new homes. Every save record is kept or
migrated once. None is deleted.

---

## 8. Plan, effort, risks, dependencies

| M | Work | Agent-h (old) | Real wall-clock (÷30) |
|---|---|---|---|
| M0 | Identity charter: `modes.json` pitches, Desk notes, a Field Manual "Modes" tab, reserved-words checks in `story:check` and `ladder:check` | 3 | 6 min |
| M1 | Retire the Classic Story boards, the Hearing and the Night Book view. Migrate `paper-fu-story-mode-v1` once. Add redirects and tests. | 8 | 16 min |
| M2 | One run layer: shared `engine/run/` (dealer, effects, seeds, consolation, policy runner). Move `engine/ladder/` out of `app/`. `ladder:measure` and the `story:check --sim` fingerprints must not change. | 18 (14-24) | 36 min |
| M3 | Story renames (Lost Property, the stall, rest) and the reserved-words check | 3 | 6 min |
| M4 | Today: the Job Board absorbs the Daily Bout (keeping the streak) and the Quarterly. Memo of the Day replaces the Building Notice. The Night Shift moves or retires. Dispatch is removed (per the Job Board study). | 12 | 24 min |
| M5 | Case Files into Boss Blitz (a Cases tab) | 5 | 10 min |
| M6 | Menu: `site-navigation.ts` PLACES and drawers, `modes.json` evidence unions, `mode-unlocks`, search aliases, the nav tests, both themes and widths | 5 | 10 min |
| | **Total** | **54 (45-66)** | **about 1.8 h (1.5-2.2 h)** |

Placing the ideas costs nothing beyond the above. Building them is separate; for example, Pay Grades is S (about 8 ah)
and the Hiring Round as a Ladder run start is M (about 14 ah).

**Order:**

1. M0 and M1 can start now.
2. M2 is shared with the "one auto-play" study. Do it once, before any new Ladder content (ideas 1, 7, 8, 10).
3. M4 waits for the Job Board case study's verdict on Dispatch.
4. M5 and M6 come last, so the menu changes once.

**Risks:**

- **Save migration.** This affects the Classic story record, the Daily streak, Night Shift history and Cases progress.
  Each needs a once-only migration with a backup key, following the pattern of `paper-fu-career-v1-before-one-collection`,
  plus a test that a veteran save loses nothing and re-seals nothing.
- **Behaviour drift in M2.** These are behaviour-sensitive modules. The guards are seeded fingerprints from
  `ladder:measure` (balanced 52-64% band) and `story:check --sim 200`, before and after, with identical numbers required.
- **Owner attachment.** The Night Shift and the Building Notice were built days ago (decisions 278 and 303). Moving them
  is a presentation and home change, not a deletion, but it needs the owner's yes.
- **Over-merging.** Do not merge Story and the Ladder into one mode (Hades-style). Their fantasies are the clearest
  thing the game has. Share the code, not the identity.
- **Merit perception.** Once the Ladder is "the Merit job", Story's uncapped-but-finite Merit should be shown as
  "chapter pay" on the receipt, so players do not read it as a farm.

**Dependencies:**

- the Job Board case study (Dispatch, the contract format);
- the "all auto play from the same code" study (M2 is the same milestone);
- nav-shell M2 (`site-navigation.ts`), already on main;
- backlog 5, the Clean Code pass: M2 is its largest single piece;
- backlog 6, Office Memos: Memo of the Day is its first use.

**Owner calls needed (each has a default):**

1. Night Shift: move it to Today on weekends, or retire it? Default: move it.
2. Should Classic wins pay first-clear Gold Stars? Default: no; the wins are credited as finishes only.
3. Hiring Round as a Ladder run start rather than its own tile? Default: a Ladder run start.
4. Rename Story's Supply Closet to Lost Property? Default: yes.

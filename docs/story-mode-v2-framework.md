# Story Mode v2: the framework (the owner's Saga vision)

**Revision 4, Dec 11 (a critic's review of revision 3 folded in; Appendix D lists every point, what changed and the
few points rejected, with reasons). This document supersedes `docs/story-mode-v2-plan.md` (revision 2, Dec 7) wherever
the two differ.** The Dec 7 plan stays as the record of the performance study, the reference study and the critique; what still
fits is carried forward here and in the re-aimed ledger (`docs/story-mode-v2-changes.json`, rendered to
`docs/story-mode-v2-changes.md`). Appendix B lists what was kept and what was dropped. Art requests for the writer are in
`docs/story-mode-asset-requests.md`.

Owner (Tommy), Dec 11: "I'd LIKE for story mode to be played from the 3rd person, but BATTLING as the protagonist of
the story at that given time. I would like for the stories to all be interconnected, and take you from one character to
another, giving each character 4-6 chapters and then moving to the next ... the story will gradually unfold major events
in the universe, and these events (as they are unfolded) would ultimately make changes to the game itself ... I want you
to build the framework (and make it playable with a demo story or the existing story). I want this to be a Rogue Like
game, so I want the user to spin a wheel or roll dice to see how many places to progress, I want a fully functional map
for every chapter that isn't just 'short and risky or longer and safer'. I want an actual board with a peg that moves
around the board. I want events, LOTS of events, I want the character to grow throughout each chapter and ultimately
when they are COMPLETE they should get whatever resource the Forge would use to permanently upgrade a character's stats."

Owner, Dec 7: "at least a hundred measurable changes ... a true v2 ... dramatically improved performance ...
significantly better in every aspect that's measurable."

Scope of this workflow: Story Mode only. Accounts and saves, mode unlocks, the Forge itself, card programs and the UX
fixes outside Story Mode belong to other teams. Story Mode only **grants** the Forge's resource, through data, as a
career reward `{ kind: "forgeMaterial", id: "gold-star", amount }`.

---

## 0. For the owner, in plain English

### What you will play

1. **Story is one tab on the phone.** It opens on the **Saga**: a strip of character covers, one per story arc. The
   arc you are in is lit; the next one is a silhouette with a one-line tease.
2. **Each arc is one character's story, told in third person, 4 to 6 chapters long.** You watch scenes about them
   (backdrop, their sprite, speech bubbles, a narrator caption), and **every fight in that arc is fought as them**, on
   the real mat, with their own deck. Auntie Parry's arc is fought as Auntie Parry.
3. **Each chapter is a board.** A real paper board, drawn for that chapter, roughly 24 to 40 spaces. Boards come in
   different shapes (a figure-8 around a shared hub, a hub with dead-end wings, two loops joined by a one-way bridge, a
   ladder of switchbacks) and their wings differ by **what is there** (the shop wing, the dojo wing, the archive), not
   by "short and risky or long and safe". Each chapter also has a **board goal** (collect three witness statements to
   open the gate; find the key that opens the archive door; land exactly on the Front Desk for double pay), so you aim
   beyond the next roll. A peg sits on the Front Desk.
4. **You choose your dice, roll, and pick one.** Before the throw you pick which dice in your tray to throw (a Slow die
   lands on more spaces, a Sprint die gets you somewhere); after it, both landing spaces light up with their icons and
   you keep one. You can **pocket** a die for a later move, nudge a die by one, or reroll. Some builds swap a die for
   **the wheel** ("move 1-3", "move 4-6", "jump to the nearest event", "choose any space 1-6"). The peg then hops space
   by space (under 1.2 seconds), and the space opens as a card from the bottom of the screen. If the peg passes a story
   stop, it halts, the scene plays, and the move carries on with the pips that were left.
5. **Spaces are lots of things:** fights, elites, events ("?"), shops, rest stops, supply closets (treasure), hazards,
   witnesses, crossroads, shortcut tubes and the story's own scenes. Some spaces also do something when you **pass**
   them (passing the Front Desk starts a new lap and pays a lap bonus).
6. **Events, lots of them.** 60 general events in the demo plus at least 12 per chapter from the script. Each shows
   what it costs before you choose, never repeats within a chapter (and the general ones never within an arc), and at
   least half of them change something other than a number: they move a space, plant a hazard, open a door, put a
   cameo on a space for later, or change your next bout. Some come back later ("the courier returns"). They arrive in
   different voices: a memo, an overheard line, a sticky note, a character speaking, the Night Book.
7. **You grow during the chapter.** Fights and events give XP; 5 to 7 times a chapter you level up and pick one of three
   perks (more HP, a card added, removed or copied, a better die, a Desk Item). At least two of the three always matter
   in the fight, and each shows what it does to your boss odds ("+4 max HP: boss 48% → 55%"). Two perks of the same
   kind unlock a Mastery.
8. **The chapter ends at the Boss Gate.** The gate opens once you have seen the chapter's story stops **and** done two
   laps; landing on it starts the chapter's boss bout, as the protagonist, on the real mat (or watched, with Take over).
   A chapter holds 3 or 4 bouts: two fights, one elite and the boss.
9. **Winning pays.** A chapter win pays Gold Stars (the Forge's upgrade material) the first time. Finishing a
   character's whole arc pays a bigger bundle. A run receipt shows the dice, the route, the fights, the growth, the
   events and the Gold Stars.
10. **You always play the lead, whether you own them or not.** Story Mode lends you the protagonist (a "Story loan"
    badge on the arc screen); it does not add them to your collection.
11. **The story connects.** The next arc can be the same events from another side (the opponent you just beat becomes
    the lead), or a minor character who walked through a scene. When the story reveals one of the universe's major
    events, **the game changes, inside and outside Story Mode**: new spaces and events on later boards, the location
    looking different on the Quick Duel mat, a new Job Board contract, a new event on the Corporate Ladder, fighters
    who mention it in their banter, a pinned post on Home, a fighter cleared for duty. Each comes with a Bulletin post
    that says exactly what changed. The demo promises at least four changes you can see outside Story Mode.

### What we build first, with the story we already have

The 41 campaign scripts are already third person and already centre one fighter each. The demo needs **no new
writing**, only cutting: each campaign has an opening, three chapters, an ending and post-credits; each arc's 4th
chapter is built from the **ending and post-credits** as its scenes, with a boss **named in data** from the canon (a
writer can change it; the validator refuses a chapter without one).

| Arc (Act I) | Chapters | 4th chapter's boss (proposed, canon-backed) |
|---|---|---|
| **1. Auntie Parry, "The Last Clean Casserole Dish"** | 1 The Dish (opening + ch 1, vs Gramma Uppercut); 2 The Terminal (vs Master Bento Blitz); 3 Falling Class (vs Some Guy Named Steve); 4 One More Chair | **Gramma Uppercut, rematch for the lid** (ch 1: "fall properly once, and the lid comes home"); the Act I elite, Snack-Fu 5000, is the chapter's elite space |
| **2. Master Bento Blitz, "The Lunch Rush of Doom"** | 1 Crossed Paths (vs Parry: the same afternoon from the other side of the counter); 2 vs Flaming Monk Dude Broski; 3 vs Parry; 4 Three Staff | **Snack-Fu 5000**, the Act I elite (the lobby machine swallowing the lunch line's change, EVT-07) |
| **3. Coupon Carl, "Buy One, Get Your Soul Back"** | 1 vs Coach Karen; 2 vs Some Guy Named Steve; 3 vs Parry; 4 Priceless | **Coach Karen, rematch** (she impounded the coupon book in ch 1; the Department's reply voids the copies) |

Why Carl for Arc 3 and not Steve: Steve has no sprites at all today (portrait only), so his whole arc, peg and VS screen
would run on silhouettes. Carl has a complete 32-pose pack, is a key-path Act I lead, fights Steve in his chapter 2 and
Parry in his chapter 3, and his campaign closes at the front desk Parry runs. **Steve's sprites are asset delivery
order 1** anyway (he is the boss of Parry's chapter 3), and his arc ("Some Guy Saves the Day") becomes Arc 4 the day
they land: a data change, no code.

**The first playable thing is one chapter (M1.5), not a whole arc.** Parry's chapter 1 on an ink board: choose and roll
two dice, keep one, the peg travelling, 20 events, 2 fights and the boss as Parry, level-ups and a receipt, on a 390 x
844 phone in both themes. Then M2a finishes Arc 1 and hands you to Bento's Crossed Paths chapter, so the "one character
to the next" idea is playable in the first full build. ChatGPT's finished story then drops in as a **Story Package**
(JSON, or a simple screenplay Markdown we convert) with no code.

### What I need from you

The questions are in §12. None blocks the M1 engine or the M1.5 slice (each has a default). The ones that matter
soonest: how many Gold Stars a chapter and an arc pay (Q1); which outside-Story World Change kinds you approve (Q2); Arc 3 as
Coupon Carl instead of Steve until Steve's sprites land (Q5); and chapter length with bouts counted (Q7).

### Phone screens (390 x 844), in text

Every screen exists in light and dark; the wireframes show layout only. Ember is the one primary action; brass marks
rarity and certification; green appears only as the guard colour on the mat.

**S1. Story tab: the Saga spine**

```
+--------------------------------------+
| Story                     [Night Book]|
|--------------------------------------|
| THE SAGA · Act I: The Invoice Year    |
|  [cover]  [cover]  [ ?? ]  [ ?? ]     |  <- arcs, swipe; lit = current
|  Parry    Bento    locked  locked     |
|  4/4 ★    1/4                         |
|--------------------------------------|
|  Master Bento Blitz                   |
|  "The Lunch Rush of Doom"             |
|  Ch 2 of 4 · Lap 1 · HP 21/25 · Lv 4  |
|  [   Continue chapter 2   ] (ember)   |
|--------------------------------------|
|  World changes so far (3)          >  |
|  Corkboard >   Record >   Receipts >  |
+--------------------------------------+
| Home | Play | Story | Forge | More    |  <- app bottom bar
+--------------------------------------+
```

**S2. Arc screen: one character's chapters**

```
+--------------------------------------+
| < Saga          Auntie Parry          |
| [sprite, ready-stance, on backdrop]   |
| HP 25 · Deck 12 · Keepsake: orange lid|
| [Story loan] you play Parry in her arc |
|--------------------------------------|
| 1 The Dish      ★ won  · 2 Gold Stars|
| 2 The Receipt   ★ won  · 2 Gold Stars|
| 3 Falling Class ● now                 |
| 4 One More Chair ○ locked             |
|--------------------------------------|
| Arc complete pays: 6 Gold Stars      |
| Gold Stars for Auntie Parry (once)   |
| [ Play chapter 3 ]          (ember)   |
+--------------------------------------+
```

**S3. Chapter title card**

```
+--------------------------------------+
| [ chapter scene art, 16:9, cropped ]  |
| CHAPTER 3 · FALLING CLASS             |
| "Every time the boy trips, an invoice |
|  prints."                             |
| Board: The Community Hall · 30 spaces |
| Boss: Some Guy Named Steve            |
| [ Start ] (ember)   [ Skip scene ✓ ]  |
+--------------------------------------+
```

**S4. The board, waiting for a roll**

```
+--------------------------------------+
| Ch3 Falling Class · Lap 1/3 · ⓘ       |  <- run strip (always visible)
| ♥ 21/25  Lv 4 ▮▮▮▯  ⟳1  ✋2  🧾 7     |  HP, level+XP, rerolls, nudges, receipts
| Goal: witness statements 2/3 → gate   |  <- the chapter's board objective
|--------------------------------------|
|      (board art, pannable, 1 screen)  |
|   ⚔ ─ ? ─ 🛒 ─ ★ ─ ? ─ ⚔             |
|   │                      │           |
|   ☕     (inner branch)    ⛩ boss     |
|   │                      │           |
|   🏁 ─ ⚠ ─ ? ─ ● peg ─ 📦 ─ ⚔        |
|--------------------------------------|
| IOU: courier returns at the boss gate |  <- pinned slips (consequences)
| Tray: [d6] [d6] [Sprint]  Pocket: ⚂   |  <- pick 2 to throw (pre-roll choice)
| [  🎲 Roll  ]  (ember, thumb zone)    |
+--------------------------------------+
```

**S5. After the roll: pick a die**

```
| ...board, two landing spaces lit...   |
|--------------------------------------|
|  [ ⚃ 4 → ? Event ]  [ ⚁ 2 → ☕ Rest ] |  <- tap one; the space glows on the board
|  ✋ Nudge ±1 (2 left)   ⟳ Reroll (1)  |
|  Pocket the other die (1 slot)        |  <- banked for a later move
+--------------------------------------+
```

**S6. Event sheet (bottom sheet over the board)**

```
| ...strip of board kept visible...     |
|======================================|
| ? UNCOMMON                            |
| The Laminator Is Warm                 |
| [small illustration]                  |
| Nobody is watching the laminator.     |
| ( Laminate a card )  -3 🧾 → copy 1   |
| ( Laminate your badge ) +4 XP, -2 ♥   |
| ( Walk away )        nothing          |
+--------------------------------------+
```

**S7. Level up: pick 1 of 3**

```
| LEVEL 5 · pick one (common, common, ◆)|
| [Thick Cardigan] [Second Die] [◆ Shred]|
|  +4 max HP        roll 3, keep 1  remove a card |
|  boss 48→55%      (board)         boss 48→51%   |  <- odds delta from the engine
|  Guard tag        Steering tag    Deck tag      |
| Mastery: 1 more Guard pick → "Unbreakable"|
| [ Take Second Die ] (ember)  [Inspect]|
+--------------------------------------+
```

**S8. Shop (vending machine, Supply Closet)**

```
| SNACK-FU 5000 · prices in Receipts 🧾 7|
| [card face] 4🧾  [card face] 5🧾       |
| [Desk Item] 6🧾  [Heal 8 ♥] 3🧾        |
| [Remove a card] 4🧾                    |
| [ Leave ]                             |
```

**S9. Bout card: the VS screen with the scene card**

```
+--------------------------------------+
| [Parry sprite]  VS  [Steve sprite]    |
|  ♥ 21/25            ♥ 26              |
| [scene card: chapter art thumbnail,   |
|  one line of the script; tap = read]  |
| Odds if your agent fights: 62% · -7 ♥ |
| Win: +12 XP, 3 🧾, card pick          |
| [ Fight it myself ] (ember)           |
| [ Watch ]   [ Quick-file: needs 75% ] |  <- off below 75% odds; never for elites/boss
+--------------------------------------+
```

**S10. Ringside (watching a bout)**

```
| R4 · Parry ♥ 17  vs  Steve ♥ 9        |
| [two sprites, poses from the beats]   |
| "Parry: Guard Mid. Block 3."          |
| [ Take over ] (ember)                 |
| 1x  2x  4x  Skip                      |
```

**S11. The mat, with the run strip**

```
| Ch3 · Lap 2 · Lv 5 · IOU 1 · [Board ↩]|  <- one-line run strip above the mat HUD
| ...the real mat, unchanged...         |
```

**S12. Scene player: the third-person stage**

```
+--------------------------------------+
| [backdrop, portrait crop]             |
|                                       |
|  [Gramma sprite]      [Parry sprite]  |
|  ┌──────────────┐                     |
|  │ Is this about │                    |
|  │ the lid?      │                    |
|  └──────────────┘                     |
| NIGHT BOOK: Entry. Seven p.m. ...     |
| [ Skip scene ]  (always visible)  ▶   |
+--------------------------------------+
```

**S13. Chapter receipt**

```
| CHAPTER 3 · FILED                     |
| Rolls 19 · Laps 2 · Spaces 23         |
| Route: [mini board with the path inked]|
| Bouts 4 (2 watched, 2 by hand)        |
| Goal: 3/3 statements · exact lands 2  |
| Level 1 → 7 · Perks: ... · Mastery ✓  |
| Events 6 · IOUs settled 1             |
| + 2 Gold Stars (Parry)                |
| [ Next: chapter 4 ] (ember)  [Share]  |
```

**S14. Arc complete**

```
| AUNTIE PARRY · ARC COMPLETE           |
| [sprite: victory pose]                |
| + 6 Gold Stars (first time)           |
| Keepsake retired to the Corkboard     |
| Next lead: Master Bento Blitz         |
| "Same lunch rush. His side of it."    |
| [ Meet Bento ] (ember)  [ Forge > ]   |
```

**S15. World change (Bulletin)**

```
| DEPARTMENT BULLETIN · WORLD CHANGE    |
| Revealed: WX-19 invoices (EVT-17)     |
| What changed:                         |
|  • Invoice hazards on later boards    |
|  • 4 new "invoice" events in the pool |
|  • Quick Duel: the canteen mat now    |
|    has invoices taped to the wall     |
|  • Job Board: "Refund the Line" added |
|  • Bento and Parry mention it in banter|
| [ Got it ]                            |
```

---

## 1. The Saga model

### 1.1 The tree

```
Saga (one per Story Package; the demo is "act-one-invoices")
 └─ Acts (optional grouping for the Saga spine; reuses story-mode.json's six acts I-VI)
     └─ Arcs (one protagonist each, 4-6 chapters)
         └─ Chapters (one board run: 5-7 minutes on the board, 10-15 with its 3-4 bouts; ends in the boss bout)
             ├─ Script: scenes made of beats (third person; spoken lines, narrator captions, memos, Night Book entries)
             ├─ Board: 24-40 spaces in one of several topologies, with themed wings and a board objective
             ├─ Story stops: fixed spaces that play the chapter's scenes, always in order, opening lap by lap
             ├─ Event pool: the chapter's own events (≥ 12, ≥ 6 replay-only) on top of the act and global pools
             ├─ Bouts: 2 fights, 1 elite and the boss (opponents named by data; a tile may pin a specific bout)
             └─ Rewards: first-clear grants (Gold Stars and career rewards), world changes
```

- **Protagonist.** `arc.protagonistId` is a fighter Catalog ID. Every bout in the arc is launched with that fighter in
  seat 0. This replaces v1 decision P-1 ("any owned fighter carries the Recruit's file") for Saga play; the Act VI
  hearing keeps its own pick.
- **Story loan.** Story Mode always **lends** the protagonist: the arc screen and the Bout card show a "Story loan"
  badge; playing an arc never adds the fighter to the collection, never counts toward collection goals, and never needs
  the player to own anyone. A save that owns zero fighters can play every arc (`tests/saga-loan.test.mjs`). If a World
  Change also unlocks that fighter (a `careerReward` of kind `unlock-character`), the unlock is the normal career
  grant and the badge simply disappears on the player's next visit; nothing about the arc changes.
- **Chapter count.** `npm run story:check` refuses an arc with fewer than 4 or more than 6 chapters, and a chapter with
  no boss.
- **Third person.** The narrator is the Night Receptionist (the voice of the Night Book). Beats show the protagonist
  and others as sprites on a backdrop; nothing is written as "you".
- **Arc order.** An arc opens when its `opensAfter` condition is met (by default: the previous arc on the spine is
  complete). Side arcs open from `opensAfter` conditions on chapters or flags, and can be played in any order.
- **Replays.** A completed chapter can be replayed from a new seed at any time. It pays XP-style run rewards again but
  first-clear grants only once (§6).

### 1.2 Perspective links

Arcs connect through data, never through code that names an arc. Four link kinds:

| Link | Data | What the player sees |
|---|---|---|
| **Same event, other side** | `chapter.retells: ["EVT-17"]` on two chapters in different arcs | A "Crossed Paths" stamp on the chapter card; in the scene, a margin note "You saw this from Parry's side in Arc 1, ch 2". Chapter-1 of Bento's arc reuses the backdrop of Parry's chapter 2 with the camera on the other side. |
| **Minor character becomes the lead** | `arc.introducedIn: { chapterId, beatId }` | When that beat plays, a small brass tab "Lead in a later arc" appears on the character's sprite; the next arc's cover uses the same pose. |
| **Differing account** | `beat.account: "EVT-17:parry"` vs `"EVT-17:bento"` | The Case So Far shows both accounts side by side under the event, with "accounts differ" when they do. |
| **Hand-off** | `arc.next: [{ arcId, when }]` | The Arc complete screen names the next lead and their tease. |

The Bible's `docs/story/events.json` already holds `participants`, `knownBy`, `setUpIn` and `paidOffIn` for 37 canon
events; `npm run story:check` cross-checks that every `retells` event lists both protagonists in `participants` or
`knownBy`, so the writer's package and the canon stay in step.

### 1.3 World Changes: the story changes the game

A **World Change** is a record in data, attached to a canon event reveal. It fires once, when the beat that reveals
the event is shown (or skipped) for the first time, and is written to the Saga save's `world` ledger.

```json
{
  "id": "wc-invoices-everywhere",
  "revealedBy": "EVT-17",
  "bulletin": { "headline": "WX-19 invoices are now being issued Department-wide.", "body": "..." },
  "effects": [
    { "kind": "tileKind.enable", "tile": "hazard-invoice", "boards": { "fromArc": "arc-bento" } },
    { "kind": "eventPool.add", "pool": "global", "events": ["ev-invoice-audit", "ev-invoice-refund"] },
    { "kind": "location.variant", "location": "canteen-tray-return-conveyor", "variant": "invoices-taped" },
    { "kind": "jobBoard.add", "contracts": ["job-refund-the-line"] },
    { "kind": "banter.add", "lines": ["banter-invoices-bento", "banter-invoices-parry"] },
    { "kind": "home.pin", "post": "wc-invoices-everywhere" },
    { "kind": "flag.set", "flag": "world.invoices" }
  ]
}
```

**One reader.** Every effect sets world state through `engine/story/world.mjs`; every consumer, inside or outside Story
Mode, reads it through **one framework-free reader**, `engine/world-flags.mjs` (`worldFlags(save) -> Set`,
`worldVariant(save, location)`), and gates its own **data** on it (`requires: { worldFlag: "world.invoices" }` in a
Job Board contract, a Ladder event, a banter line). No mode reads the Saga save directly, and no code names a World
Change, event or flag.

Effect kinds and the existing system each one goes through (the engine knows **kinds**, never IDs):

| Kind | Where it shows | Existing system it feeds | Changes rules? |
|---|---|---|---|
| `flag.set` | Story conditions everywhere; any mode's data gated on `worldFlag` | `engine/story/conditions.mjs` (moved from `conditionMet()` in `app/story/classic-story-data.ts`) | no |
| `eventPool.add` / `eventPool.remove` | Story boards from now on | the event deck builder (§4) | no (Story content) |
| `tileKind.enable` / `tileWeight.set` | Story boards from now on | the board generator (§3) | no (Story content) |
| `backdrop.variant` / `dialogue.variant` | Story scenes | asset resolver (§2.6); beats with `when` | no |
| **`location.variant`** | **Quick Duel and the mat**: the location's backdrop shows the variant | the location backdrop lookup, through `worldVariant()` | no (art only) |
| **`jobBoard.add`** | **Job Board**: a new daily contract enters the rotation | `content/job-board.json` contracts with `requires.worldFlag` | no (a contract is data the Job Board already plays) |
| **`ladder.eventAdd`** | **Corporate Ladder**: a new event stop can be drawn | `content/field-test.json` events with `requires.worldFlag` | no (an event in the existing format) |
| **`banter.add`** | **Every mode with banter**: fighters mention the event | `content/fighter-voices.json` lines with `requires.worldFlag` | no |
| **`home.pin`** | **Home**: the Bulletin post stays pinned until read | `app/bulletin` (Department Bulletin) | no |
| `bulletin.post` | Home and the Bulletin | `app/bulletin` | no |
| `careerReward` | The whole game | the career reward pipeline (`app/career/career.ts` `Reward`): `unlock-character`, `unlock-boss`, `unlock-edition`, `booster-ticket`, `forgeMaterial` | no |
| `market.add` (Q2) | Matches outside Story Mode | **off until the owner approves (Q2)**: would add a card to the Market through the edition and table-options data | **yes**, so off by default |

**The demo promises at least four changes you can see outside Story Mode** (ledger SM2-220): in Arc 1-3, a location
variant on the Quick Duel mat, a Job Board contract, a Ladder event and banter lines, each listed on its Bulletin.
Daily Bout and Night Shift opponents are **not** changed by World Changes: those are the same seeded bout for everyone,
and a per-save change would break that (Appendix D, point 4).

Rules: random events never write canon or world state (only authored story stops and chapter ends do); world changes
are idempotent (keyed by `id`); each one prints a Bulletin with the exact list of what changed; the Saga screen keeps a
"World changes so far" list; each outside-Story kind lands with a test in the consuming mode (M3), reviewed with the team
that owns that mode.

## 2. The Story Package: what a writer delivers

A **Story Package** is a folder of plain JSON (and, optionally, Markdown scripts) that a writer can produce without
touching code. It is validated by `npm run story:check`, which prints one plain sentence per problem with the file,
the path inside it and a suggestion.

### 2.1 Folder layout

```
content/story/packages/<packageId>/
  package.json                  # id, title, version, schemaVersion, saga spine (acts and arc order), credits,
                                #   aliases (script name -> fighter or speaker id), renamed (old id -> new id)
  arcs/<arcId>.json             # protagonist, chapters in order, links, arc rewards, cover art
  chapters/<chapterId>/
    chapter.json                # title, board ref, story stops, bouts, rewards, world changes, event pool ref
    script.json                 # scenes and beats (or script.md, converted by npm run story:import)
    board.json                  # optional: a hand-made board; otherwise "template" in chapter.json
    events.json                 # the chapter's own events (>= 12, >= 6 marked replayOnly)
  events/act-<n>.json           # act pools (20-30 each)
  events/global.json            # the global pool (60 in the demo, Appendix A)
  perks.json  deskItems.json  dice.json   # optional additions to the shared growth pools
  world-changes.json
  assets.json                   # logical asset id -> file path, with sizes (optional; §2.6)
app/assets/story/packages/<packageId>/   # the package's art (Vite can only bundle art under app/)
content/story/speakers.json                      # the cast registry for non-fighter speakers (exists today; §2.4)
content/story/schema/story-package.schema.json   # JSON Schema (draft 2020-12) for every file above
```

The demo package `act-one-invoices` is **generated** from today's `content/story/campaigns/*.json` and
`content/story/story-mode.json` by `npm run story:import -- --from-campaigns 001,023,006`, so the existing script is the
source and nothing is retyped. The importer cuts each campaign into four chapters (§0) and carries each v1 chapter's
`victory` and `defeat` boxes into the boss's `onWin` and `onLoss` scenes.

### 2.2 Arc

```json
{
  "id": "arc-parry",
  "title": "The Last Clean Casserole Dish",
  "protagonistId": "DDB-CHR-CORE-001",
  "act": "I",
  "cover": "covers/arc-parry",
  "tease": "Mrs. Parry has come to collect her dish.",
  "opensAfter": null,
  "introducedIn": null,
  "chapters": ["parry-1", "parry-2", "parry-3", "parry-4"],
  "next": [{ "arcId": "arc-bento", "when": { "arcComplete": "arc-parry" } }],
  "keepsake": { "offer": 3, "fromTags": ["domestic"] },
  "rewards": { "onComplete": [{ "kind": "forgeMaterial", "id": "gold-star", "amount": 6, "for": "protagonist" }] }
}
```

### 2.3 Chapter

```json
{
  "id": "parry-3",
  "title": "Falling Class",
  "livingDojoNode": "001-chapter-3",
  "location": "first-aid-certification-classroom",
  "titleCard": "campaigns/001/001-chapter-3",
  "board": { "topology": "hub-spokes", "seedSalt": "parry-3", "art": "boards/community-hall",
             "wings": [{ "theme": "dojo" }, { "theme": "archive", "door": { "opensWhen": { "flag": "run.archive-key" } } }] },
  "objective": { "kind": "collect", "tileKind": "witness", "count": 3, "reward": { "gate": "open" },
                 "label": "Take three witness statements" },
  "laps": { "max": 3, "gateOpens": { "allOf": [{ "storyStopsSeen": "all" }, { "lapsDone": 2 }] } },
  "storyStops": [
    { "scene": "parry-3.open", "opensOnLap": 1 },
    { "scene": "parry-3.mid", "opensOnLap": 1 },
    { "scene": "parry-3.pre-boss", "opensOnLap": 2 }
  ],
  "bouts": {
    "fights": { "count": 2, "opponents": ["DDB-CHR-CORE-029", "DDB-CHR-CORE-012"], "carbons": "act", "difficulty": "student" },
    "elite": { "opponentId": "DDB-CHR-CORE-023", "difficultySteps": 1, "scene": "parry-3.elite", "onWin": "parry-3.elite-won" },
    "boss": { "opponentId": "DDB-CHR-CORE-033", "difficulty": "certified", "opponentHp": 26,
              "scene": "parry-3.pre-boss", "onWin": "parry-3.won", "onLoss": "parry-3.lost",
              "barks": [{ "at": { "opponentHpAtMost": 0.5 }, "speaker": "DDB-CHR-CORE-033", "text": "I am fine. That was on purpose." }] },
    "scaling": "act-i"
  },
  "events": { "chapter": "events.json", "act": "I", "mix": { "chapter": 0.5, "act": 0.3, "global": 0.2 } },
  "rewards": { "firstClear": [{ "kind": "forgeMaterial", "id": "gold-star", "amount": 2, "for": "protagonist" }] },
  "worldChanges": [],
  "retells": []
}
```

- `livingDojoNode` ties the boss bout to an existing campaign chapter: winning it files the chapter in the Living Dojo
  exactly as today (chapter won, first-completion foil, confidential records), so nothing earned in v1 is orphaned. It
  is also the chapter's **grant key** (§6.1).
- `bouts.scaling` names a row set in `content/story/scaling.json`: opponent HP and difficulty steps by **run level and
  lap** (§3.6). The sim tunes it to the win-rate bands per lap.
- Every bout may carry `scene` (before), `onWin`, `onLoss` and `barks` (short lines at data-declared moments of a
  watched or played bout, shown by the reel and the mat's existing banter bubble). A tile may pin a bout (§3.1).

### 2.4 Script: scenes and beats

```json
{
  "scenes": {
    "parry-3.open": {
      "backdrop": "first-aid-certification-classroom",
      "legacyIds": ["001-chapter-3:preMatch"],
      "cue": { "music": "cue-falling-class", "sting": null },
      "cast": [{ "id": "DDB-CHR-CORE-014", "side": "left" }, { "id": "DDB-CHR-CORE-001", "side": "right" }],
      "beats": [
        { "id": "b1", "kind": "caption", "delivery": "night_book", "text": "Entry. Seven p.m. ..." },
        { "id": "b2", "kind": "line", "speaker": "DDB-CHR-CORE-014", "pose": "taunt", "expression": "flat", "text": "Is this about the lid or the boy?" },
        { "id": "b3", "kind": "line", "speaker": "DDB-CHR-CORE-001", "pose": "thinking", "text": "Both.", "reveals": "EVT-17", "cue": { "sfx": "sfx-mug-down" } },
        { "id": "b4", "kind": "choice", "prompt": "What does Parry say?", "options": [
          { "label": "Admit she has been catching him", "effects": [{ "kind": "flag.set", "flag": "arc.parry-admitted" }, { "kind": "xp", "amount": 3 }] },
          { "label": "Blame the invoice printer", "effects": [{ "kind": "flag.set", "flag": "arc.parry-blamed-printer" }], "goto": "parry-3.printer" }
        ] },
        { "id": "b5", "kind": "line", "speaker": "DDB-CHR-CORE-014", "when": { "flag": "arc.parry-admitted" }, "text": "Then fall properly once." }
      ]
    },
    "parry-3.printer": { "variants": [
      { "when": { "flag": "world.invoices" }, "scene": "parry-3.printer-taped" },
      { "scene": "parry-3.printer-plain" }
    ] }
  }
}
```

- **Beat kinds:** `caption` (narrator; deliveries `night_book`, `minutes`, `narrator_caption`, `memo`, `sticky_note`,
  `overheard`), `line` (spoken; `speaker`, `pose`, `expression`, `side`), `action` (stage direction shown as a caption
  and a pose change), `choice` (2-3 options; each option has `effects` and may `goto` another scene; never a hidden
  cost), `cut` (backdrop or cast change), `illustration` (full-bleed chapter art, e.g. the title card). Any beat may
  carry `when` (a condition), `reveals` (a canon event ID), `account` (§1.2) and `cue`.
- **Whole-scene branching:** a choice option's `goto` jumps to another scene (which can `goto` back or end the stop);
  a scene can instead be a list of `variants`, the first whose `when` holds is played. The validator checks every
  `goto` resolves, no scene is unreachable, and there is no cycle without a choice in it.
- **Speakers.** A `speaker` or cast `id` is a fighter Catalog ID **or** an id in `content/story/speakers.json`, which
  becomes the **cast registry** for non-fighter speakers: `{ id, name, aliases[], art, expressions[] }` (it already
  lists Director Clipwell, Lord Leasehold, Madam Misdemeanor, the Recording Secretary and others; this revision adds
  the `aliases`, `art` and `expressions` fields). The resolver (`app/story/story-assets.ts`) looks speakers' art up through
  the registry's `art` slug.
- **Legacy IDs.** `legacyIds` lists the v1 Night Book scene keys a scene replaces, so a scene read in v1 stays read
  (§8.3). The importer fills it.
- **Audio cues** (optional, no schema change later): `cue.music`, `cue.sting` on a scene, `cue.sfx` on a beat; ids
  resolve in `assets.json`; a missing file falls back to the paper Foley set.
- **Text limits.** A spoken line or caption is at most **140 characters**; the importer splits a longer one into
  continuation beats at a sentence break and warns; `story:check` fails a hand-written JSON line over the limit, and
  `npm run story:check -- --preview` renders every scene at 360 x 780 into the scratch folder for review.
- The v1 box shape (`kind`, `delivery`, `speakerId`, `text`) is accepted as is, so today's 2,110 boxes import
  unchanged; stage fields default (speaker's last pose, `ready-stance`; side by cast order).

**Markdown script (optional).** For writers who prefer a screenplay, `script.md` converts to `script.json`:

```
# parry-3.open @ first-aid-certification-classroom
CAST: Gramma Uppercut (left), Auntie Parry (right)

NIGHT BOOK: Entry. Seven p.m. Mrs. Parry went into Mrs. Gramma's falling class with the dish under one arm.
GRAMMA [taunt, flat]: Is this about the lid or the boy?
PARRY [thinking] {reveals EVT-17}: Both.
? What does Parry say?
  - Admit she has been catching him {flag arc.parry-admitted; xp +3}
  - Blame the invoice printer {flag arc.parry-blamed-printer; goto parry-3.printer}
GRAMMA {when arc.parry-admitted}: Then fall properly once.
MEMO: To all staff. The invoice printer is not to be blamed. Signed, C.
```

Names resolve in this order: the package's `aliases` (`"PARRY": "DDB-CHR-CORE-001"`, `"GRAMMA": "DDB-CHR-CORE-014"`),
each speaker's `aliases` in `speakers.json`, then the roster's full names (`Auntie Parry` → `DDB-CHR-CORE-001`). An
unknown name is an error with the closest match suggested.

### 2.5 Board, events, bouts, rewards

Board JSON (§3.1), event JSON (§4.1) and growth JSON (§5) are specified in their sections. Bouts are always
`{ opponentId, difficulty?, opponentHp?, difficultySteps?, scene?, onWin?, onLoss?, barks? }`; rewards are always career
`Reward` records (`app/career/career.ts`) or run effects from the one effect schema (§2.8).

### 2.6 Art by reference, and missing art

- Art is referenced by **logical id**, never by import path: `backdrop: "first-aid-certification-classroom"`,
  `pose: "taunt"`, `cover: "covers/arc-parry"`. The resolver (`app/story/story-assets.ts`) looks in this order: the package's
  `app/assets/story/packages/<id>/` folder; the shared `app/assets/locations/backdrops/`; the fighter sprite packs
  (`app/assets/fighters/<slug>/sprites/`, through `fighter-sprites.ts` and its pose fallback chain); the chapter
  illustrations (`app/assets/story/campaigns/`).
- **Missing art never breaks a screen.** Each kind has a placeholder that is part of the design, in both themes:
  backdrop → ruled paper with the location's name stamped in ink; sprite pose → the nearest pose, then the portrait in
  a paper frame, then an ink silhouette with the name; board art → the board drawn as ink lines and tiles on paper
  (every board is playable with no art at all); event illustration → the event's icon large on a taped index card;
  cover → the protagonist's portrait on a manila folder.
- `npm run story:check` lists missing art as **warnings** (a package with no art is valid) and wrong references
  (a pose that does not exist in the 32-pose contract or the expression list) as **errors**. A protagonist with no
  sprite pack is a warning naming the asset request.
- **Weight.** Chapter illustrations (median 378 KB) and backdrops (median 287 KB) are too heavy for a phone scene card.
  `npm run story:art` (M1.5 for the demo chapter, M2a for all) writes build-time derivatives: 540w and 1080w webp served
  with `srcset`, and a ~30 KB thumbnail for the VS screen's scene card (ledger SM2-248).

### 2.7 The validator: `npm run story:check`

- Extends today's `scripts/story/check-story-mode.mjs`. It still checks `story-mode.json`, then every package under
  `content/story/packages/`, using `engine/story/package-check.mjs` (framework-free, shared with the app's loader and
  the tests) and the JSON Schema.
- Message shape: `error act-one-invoices/chapters/parry-3/board.json tiles[12].kind: "shopp" is not a space kind.
  Did you mean "shop"? Space kinds: bout, elite, boss-gate, event, shop, rest, story, treasure, hazard, crossroads,
  shortcut, witness, start.`
- Checks beyond the schema: every ID reference resolves (fighters, opponents, cards in both printings' pools, canon
  events, scenes, events, perks); every board is a connected graph whose boss gate is reachable from the start along
  every branch, with every story stop on every lap path; dice can reach every forced stop; **every arc has 4-6
  chapters and every chapter a boss**; **no junction whose branches differ only by length or cost** (branches must
  differ by wing theme or content mix); every board objective is reachable; event chains have no cycles and every
  `next` exists; no event repeats within its pool; every choice has a visible cost and a walk-away option; rewards and
  effects use the one effect schema (§2.8); conditions use the one condition schema; `goto` and `variants` resolve;
  speech lines ≤ 140 characters; every speaker resolves through aliases, `speakers.json` or the roster; `retells`
  events list both protagonists in the Bible; no `draft: true` item ships.
- **Errors** too (M1.5): a chapter's own pool where one voice (`delivery`) is over 40% of its events; a perk whose
  `unlock` builds on a perk that does not exist; a Torn Page over 140 characters.
- **Warnings** (shown, not fatal): an act or global pool where one voice is over 40% of its events; a pool where under
  50% of events have a non-numeric effect; a chapter pool under 12 first-run events or with under 6 `replayOnly`; fewer
  than 40 perks; missing art.
- A simulated playthrough (`npm run story:check -- --sim 200`) plays every chapter 200 times from seeds with the auto
  policy and reports, with **pass/fail bands**: rolls per chapter (14-20), laps per chapter (≥ 2 on every seed: the
  check that catches a chapter collapsing to one lap), bouts per chapter (3-4), level-ups (5-7), events met (8-12), the share of runs
  reaching the boss gate (≥ 85%), the loudest voice among events met (≤ 40%), perks offered twice (0), level-up offers
  with fewer than two fight perks (0), lost runs that paid no consolation (0), minutes estimated
  **including bout time** (board 5-7; whole chapter 10-15 with the boss on the mat, using the measured medians for a
  watched bout at 2x and a hand-played bout), events seen, repeat rate per chapter and per arc (must be 0), dominated
  choices and dominated dice, objective completion rate, win rate per lap and difficulty, and any soft-lock (must be 0).

### 2.8 One effect schema and one condition schema

Revision 3 had two shapes for the same thing (a story choice's `effects: { xp }` and an event's `cost`/`gain`) and two
condition grammars (the string `"arc.complete"` and objects). Revision 4 has one of each, shared by beats, events,
tiles, objectives, perks, Desk Items and world changes, defined once in the JSON Schema and evaluated once in the
engine (`engine/story/effects.mjs`, `engine/story/conditions.mjs`).

| Effects (a list; each `{ kind, ... }`) | Fields | Notes |
|---|---|---|
| `xp`, `receipts`, `hp`, `maxHp`, `focus` | `amount` (negative = cost) | an event option's cost is its negative effects, shown first |
| `card.add` / `card.remove` / `card.copy` | `pool` or `cardId`, `count` | `card.copy` replaces rev 3's upgrade (no upgrade map; Appendix D, 19) |
| `deskItem.add` | `pool` or `id` | |
| `token.add` | `token`: `nudge`, `reroll`, `pocket`, `spareUniform` | |
| `move` | `steps` or `to` (`nearest: kind`), `die` | goes through the engine's one `move()` (§3.4) |
| `board.swap` / `board.plant` / `board.door` / `board.gate` / `board.cameo` | tiles, kind, `state`, `shift` | the board-changing events (§4.1) |
| `bout.next` | `seat` (`you` or `opponent`) with `hp`, `focus`, `hand`, `deckTop`, `equipment`, `remove`; or `assist` | applied through the `SeatPosition` fields `engine/positions.mjs` has today (an opponent who starts tired, low on Focus, or with a card stripped; you with a card in hand). A starting **status** needs a new generic seat field, reviewed as an engine rule (M3, Appendix D, 14) |
| `iou` | `effects`, `dueAt` | |
| `flag.set` / `flag.clear` | `flag` (`run.`, `arc.`; `world.` only from authored story) | |
| `event.next` | `event`, `delay`, `if` | chains |
| world-change kinds | §1.3 | only in `worldChanges` |

| Conditions (an object) | Example |
|---|---|
| `flag`, `notFlag` | `{ "flag": "arc.parry-admitted" }` |
| `allOf`, `anyOf`, `not` | `{ "allOf": [{ "storyStopsSeen": "all" }, { "lapsDone": 2 }] }` |
| `arcComplete`, `chapterWon` | `{ "arcComplete": "arc-parry" }` |
| `lapsDone`, `storyStopsSeen`, `level`, `hpAtMost`, `receiptsAtLeast` | `{ "level": 4 }` |
| `protagonistTag` | `{ "protagonistTag": "domestic" }` (tags from the fighter's data, never an ID test) |
| `worldFlag` | `{ "worldFlag": "world.invoices" }` (the only condition other modes use) |

### 2.9 IDs that survive renames, packages that replace the demo, and the spot picker

- **Renames.** `package.json` may carry `renamed: { "<old id>": "<new id>" }` for chapters, scenes, tiles and events.
  The loader rewrites saved IDs through it before validating a save; `story:check` refuses a rename that would orphan a
  saved ID without an entry.
- **A real package replacing the demo.** Grants are keyed by **canon**, not by package: a chapter's key is
  `saga:chapter:<livingDojoNode>` (or `saga:chapter:<protagonistId>:<canonId>` when a new chapter has no node), and an
  arc's is `saga:arc:<protagonistId>:<canon arc id>`. When ChatGPT's package replaces `act-one-invoices`, Parry's Gold Stars
  for chapters already won are not granted again. `tests/saga-grants.test.mjs` swaps packages and renames IDs.
- **The spot picker (dev only).** A local-development route in the Design Lab's style (internal, never in player-facing
  navigation, and not rendered by production builds, like `#lab`): load a board image, click the spots in order, drag
  to adjust, draw edges, set kinds and themes, and export `board.json`. Image generators do not place spots at exact
  pixels; this makes delivered art usable in minutes.



## 3. The chapter board

### 3.1 Shape: topologies, themed wings and board goals

A board is a **directed graph** of spaces drawn over art. It replaces v1's linear trunk with "risky" and "safe" lanes
(`story-board-gen.ts`, `story-board-stretches.ts`), which the owner rejected by name. Revision 3's single default (a
ring with one inner branch and one paid tube) was the same choice in new clothes: "the short way or the long way" and
"pay to go faster". Revision 4 replaces it with **shapes whose branches differ by what is on them**, and a **goal** on
every board so the route matters beyond the next roll.

```json
{
  "id": "community-hall",
  "topology": "hub-spokes",
  "art": "boards/community-hall",
  "start": "t00",
  "bossGate": "t15",
  "tiles": [
    { "id": "t00", "x": 50, "y": 88, "kind": "start", "exact": { "effects": [{ "kind": "receipts", "amount": 4 }], "label": "Exact landing: double lap pay" } },
    { "id": "t04", "x": 44, "y": 70, "kind": "crossroads" },
    { "id": "t07", "x": 70, "y": 60, "kind": "story", "stop": true, "scene": "parry-3.mid" },
    { "id": "t09", "x": 20, "y": 40, "kind": "bout", "wing": "dojo", "bout": { "opponentId": "DDB-CHR-CORE-012", "scene": "parry-3.broski", "onWin": "parry-3.broski-won" } },
    { "id": "t21", "x": 80, "y": 30, "kind": "witness", "wing": "archive", "objective": true },
    { "id": "t22", "x": 86, "y": 36, "kind": "door", "wing": "archive", "opensWhen": { "flag": "run.archive-key" } },
    { "id": "t15", "x": 50, "y": 12, "kind": "boss-gate", "stop": true }
  ],
  "wings": { "dojo": { "theme": "dojo", "label": "The practice mats" }, "archive": { "theme": "archive", "label": "The records room" } },
  "edges": [["t00", "t01"], ["t04", "t05"], ["t04", "t30"], ["t30", "t31"], ["t31", "t09"]],
  "objective": { "kind": "collect", "tileFlag": "objective", "count": 3, "reward": { "gate": "open" } }
}
```

- **Coordinates** are percentages over the board art (portrait, 1080 x 1920), so art and rules stay separate and any
  board can be drawn with no art. The dev-only spot picker (§2.9) writes them from delivered art.
- **Size.** 24 to 40 spaces; a lap is about 8 rolls with plain d6s.
- **Topologies** (each is a template the generator fills, and each can be hand-drawn instead):
  - `figure-8`: two loops sharing a **hub** space; each pass through the hub chooses the other loop, so a lap can be
    "the kitchen loop" or "the front-desk loop".
  - `hub-spokes`: a central loop with 2-3 **dead-end wings** (shop wing, dojo wing, archive); you go in, do the wing's
    thing, and come back out, so a wing costs rolls and pays in its theme.
  - `twin-loops`: two loops joined by a **one-way bridge**; crossing commits you to the far loop until its own exit.
  - `switchbacks`: a ladder of switchbacks with **rungs** that skip a level; each level has a different theme.
  - `hand`: any graph a writer or designer draws (at least one demo board is hand-authored: Parry's chapter 1).
- **Themes, not lengths.** Every junction's branches must differ by **wing theme or content mix**, never only by length
  or cost; `story:check` rejects a junction that fails this (ledger SM2-223). Themes set the content weights of their
  spaces: a shop wing leans shops and treasure; a dojo wing leans fights, training and the elite; an archive leans
  witnesses, story callbacks and events with clues.
- **Board objectives** (`objective`, one per chapter, in data): `collect` (land on N marked spaces, e.g. three witness
  statements open the gate early or pay a Desk Item), `unlock` (a **door** space opens when a flag is set by an event
  or a **key** space; behind it, a wing), `convert` (a key space turns a wing into its "after" theme: the archive
  lights come on and its events become clues), and `exact` (land exactly on a marked space for its bonus: exact on the
  Front Desk pays the lap bonus twice). The run strip always shows the objective and its progress.
- **Pinned bouts.** A tile may carry a `bout` override (`{ opponentId, scene, onWin, onLoss }`) so the writer can put a
  specific opponent and scene on a specific space; otherwise fight spaces draw from the chapter's list.
- **Generation.** A chapter either ships a full `board.json` or names a topology plus weights. The generator
  (`engine/story/board.mjs`) places fixed spaces first (start, story stops, boss gate, objective spaces, doors and keys,
  shops and rests at the topology's anchor slots), then fills the rest from the wing themes with the seeded `board`
  stream, under rules taken from the reference study: no elite in the first 5 spaces; a rest or shop within 4 spaces
  before the boss gate; the same special space never twice in a row; **no blank spaces** (every space pays or costs
  something).
- **Default mix for 30 spaces:** start 1, story stops 3, fight spaces 3, elite 1 (in a wing), events 8, shops 2, rests
  2, treasure 2, hazards 2, witnesses 3, crossroads or hub 1, door or key 1, training 1. The boss gate replaces one
  slot. The **docket** caps the bouts: 2 fights and 1 elite per chapter (§3.6), so a chapter holds **3 or 4 bouts**.

### 3.2 Space kinds

| Kind | Icon | On landing | On passing |
|---|---|---|---|
| `start` (Front Desk) | flag | heal 3 | **lap bonus**: +1 lap, heal 3 or +4 XP (choice), event pools step up one rarity tier. Exact landing: the bonus twice |
| `bout` | crossed fists | a fight (Bout card, §3.6) while the docket has room; after that, or once won, it becomes `training` | none |
| `elite` | brass fists | a harder fight (+1 difficulty step), pays a rare perk pick or a Desk Item choice of two | none |
| `boss-gate` | torii/gate | closed: "Gate closed: 1 story stop and 1 lap to go" (no cost; text from the engine); open: the boss bout | **forced stop** once the gate is open (the chapter ends here) |
| `event` | ? | draw from the event deck (§4) | none |
| `shop` | vending machine | the shop (cards, Desk Items, heals, removal, copy), priced in Receipts | glance: shows today's stock in the side strip |
| `rest` | teacup | Thursday Dinner (heal 12) or the Practice Dummy (copy a card or +6 XP) | none |
| `training` | dummy | spar: +XP for a shown HP cost, no bout (what a used fight space becomes) | none |
| `story` | ink star | plays its scene when open and unseen; after it is seen: a Night Book line and +2 XP | **halts the peg** while its scene is open and unseen: the scene plays and **the move resumes** with the pips left |
| `treasure` (Supply Closet) | box | pick 1 of 3: card, Desk Item, or Receipts | none |
| `hazard` | caution sign | a small cost with a choice (pay 3 HP or 3 Receipts), shown on the tile before you roll | toll: -1 Receipt (shown) |
| `crossroads` / hub | split arrow | choose a branch for the rest of this move and pick up a nudge token | choose the branch (the move pauses) |
| `shortcut` (pneumatic tube) | tube | pay the shown cost to jump to the tube's exit (a themed wing, not just "ahead") | none |
| `witness` | eye | a witness from the chapter's cast offers an assist for the next bout (+1 Focus or a loaner card); objective statements | wave: +1 XP |
| `door` / `key` | door / key | a closed door is a wall with a label ("opens when the archive key is found"); a key sets the door's flag | none |

Landing effects are the main ones; about 20% of spaces also act on **passing**, so small rolls still pay and the board
feels alive. Passed spaces get a pencil tick; landed spaces get a full ink stamp with the outcome. Together they make
the board the authoritative record of the chapter (the outside UX review's main complaint was "the map is decorative
and the text is the game").

### 3.3 Dice: decisions before and after the throw

- **The tray.** The player owns a dice tray (two plain d6 at the start; perks, shops and Desk Items add build dice).
  **Before each throw** the player picks **which two** dice to throw (a pre-roll decision with the board in view);
  with only two in the tray, the pick is skipped.
- **Roll two, keep one.** Both landing spaces light up with their icons before anything moves; the player taps one.
  With two d6 the chance that one of them reaches a chosen space 1-6 steps ahead is 11/36 (31%), against 1/6 with one
  die, so steering is real but not free.
- **The pocket die.** Instead of discarding the unkept die, the player may **pocket** it (one slot; perks add a second).
  On a later turn the pocketed face can be played **instead of** throwing. Pocketing is how you set up an exact landing
  or reach a door two turns from now.
- **Tokens.** *Nudge* (±1 to the kept die; earned from crossroads, perks and events; cap 3); *Reroll* (re-throw both;
  1 per chapter, as v1's `rerollsPerRun`, more from perks and Desk Items). Tokens are run-only, earned in play, never
  bought with money, never on a timer.
- **Exact landings pay.** The Front Desk, objective spaces and some event spaces carry an `exact` effect for landing
  with no pips left over (shown on the tile), which makes small dice and the pocket worth having.
- **Dice are build pieces with trade-offs, never strictly better.** `dice.json` defines faces: *Slow die*
  (1,1,2,2,3,3: more spaces landed, more events and passing pay, slower to the gate and the wings), *Sprint die*
  (3,4,4,5,5,6: reaches wings and the objective, but fewer events and fewer passing pays), *Third die* (throw three,
  keep one, but no pocket that turn), *Loaded die* (one chosen face, once, then it becomes a plain d6). The sim reports
  each die's win rate, XP and objective rate per chapter; `story:check -- --sim` fails a die that is better on every
  measure than another (ledger SM2-229). The engine reads faces generically and never branches on a die ID.
- **The wheel is a mover too.** A die of `type: "wheel"` has **segments** instead of faces, in data:
  `[{ "label": "Move 1-3", "move": { "range": [1, 3] } }, { "label": "Move 4-6", "move": { "range": [4, 6] } },
  { "label": "Jump to the nearest event", "move": { "to": { "nearest": "event" } } },
  { "label": "Choose any space 1-6", "move": { "choose": [1, 6] } }]`. Segment sizes are the real odds; the result is
  drawn from the seed first and the wheel animates to it with no fake slow-down near the best segment. The wheel is a
  build piece (a perk or Desk Item puts it in the tray) and the gamble wheel in events uses the same component.
- **No empty taps.** When the two choices are equivalent by the engine's descriptor (same space, or same kind with the
  same landing and passing effects and no exact bonus, and pocketing does not change anything), the peg moves without
  a tap and the reason shows for a moment ("Both land on ? events"). The equivalence test is the engine's
  (`legalActions` returns one action), never the app's.

### 3.4 Moving: one `move()` for everything

- **One path.** Every movement (the kept die, the pocket die, the wheel, an event that moves the peg like G15 or G31, a
  shortcut, a hazard push-back) goes through the engine's single `move(state, { steps | to | choose })`. It walks edge
  by edge, applies passing effects, pauses at crossroads, **halts at an open unseen story stop and at an open boss
  gate**, and returns the log the app animates. An event can never skip a forced stop or jump the gate.
- **Halt, scene, resume.** At an open, unseen story stop the peg halts, the scene plays, and **the move resumes with the
  pips that were left** (the scene is now seen, so it does not halt again). No pips are thrown away. At an open boss
  gate the move ends: the boss bout starts.
- **Animation.** The peg hops **space by space**: die tumble (300 ms), result shown beside the die, hops at 120-150 ms
  each, stop, space reveal: **under 1.2 seconds** for a move of up to 6 (a story halt pauses the clock). Under reduced
  motion the die face shows at once, the peg appears at its stop with a stamp, and the space card opens.
- **Crossroads mid-move** pause the peg and ask for a branch (both branches show their next 3 spaces and their wing
  theme).
- **Direction** is always forward along edges; shortcuts and `move.to` are the only jumps. Hazards may push the peg back
  1-2 spaces (shown on the tile).
- The camera follows the peg until the player pans by hand, then stays put until the next roll (kept from the Dec 7
  plan).

### 3.5 Laps, mutations and the end of a chapter

- Passing the Front Desk is a new **lap**. Each lap: event draws step up one rarity tier, and the board **mutates** from
  data (`laps.mutations`, with topology defaults), at least three changes a lap, each announced on the board with a
  stamp: a shop **restocks**; a **door** opens or closes; a **story tile moves** to its next anchor (so the next scene is
  somewhere new); a visited event space becomes a **Carbon challenge** (an optional bout that pays a card pick and does
  not use the docket) or a **cameo** space planted by an earlier event; a won fight space becomes **training**.
  Revision 3's "visited fights become calmer" is dropped: it made the board duller each lap.
- **Story stops open lap by lap.** Each story stop has `opensOnLap` (default: the first two on lap 1, the pre-boss on
  lap 2). A story tile whose scene is not open yet shows "opens on lap 2" and acts as a Night Book space.
- The **boss gate opens** when the chapter's `gateOpens` condition is met. The default is
  **`allOf`: all story stops seen and two laps done** (revision 3's `anyOf` let a chapter end after one lap: all three
  stops are forced and were all seen on lap 1). A board objective may open it early only if the writer says so in data.
  From then on it is a forced stop, so the chapter always ends within one more lap. The sim fails a chapter that ends
  in one lap on any seed (ledger SM2-226).
- `laps.max` (default 3) is a soft cap: at the start of the last lap the gate is open whatever happens, and the strip
  says "Final lap".
- **The boss bout** is the chapter's set piece: the pre-boss scene plays on the VS screen as a scene card (not over
  turn one), then the bout runs as the protagonist on the real mat, at the run's HP, deck and kit. `onWin` or `onLoss`
  plays after.
- **Win:** the chapter is filed; the receipt shows; first-clear rewards are granted once; the Living Dojo node is
  filed when the chapter has `livingDojoNode`.
- **Loss:** a Spare Uniform (1 per chapter) retries the boss at half HP. Without one, the chapter run ends: story stops
  seen stay seen (the story never re-locks), XP earned becomes the run receipt's "lessons" line, and **Retry chapter**
  starts a new seed. A loss is never wasted (M1.5): it pays a **consolation** (§6.1a): a share of its XP as a head start
  on the next try, a Spare Uniform for that try when the boss was reached, a shard toward the next Gold Star, and the
  chapter's Torn Page.

### 3.6 Bouts on the board

- **Three or four bouts a chapter.** The docket is 2 fights and 1 elite (the elite sits in a wing, so skipping it is a
  route choice), then the boss. With bouts at about a minute watched at 2x and 3-5 minutes on the mat, a chapter is
  5-7 minutes of board and 10-15 minutes in all with the boss on the mat (Q7). The sim's minutes include bout time.
- Every fight space opens the **Bout card** (S9): both fighters' sprites, the opponent's deck (each card inspectable),
  the odds "if your agent fights" in brass, the HP you should expect to lose, and the pay printed on each button:
  **Fight it myself** (the real mat), **Watch** (the Ladder's bout reel with Take over), **Quick-file** (resolve now).
- **Quick-file is for easy fights.** It is offered only for routine fights whose odds are **at least 75%**, and pays
  **half XP** (the rest of the pay is unchanged). **Elites and the boss never Quick-file**: they go to the mat or to
  Watch, so growth meets the player in a real bout.
- **Seat 0 is always the arc's protagonist, on a Story loan** (§1.1). The **setup is the engine's**: revision 3 reused
  `app/story-bouts.ts` "unchanged", but that file holds rules (`RULES.eliteHpBonus`, the `act-elite` branch, the win
  heal, Desk Item grants). Revision 4 moves the bout setup math into `engine/story/chapter-run.mjs`
  (`boutSetup(state, tileId) -> { opponentId, opponentHp, difficulty, seed, seats: [position, position] }`): opponent
  HP and difficulty from the chapter's `bouts.scaling` table by **run level and lap**, the elite step, the kit turned
  into a `SeatPosition` through `engine/positions.mjs` `applyPosition`, and the win heal and rewards in `step()` after
  the result. The app only **launches** what the engine describes and files the result back as an action.
- **Scaling.** `content/story/scaling.json` maps (run level, lap) to opponent HP and difficulty steps per act. Targets,
  checked by the sim: routine fights won about 80% watched at an even build, the elite about 60%, the boss about 55%
  at the expected level (50-65% band), with win rates per lap in band so growth neither trivialises lap 2 nor stops
  mattering.
- **Odds come from the engine.** `engine/story/odds.mjs` plays the bout on a **fixed seed set** (24 seeds) with the
  bot policy and returns win rate and expected HP lost. The app runs it in a Web Worker, caches it per
  (run-state hash, opponent, printing), and precomputes the next likely bout while the player reads a card. Budget:
  **≤ 150 ms** on the phone profile (cache hit ≤ 5 ms). The level-up odds delta (§5.1) uses the same cache.
- Launch and return reuse v1's pipeline: `queueLaunch` → the mat → `noteFinishedBout` → the event verdict →
  `fileFinishedBout` → back to the board in one tap, peg where it was, result stamped on the space.

## 4. Events

### 4.1 Event data

```json
{
  "id": "ev-laminator-warm",
  "title": "The Laminator Is Warm",
  "rarity": "uncommon",
  "kind": "choice",
  "tags": ["office", "deck"],
  "art": "events/laminator",
  "delivery": "sticky_note",
  "text": [{ "delivery": "sticky_note", "text": "LAMINATOR IS ON. DO NOT LAMINATE YOUR LUNCH. (Again.)" }],
  "requires": { "notFlag": "run.laminator-jammed" },
  "options": [
    { "label": "Laminate a card", "effects": [{ "kind": "receipts", "amount": -3 }, { "kind": "card.copy", "count": 1 }] },
    { "label": "Laminate your badge", "effects": [{ "kind": "hp", "amount": -2 }, { "kind": "xp", "amount": 4 }, { "kind": "flag.set", "flag": "run.laminator-jammed" }] },
    { "label": "Wave the laminator at the opponent", "requires": { "protagonistTag": "domestic" },
      "effects": [{ "kind": "bout.next", "seat": "opponent", "focus": -1 }] },
    { "label": "Walk away", "walkAway": true }
  ],
  "next": [{ "event": "ev-laminator-repair", "delay": { "laps": 1 }, "if": { "flag": "run.laminator-jammed" } }]
}
```

- **One effect schema** (§2.8): an option is a list of effects; negative amounts are its cost and show first, as icons,
  before you choose. Unknowns are written as such ("a random card from the Market, common or better").
- **Every event has a walk-away** option that costs nothing (the validator enforces it).
- **Deliveries vary.** `delivery` is one of `night_book`, `memo`, `sticky_note`, `overheard`, `cast` (a character
  speaks, with a sprite or bust from the chapter's cast or `speakers.json`), `minutes`, `bulletin`, `receipt` (the till slip or
  invoice itself, read off the paper). `story:check` fails a chapter whose own pool gives one voice more than 40% of
  its events (a warning for the act and global pools), and the sim fails a chapter when one voice is over 40% of the
  events actually met. The Night Receptionist's voice stays for the Night Book, not for everything.
- **Protagonist-aware options** use data tags: `requires: { protagonistTag: "domestic" }` reads the fighter's tags
  (Parry's `pageStyle` is `domestic` today), never an ID. An option hidden by its tag is simply not shown.
- **Event kinds:** `choice`, `gamble` (odds shown, wheel), `trade` (pay a card, HP or Receipts for something), `rest`,
  `shop`, `cameo` (a character from another arc appears; reads world flags), `challenge` (a Kata Problem tile),
  `curse` and `cleanse`, and three new kinds that make events matter beyond numbers:
  - `board` events change the board: swap two spaces, plant a hazard, open or close a door, move the boss gate up to 3
    spaces later (never earlier than the story allows), put a cameo on a space for a later lap;
  - `bout` events change the next bout through `bout.next` (an opponent who starts tired or with a card stripped; you
    with a card in your opening hand, or a witness assist);
  - `multi` events run in steps (each step a small choice, with the previous step's result shown), up to 3 steps.
- **At least half of every pool has a non-numeric effect** (board, bout, chain, move, door, cameo, token, card): a
  `story:check` warning below 50%.

### 4.2 The event deck

- Three pools layered: the chapter's own (**at least 12**, at least 6 marked `replayOnly`, which are drawn only on a
  second or later run of that chapter), the act's (20-30) and the global pool (60 in the demo, Appendix A). Draw mix
  50 / 30 / 20 by default (`chapter.events.mix`). A first run draws from the first-run half of the chapter pool, so
  replays meet new chapter events, not just reshuffled ones.
- **No repeats within a chapter**, and **no global or act event repeats within an arc** (the arc run keeps a drawn set;
  a pool that runs dry refills from the least recently seen). Revision 3 only avoided repeats inside a chapter, so the
  same global events came back chapter after chapter.
- **A per-save seen ledger** counts every event seen across **all** chapters and arcs and down-weights recent ones
  (weight halves per recent sighting, back to full after 3 chapters unseen), so replays and later arcs feel new.
- Rarity weights: common 60, uncommon 28, rare 10, legendary 2. A **pity counter** guarantees at least one uncommon or
  better per lap. Each lap steps the tier up by one (lap 2 draws as if one tier richer). Rarity shows in brass.
- **Lots of events: 8 to 12 a chapter run** (the M1 review measured about 4). About a quarter of spaces are events;
  **quiet landings deal an event** instead of a small flat payout (a story stop already seen or not open yet, a closed
  boss gate, a witness, a door: `rules.eventLandings`); and **noticeboards** (a space whose `passing` holds
  `{ "kind": "event.draw" }`) deal one as the peg goes by, halting it like a story stop and resuming with the pips
  left (an event there that moves the peg by steps adds them to the pips left; one that sends it to a space replaces
  the walk). The sim band is `events: [8, 12]` on the median.

### 4.3 Chains and later consequences

- `sets` and `requires` (flags), plus `next: [{ event, delay: { spaces | laps }, if }]` put a follow-up into the deck
  later in the same chapter or the arc.
- **IOU slips:** an effect with a due trigger (`dueAt: "nextBout" | "lapStart" | "bossGate" | "chapterEnd"`). IOUs pin to
  the run strip as slips, so a consequence is never hidden; tapping one shows when and what.
- Flags with the `arc.` prefix last for the arc (so Chapter 1's choice can change a line in Chapter 3's boss intro);
  `run.` flags last for the chapter; `world.` flags are set only by authored story (§1.3).

### 4.4 Fairness rules (checked by the validator and the sim)

- No single option swings at random between "great" and "run-ending" (a gamble's downside is capped at 6 HP or 5
  Receipts and never ends a run by itself).
- Gambles show their odds; the wheel's segments equal them.
- Every movement effect goes through `move()` (§3.4), so no event skips a story stop or the gate.
- The sim flags any option chosen by the auto policy more than 85% of the time across 200 seeds as "dominant" for
  review.
- Random events read canon flags for callbacks but never write canon.

### 4.5 Chapter events

Each chapter adds at least 12 events from its script (the writer delivers them with the chapter; at least 6 marked
`replayOnly`). For the demo they come from today's data: the 9 incidents and 34 encounters in
`content/story/story-mode.json` are converted into the act pool (their `availableAfter` gates become `requires`), and
each demo chapter gets 12 events written for its board, themed to its wings (first drafts go to the owner for
approval, per the phase rules). The M1.5 slice ships with 20 events in all (12 for Parry's chapter 1 and 8 global).

## 5. Growth inside a chapter

### 5.1 XP and levels

- XP from fights (10), the elite (16), the boss (0: the chapter ends), events (2-6), training spaces, witnesses and lap
  bonuses.
- Levels come fast early and slow later: thresholds 8, 20, 34, 50, 68, 88, 110. A typical chapter reaches level 5 to 7,
  so **5 to 7 level-ups**, about one every three rolls (revision 3's 8-10 picks in about 20 rolls was a modal every
  two rolls). Fewer picks, bigger perks.
- **Pick 1 of 3** perks, **never the same perk twice in a chapter** (an offered perk is spent, taken or not; the demo
  has 51 perks with rarities, so a chapter's 5-7 level-ups always show new faces). **At least two of the three options
  are bout-relevant** (they change HP, Focus, the deck, the
  opening hand, equipment or a witness assist), so growth meets the player on the mat; at most one is a board perk
  (dice, nudges, shop, see-ahead). Offers are drawn with the seeded `offers` stream: commons only at levels 1-2; after
  two picks with a shared tag, offers lean 2:1 toward that tag (the Dec 7 archetype meter, kept). One **reroll of the
  offer** per chapter.
- **Every pick shows its boss-odds change**, from the engine's odds cache (§3.6): "+4 max HP: boss 48% → 55%". A board
  perk shows "(board)" and its board effect instead.
- **Stronger versions.** A perk with `unlock` opens once its condition holds and is offered as a guaranteed fourth
  option on the next level-up: `{ "perks": ["perk-thick-skin"] }` is an **upgrade** (Thick Skin II),
  `{ "perks": ["perk-pep-talk", "perk-scouting-report"] }` a **synergy** of two perks that combine into a stronger one
  (Game Plan), `{ "tag": "guard", "picks": 2 }` a **Mastery**. `stacks` is retired.
- **Synergy sets you can see.** Perks carry tags; the level-up card shows the tag meter and what the next pick of a
  tag unlocks. **Mastery:** two picks with the same tag unlock that tag's capstone as a guaranteed fourth option on the
  next level-up (declared in `perks.json`, e.g. Guard → "Unbreakable": +6 max HP and start every bout with Guard
  equipment). Desk Item sets (§5.3) are the second synergy layer.

### 5.2 Perks are run modifiers, as data

Every perk is a list of **run modifiers** the engine already knows how to apply. No perk names a card in code; cards in
perks are Catalog IDs in data, checked to exist in both printings' pools.

| Modifier | Applied where | Engine path |
|---|---|---|
| `maxHp`, `hp`, `focus` | the next bouts' seat 0 | `positions.mjs` `maxHp`, `hp`, `focus` |
| `card.add` (from a pool), `card.remove`, `card.copy` | the run deck | `positions.mjs` `deck`, `remove`; **copy** adds one more copy of a card already in the run deck (revision 3's upgrade needed a `content/story/upgrades.json` map for both printings that does not exist and nobody owned; dropped) |
| `openingHand`, `firstDraw` | the next bout's opening | `positions.mjs` `hand`, `deckTop` |
| `equipment` | the next bout | `positions.mjs` `equipment` |
| `dice`, `nudge`, `reroll`, `pocket`, `shopDiscount`, `lapBonus`, `seeAhead` | the board (at most one of three options) | `engine/story/board.mjs`, `dice.mjs` |
| `healOnWin`, `xpBonus`, `receiptBonus` | the chapter run | `engine/story/chapter-run.mjs` |

Effects that would need new rules on the mat (for example "+1 damage on your first Attack") are **out of scope for
M1-M2b**; if wanted later, they arrive as a generic, data-declared seat modifier in the engine, reviewed like any other
engine rule. This keeps the mat's contract untouched in Phase 1.

### 5.3 Cards, Desk Items, HP

- **Cards:** the chapter starts from the protagonist's starter deck (the fighter's own deck on the real mat). Picks add
  Market cards from the run's printing; removal and copying are perks, shop items and rest options. The Deck drawer
  shows faces grouped by type, with "added this chapter" marks.
- **Desk Items are relics.** The 6 v1 Desk Items stay; the pool grows to 24 (half change how you play, e.g. "Laminated
  Badge: hazards cost Receipts instead of HP"), plus 4 Liabilities (a cost with an upside). **Sets:** two related items
  unlock a named bonus (≥ 6 sets). Cap 5 per chapter, as v1's `deskItemCap`.
- **HP** carries between spaces and bouts within the chapter (v1's win-heal of 50% of HP lost stays). It resets at the
  start of each chapter (Q4).
- **Receipts** are the run's money (from fights, events, treasure); spent in shops, shortcuts and some events. They do
  not leave the chapter.

## 6. Rewards and meta

### 6.1 Gold Stars

- Granted through the career reward pipeline as `{ kind: "forgeMaterial", id: "gold-star", amount, for }`,
  where `for` is `"protagonist"` (Gold Stars are credited to that fighter, for the Forge's permanent upgrades) unless the
  Forge team decides Gold Stars are a shared pool (Q1). Story Mode never spends Gold Stars; the Forge does.
- **First clear only**, keyed by **canon**, not by package (§2.9): `saga:chapter:<livingDojoNode>` and
  `saga:arc:<protagonistId>:<canon arc id>`, so replays, reloads, renames and a real package replacing the demo never
  grant twice (`grants` ledger in the Saga save; `tests/saga-grants.test.mjs`).
- Proposed amounts (Q1): chapter first clear 2; arc complete 6 (a 4-chapter arc pays 14 in all); Crossed Paths chapters
  +1. The amount shows on the arc and chapter screens before you start. Gold Stars are credited to the protagonist even on
  a Story loan (the Forge decides what a Gold Star for an unowned fighter does; Q1).
- Gold Stars come from Story Mode only in solo play; they never count in fair or shared modes (the Forge's rule).

### 6.1a Consolation: a lost chapter still pays

Every lost run ends with a consolation (`engine/story/consolation.mjs`, numbers in `rules.consolation`), shown on the
receipt and filed by the Saga:

- **Head start:** a quarter of the XP earned in that try (at least 1, at most 24; the head start it began with is not
  counted again) is kept on the chapter; the next try starts with it, so it can level up before the first roll.
- **Retry token:** a run that reached the boss earns one extra Spare Uniform for the next try.
- **Gold Star shard:** one shard toward the protagonist's next Gold Star (the chapter's own first-clear material), at
  most 2 from one chapter and none once it is cleared; 3 shards pay one Gold Star through the career pipeline, keyed
  `saga:shards:<protagonistId>:<material>:<n>` so it pays once. A lost run carries its identity (seed and action
  count), so filing the same run twice (a reload) pays one shard, not two.
- **Torn Page:** the chapter's `consolation.tornPage` (`{ id, title, text }`, written with the chapter) goes on the
  Corkboard.

A win clears the head start. The sim fails a chapter if any lost run paid nothing.

### 6.2 Other career rewards

Chapter and arc rewards may carry any existing career reward (`booster-ticket`, `unlock-character`, `unlock-boss`,
`unlock-edition`, cosmetics through their existing records). World Changes use the same pipeline (§1.3).

### 6.3 What carries between chapters of an arc

- **Keepsake:** at the end of each chapter, keep one Desk Item (from the ones you hold) as the arc's Keepsake; it starts
  the next chapter with you. Only one at a time.
- **Arc flags** (`arc.*`) from story choices.
- **One card:** keep one card you added this chapter (it joins the next chapter's starting deck).
- Not carried: HP, level, perks, Receipts, tokens (a fresh roguelike build each chapter, with a small thread through).
- Arc progress, chapter stars, story seen, Corkboard finds and Night Book entries are permanent.

### 6.4 The run receipt

Every chapter ends (win or loss) on a printed receipt (S13): rolls, laps, spaces visited, the route inked on a mini
board, fights and how each was played (watched, hand, quick-filed, taken over), level and perks, Mastery, events and
choices, IOUs settled, Desk Items, Gold Stars granted, and the seed as a Case Number that replays the same chapter. Past
receipts live under Story → Receipts (last 20).

### 6.5 Coming back (never nagging)

- Home's Continue card shows the arc cover, chapter, lap, HP and level, and "Next on the docket".
- **Night Shift** (M4): one seeded chapter board a day, the same for everyone, with an archive; no streak to lose.
- **Arc Ledger:** every arc's chapters with their Gold Stars and best receipts.

## 7. Auto-play

- **Auto-roll** (setting, off by default): rolls for you and keeps the die only when the choice is trivial (the engine's
  `legalActions` offers one move). With **Auto-steer** also on, it keeps the die by a published policy (objective space,
  then story stop, then rest when HP is under half, then event, then treasure, then fight) and shows "Auto-steer kept ⚃
  (rest)" for a moment. The policy lives in `engine/story/sim.mjs` and is the same one the sim uses.
- **Rules never live in the app.** The auto-steer policy, the "no empty taps" equivalence, the gate text ("1 story stop
  and 1 lap to go"), shop prices, Quick-file eligibility, odds and every number on a card come from the engine's
  `legalActions(state)` and `describe(state, target)` descriptors. `tests/saga-no-rules-in-app.test.mjs` fails if an
  `app/saga-*` file imports a rules constant or computes a price, an odds figure or an equivalence.
- **Auto-resolve trivial spaces:** passing effects, read story stops, lap bonuses with one option, and Gold Stars.
- **Never auto-chosen:** story choices, event options, level-up picks, shop purchases, Keepsakes, crossroads and hubs,
  the pre-roll tray pick when the tray holds build dice, pocketing, elites and the boss. Auto-play always stops there.
- **Bouts:** Watch (Ringside, built on the Ladder's bout reel and `EngineSession`), **Take over** at any beat on the real
  mat with the exact state, **Hand back** from the mat; speeds 1x, 2x, 4x and Skip; Quick-file for routine fights at
  75% odds or better (half XP).
  Per-kind defaults are remembered (fights Watch at 2x, elites 1x, the boss: ask).
- Stopping auto-play is always one tap (the Roll button becomes Stop while it runs).

## 8. Engine and app architecture

### 8.1 Engine (framework-free, deterministic)

```
engine/story/
  streams.mjs        named seeded sub-streams: stream(seed, name, counter) -> Rng; names: board, dice, events, offers, shop, bouts
  package.mjs        loads a package object (already parsed JSON) into an indexed, frozen form
  package-check.mjs  every validation rule in §2.7; returns { errors, warnings } as plain sentences
  conditions.mjs     the one condition evaluator (moved from app/story/classic-story-data.ts conditionMet; §2.8)
  effects.mjs        the one effect applier (§2.8), shared by beats, events, tiles, perks and objectives
  board.mjs          board from data or topology template; move() (the only mover), forced stops, laps, mutations,
                     objectives, doors and keys
  dice.mjs           trays, faces, wheel segments, pre-roll pick, keep-one, pocket, nudges, rerolls
  events.mjs         the layered event deck, rarity, pity, chains, IOUs, arc no-repeat set, per-save seen ledger
  growth.mjs         XP, levels, offers (>= 2 of 3 bout-relevant), perks, Mastery, run modifiers -> a bout position
  chapter-run.mjs    the state machine: createChapterRun, legalActions, describe, step, replay, boutSetup
  odds.mjs           bout odds on a fixed seed set (win rate, expected HP lost), pure; run in a Web Worker by the app
  world.mjs          world changes: reveal -> effects (idempotent), as a list of grants and flags for the app to apply
  sim.mjs            the auto policy and batch simulation for story:check --sim (bands in §2.7)
engine/world-flags.mjs  the one reader of world state for every mode (worldFlags, worldVariant), framework-free
```

- `step(state, action) -> { state, log }` is pure. `log` is the list of things that happened (die faces, hops, stops,
  draws, grants) that the app animates; the app never computes rules.
- **Determinism:** every random draw comes from `streams.mjs` keyed by stream name and a per-stream counter, so
  choosing event option A or B never shifts later dice; a chapter replays identically from `(packageVersion, seed,
  actions[])`. Bout seeds come from `(seed, spaceId, attempt)` as in v1.
- **No ID branching:** the engine reads kinds, tags, numbers and conditions; content names IDs.

### 8.2 App (thin)

| Module | Role | From v1 |
|---|---|---|
| `app/story/story-home.tsx` | S1 Saga spine in the Story tab of the mobile shell (`app/shell/site-navigation.ts`, `mobile-pages.css`) | replaces `story-mode-page.tsx`, `story-act-map.tsx`, `story-act-screen.ts` |
| `app/story/story-arc.tsx` | S2 arc screen, S14 arc complete | new |
| `app/story/story-board.tsx`, `saga-board.css` | S4 board: SVG tile layer over the art, roving focus, list view | replaces `story-board.tsx` |
| `app/story/story-dice.tsx` | S5 dice tray, keep-one, tokens | replaces the v1 spinner |
| `app/story/board-token.tsx` | the peg (kept; gains a reduced-motion rule in `board-token.css`) | kept |
| `app/story/story-sheet.tsx` | S6-S9 bottom-sheet cards (event, level-up, shop, bout) | replaces `story-space.tsx` (handlers reused) |
| `app/story/story-stage.tsx` | S12 third-person scene player, persistent Skip | rebuilt from `story-runner.tsx` |
| `app/story/story-strip.tsx` | run strip on the board and on the mat (S11) | replaces `story-run-panel.tsx` |
| `app/story/story-receipt.tsx` | S13 receipt | new |
| `app/story/story-store.ts` | Saga save, migration from v1, grants ledger | beside `story-mode-store.ts` |
| `app/story/story-assets.ts` | asset resolver and placeholders (§2.6) | uses `fighter-sprites.ts`, `pose-sequence.ts`, `card-art.ts` |
| `app/story/story-launch.ts` | launches the engine's `boutSetup` as the protagonist (no rules of its own); reuses `story-launch.ts`, `launch-queue.ts`, `finished-bouts.ts`, `match-verdicts.tsx` | adapted; `story-bouts.ts` rules move to the engine |
| `app/saga-odds-worker.ts` | runs `engine/story/odds.mjs` off the main thread; cache per (run-state hash, opponent, printing) | new |
| `app/saga-spot-picker.tsx` | dev-only board spot picker (§2.9), Design Lab style; not in production builds | new |

Kept as they are: `story-night-book*`, `story-drawers.tsx` (Corkboard, Record, Deck; they read the archive key, §8.3),
`story-finale.ts`, `story-hearing.tsx`, `story-coda.tsx`, `run-kit.ts`, `bout-reel*`, `quarterly-coaching.ts`,
`fighter-sprites.ts`.

### 8.3 Saves: v2 shape and carry-over

- **Saga key** `paper-fu:paper-fu-story-saga-v1`:
  `{ version: 1, revision, packageId, packageVersion, arcs: { [arcId]: { chapters: { [chapterId]: { won, bestReceipt } }, keepsake, card, flags } }, world: { revealed: [], applied: [] }, run: { arcId, chapterId, seed, actions: [], snapshot }, arcRun: { drawn: [] }, grants: { [canonKey]: true }, seen: { events: {...} }, receipts: [] }`.
- **Archive key** `paper-fu:paper-fu-story-archive-v1`: the permanent collections that v1 keeps inside its
  own key (`app/story-mode-types.ts` `StoryProgress`: `corkboard`, `nightBook`, `recordAdded`, `rulingsFiled`,
  `finale`, plus `witnessesHelped`, `gratitude` and Claims Cleared). Revision 3 said the v1 key is "read, never
  written" **and** that these "keep living where they are", which left v2's new finds nowhere to go. Revision 4: on
  first v2 load these collections are **copied** into the archive key; on **every** load they are **union-merged** from
  the v1 key (so anything an old tab wrote is absorbed, never lost); v2 writes new finds only to the archive; the
  drawers read the archive. Sets merge as unions, `finale` merges field by field (`bossWon` and `codaSeen` by OR,
  `presented` by max), `nightBook.seenScenes` through the scene `legacyIds` map.
- **The v1 key stays read-only** to v2, so an old tab can never destroy a v2 save and v2 never trusts what an old tab
  wrote beyond the union-merge.
- **v1 act progress into the Saga** (a mapping table in `content/story/saga-migration.json`, data, not code):
  - each v1 chapter won marks the Saga chapter with the same `livingDojoNode` as won (no Gold Stars retroactively unless the
    owner says so, Q3);
  - an arc whose chapters are all won is marked complete;
  - v1 acts beyond the demo (Acts II-VI unlocked, chapters won there, the hearing kit) appear on an **Archive shelf** on
    the Saga screen: each filed act as a closed case file with its chapters won and records, ready to become playable
    arcs when their packages land. A v1 player deep in Act III sees their progress on day one.
- **The run** is stored as **seed + action log** plus a snapshot for fast load: small (budget ≤ 8 KB mid-chapter) and
  exactly replayable.
- **Package changes.** When the package version changes, the log is not replayed; the snapshot is **validated against
  the new package** (every tile, event, scene and perk it names must exist after the `renamed` map). If it fits, the
  run continues; if not, the run closes with a **"Case reassigned"** receipt (what you had, what you earned), all
  grants already made are kept, and the chapter can be started fresh.
- **Two tabs.** Every Saga write carries `revision + 1`; a write whose base revision is older than the stored one is
  refused, and a `storage` event listener reloads the newer save in the other tab with a toast ("Updated from another
  tab"). `tests/story/story-store.test.mjs` runs two writers.
- **Export, import and sync.** The Saga, archive and prefs keys are registered with the save export/import and with the
  Platform team's cloud sync list (one registry entry each); `tests/save-export.test.mjs` round-trips them.
- **A v1 run in progress** is closed with a "Case closed early" receipt; its Desk Items become the starting Keepsake
  offer of the next v2 chapter (Q3).
- **Preferences** (auto-roll, auto-steer, speeds, fast animations, sound) live in `...paper-fu-story-prefs-v1` (as the
  Dec 7 plan).
- Tests: `tests/saga-migration.test.mjs` (v1 mid-run, v1 finished, finale kit, empty, corrupt, deep Act III, archive
  union-merge with an old tab's writes, seen scenes, package version bump), `tests/saga-grants.test.mjs` (granted once
  across reloads, replays, renames and a package swap), `tests/saga-loan.test.mjs` (zero owned fighters).

### 8.4 Performance budgets

Measured with `npm run measure:story` (phone profile: iPhone 13, 4x CPU, Fast 3G, median of 5;
`docs/story-mode-v2-performance.md`), with the journey updated to the Saga.

| Budget | v1 | M2a | M4 |
|---|---:|---:|---:|
| JS gzip to an interactive board | 808.2 KB | ≤ 340 KB | ≤ 300 KB |
| CSS gzip to the board | 120.2 KB | ≤ 55 KB | ≤ 45 KB |
| Match runtime fetched before the board | 2,777 KB | 0 | 0 |
| Cold: first contentful paint / board interactive | 6,220 / 9,434 ms | ≤ 4,000 / ≤ 5,500 ms | ≤ 3,500 / ≤ 4,500 ms |
| Warm: board interactive | 5,873 ms | ≤ 3,000 ms | ≤ 2,500 ms |
| Board art (portrait webp) and first sprites before interactive | none | ≤ 260 KB | ≤ 220 KB |
| Roll → space revealed (motion on) | none | ≤ 1.2 s | ≤ 1.2 s |
| Peg hop: frame rate / longest frame | 51.6 fps / 117 ms | ≥ 57 / ≤ 50 ms | ≥ 58 / ≤ 33 ms |
| Engine `step` (node, desktop) / replay of a 300-action chapter | none | ≤ 2 ms / ≤ 80 ms | ≤ 1 ms / ≤ 50 ms |
| Saga save mid-chapter | 5.15 KB (v1 run) | ≤ 8 KB | ≤ 8 KB |
| Bout odds (worker, phone profile) / cache hit | none | ≤ 150 ms / ≤ 5 ms | ≤ 150 ms / ≤ 5 ms |
| VS screen scene card image | 378 KB (median illustration) | ≤ 30 KB | ≤ 30 KB |
| Open Story tab → first roll | 17 taps / 23.2 s to the first fight (v1) | ≤ 4 taps / ≤ 8 s | ≤ 3 taps / ≤ 6 s |
| Won bout → board's next action | 4 taps / 12.4 s | ≤ 1 tap / ≤ 3 s | ≤ 1 tap / ≤ 3 s |

## 9. Art and asset requests

The full list, with sizes, formats, file names, paths and order of delivery, is `docs/story-mode-asset-requests.md`.
The short version: portrait backdrops per location (1080 x 1920 webp), one board sheet per chapter (or a tile set),
reference art for icons, dice, wheel and pegs (we draw the shipped SVGs), event illustrations, title cards for the cut
4th chapters, arc covers, dialogue poses and expressions beyond the 32 combat poses, busts for the `speakers.json` cast,
sprites for the fighters without them (Steve first), and UI frames. The writer sends 2x PNG; `npm run story:art`
converts. The fighter sprite inventory in that file is generated by `node scripts/story/story-asset-inventory.mjs --write`
(`npm run story:assets` checks it).

## 10. Measurable changes

`docs/story-mode-v2-changes.json` (rendered to `docs/story-mode-v2-changes.md` by
`node scripts/story/story-change-ledger.mjs --write`) is re-aimed at this vision. Each entry has a metric, the v1 baseline,
the target, the milestone and how it is checked. `tests/story/story-change-ledger.test.mjs` fails when the ledger and the
milestone lines below disagree.

## 11. Milestones

Every milestone ends with: `npm test`, `npm run build` and `npm run story:check` clean; a browser pass (`npx vite build`
into the worktree's `dist`, `npx vite preview` on a free port 4800-4849, Playwright Chromium) at 360 x 780, 390 x 844
and 430 x 932, phone landscape, tablet portrait and 1440 x 900, each in light **and** dark, plus phone dark with reduced
motion (M1 has no UI and checks only that nothing changed); checks for accidental green, theme drift, dead selectors
and overlapping cascade layers; regressions in search, navigation, modals, toasts and the live field test; every
ledger row on the milestone's **Ledger** line measured and recorded (`node scripts/story/story-change-ledger.mjs` checks
that the ledger and these lines agree); an IP review (no other game's names, art, characters or look); commits with
both trailer lines.

**Order, and why.** The owner has waited days, so the first thing that ships is something to **play**: a thin engine
core (M1) and one chapter on a phone (M1.5). Engine breadth (the full validator, all pools, every topology) follows in
M2a, which also makes the second lead playable, so the hand-off from one character to the next is in the first full
build. Polish (M2b), the connected Saga and World Changes (M3) and juice (M4) come after.

### M1: the engine core and the demo chapter

**Builds:** `engine/story/` streams, package, conditions and effects (the one schema each, §2.8), board with `move()`
(halt, scene, resume), dice (tray, keep-one, nudges, rerolls), events (deck, no repeats, walk-away), growth (XP, 5-7
levels, offers with ≥ 2 of 3 bout-relevant), chapter-run (`legalActions`, `describe`, `step`, `replay`, `boutSetup` with
the bout math moved out of `app/story-bouts.ts`) and the sim with the rolls, laps and bouts bands; the JSON Schema for
the files the slice uses (with optional `cue` fields); the junction-theme rule in `package-check`; the generated demo
chapter `parry-1` (hand-authored board, 12 chapter events, 8 global events, 12 perks); `scripts/story/story-asset-inventory.mjs`
and the revised asset requests; engine tests.

**Acceptance:** `parry-1` plays from start to boss gate headless from a seed and replays identically from its action
log (200 seeds, 0 mismatches); choosing a different event option never changes the dice that follow; the sim reports
14-20 rolls, ≥ 2 laps on every seed, 3-4 bouts, 5-7 level-ups, 0 repeats and 0 soft-locks; no pips are lost at a story
stop; no engine file names a card, fighter, chapter or story ID; no app file changes behaviour.

**Browser checks:** none for behaviour (no UI); the full build still runs and the existing Story Mode is unchanged at
390 x 844 in both themes.

**Ledger (38 changes):** SM2-023, SM2-032, SM2-035, SM2-043 to SM2-045, SM2-047 to SM2-050, SM2-052, SM2-054 to SM2-055, SM2-063, SM2-067 to SM2-069, SM2-078 to SM2-079, SM2-082, SM2-091, SM2-104, SM2-106 to SM2-107, SM2-110 to SM2-111, SM2-114, SM2-203, SM2-207 to SM2-208, SM2-223, SM2-226 to SM2-227, SM2-237, SM2-242, SM2-246 to SM2-247, SM2-255

### M1.5: the vertical slice, playable on a phone

**Builds:** one chapter, Parry's chapter 1, from the Story tab of the mobile shell: the chapter title card, the board
drawn in ink (no art needed), roll two and keep one with both landing spaces lit, the peg travelling space by space
with the result beside the die (under 1.2 s, reduced-motion still twin), story stops that halt and resume, the 20
events as bottom sheets, level-ups with the boss-odds delta, 2 fights and the boss fought **as Parry** on the real mat
or watched (no Quick-file yet), the scene player with a persistent Skip and the scene card on the VS screen (30 KB
thumbnail), the run strip on the board and the mat, the Story loan badge, the receipt, and the save as seed + log.

**Acceptance:** on a 390 x 844 phone in both themes, a player opens Story, plays `parry-1` to the boss, wins or loses,
and reads the receipt; a save that owns zero fighters can play it; reload mid-chapter restores the same state;
every control ≥ 44 px; keyboard alone can finish the chapter; no rules computed in `app/saga-*`.

**Browser checks:** the slice path at 390 x 844 light and dark and reduced motion, plus 360 x 780 and 430 x 932, under
`scratchpad/sm2-shots/m1-5/`.

**Ledger (28 changes):** SM2-001, SM2-018, SM2-028 to SM2-029, SM2-034, SM2-039 to SM2-041, SM2-058 to SM2-061, SM2-115, SM2-118 to SM2-119, SM2-153, SM2-171, SM2-177 to SM2-179, SM2-186, SM2-196, SM2-202, SM2-209, SM2-215 to SM2-216, SM2-248, SM2-256

### M2a: the loop is playable: Arc 1 complete, and the hand-off to Bento

**Builds:** Arc 1's four chapters (the cut 4th chapter with its boss in data), at least four board topologies and
board objectives, the full space set with doors, keys and training, crossroads and hubs, shortcuts, IOUs, gambles with
the wheel, the event pools to 60 global + Act I + 12 per chapter with varied deliveries and ≥ 50% non-numeric effects,
bout-changing events, opponent scaling by level and lap, Quick-file at ≥ 75% (half XP) with odds from the engine in a
Web Worker, elites, shops, Receipts, the Saga spine (S1), arc screen (S2), arc complete and the **hand-off to Bento's
Crossed Paths chapter 1**; per-bout `onWin`/`onLoss` scenes and tile-pinned bouts; `speakers.json` as the cast
registry with aliases; the 140-character line limit; canon grant keys and the `renamed` map; Gold Stars through the career
pipeline; the archive key, seen-scene `legacyIds`, package-change validation, two-tab revisions, export/import and
sync registration; `npm run story:art` derivatives; the full `story:check`.

**Acceptance:** Arc 1 plays from the Story tab to the arc complete screen on a 390 x 844 phone, in both themes, with
every boss fought as Auntie Parry, then hands off to Bento's chapter 1 with the Crossed Paths stamp; a won boss files
the Living Dojo chapter exactly once; Gold Stars are granted once per first clear across reloads, replays and a package
swap; a v1 save opens with chapters won, Corkboard, Night Book, record and finale kit intact, and a new Corkboard find
in v2 survives an old tab writing the v1 key; every screen works with all story art removed.

**Browser checks:** S1-S14 at the three phone sizes, light and dark, plus reduced motion, under `scratchpad/sm2-shots/m2a/`.

**Ledger (65 changes):** SM2-013, SM2-036, SM2-042, SM2-046, SM2-053, SM2-056 to SM2-057, SM2-062, SM2-064, SM2-066, SM2-070, SM2-072 to SM2-073, SM2-084, SM2-088 to SM2-089, SM2-092, SM2-096 to SM2-097, SM2-108, SM2-112 to SM2-113, SM2-124, SM2-126 to SM2-128, SM2-131 to SM2-132, SM2-136, SM2-146, SM2-149 to SM2-152, SM2-154 to SM2-155, SM2-163 to SM2-166, SM2-197 to SM2-198, SM2-204 to SM2-205, SM2-210 to SM2-211, SM2-217 to SM2-218, SM2-222, SM2-224, SM2-231 to SM2-232, SM2-234 to SM2-236, SM2-238 to SM2-240, SM2-243 to SM2-244, SM2-249, SM2-251 to SM2-254

### M2b: phone polish

**Builds:** prefetch from Home, input and drawer latency, smooth scenes and sheets, phone sprite derivatives, terms
explained where they appear, the phone landscape side sheet, the tablet and desktop docked card, the safe-area action
bar, roving focus and the list view, polite announcements, full card faces for every offer, the read-only peek of a
space ahead, Case Numbers, Home's Continue card, and CI play of every demo chapter on both printings.

**Acceptance:** every M2b budget in §8.4 and the ledger met by `npm run measure:story`; the board works by keyboard and
screen reader alone; tablet and desktop do not break.

**Browser checks:** the full Arc 1 path at all six viewports, light and dark, plus reduced motion, under
`scratchpad/sm2-shots/m2b/`.

**Ledger (34 changes):** SM2-005, SM2-009 to SM2-011, SM2-014, SM2-019, SM2-025, SM2-030 to SM2-031, SM2-037 to SM2-038, SM2-116, SM2-121 to SM2-123, SM2-129, SM2-156, SM2-161, SM2-170, SM2-173, SM2-180 to SM2-185, SM2-187 to SM2-192, SM2-195, SM2-212

### M3: connected arcs, perspective switches and World Changes

**Builds:** Arcs 2 (Master Bento Blitz, all four chapters) and 3 (Coupon Carl) in the demo package; Crossed Paths
chapters and margin notes; `introducedIn` tabs; differing accounts in The Case So Far; World Changes with Bulletin
receipts, the Saga's "World changes so far", and the **outside-Story kinds** (`location.variant`, `jobBoard.add`,
`ladder.eventAdd`, `banter.add`, `home.pin`) through `engine/world-flags.mjs`, each with a test in its mode; lap
mutations; pre-roll tray picks, the pocket die, the wheel as a mover and dice as build pieces with the dominance check;
protagonist-tagged options; whole-scene branching; chains and IOUs across chapters; perk pool to 40 with Mastery; Desk
Items to 24 with sets; the per-save seen ledger; the Markdown script importer; the dev-only spot picker; the Arc Ledger;
the v1 Archive shelf.

**Acceptance:** finishing Arc 1 opens Arc 2; at least four World Changes fire once each, each with a Bulletin listing
what changed, **at least four of the changes are visible outside Story Mode** (the Quick Duel mat, the Job Board, the
Ladder, banter), and the next board shows the new spaces and events; no World Change applies twice across reloads; no
die is dominated in the sim; a Markdown script round-trips to the same JSON; a deep v1 Act III save shows its Archive
shelf.

**Browser checks:** the hand-off, a Crossed Paths chapter, a World Change bulletin, the changed Quick Duel mat and Job
Board, and a board after a World Change, at 390 x 844 light and dark, plus tablet.

**Ledger (47 changes):** SM2-012, SM2-051, SM2-065, SM2-071, SM2-074 to SM2-076, SM2-080 to SM2-081, SM2-083, SM2-085 to SM2-087, SM2-090, SM2-093 to SM2-095, SM2-098 to SM2-103, SM2-105, SM2-109, SM2-120, SM2-137, SM2-143, SM2-145, SM2-158, SM2-167 to SM2-168, SM2-172, SM2-199, SM2-213 to SM2-214, SM2-219 to SM2-221, SM2-225, SM2-228 to SM2-230, SM2-233, SM2-241, SM2-245, SM2-250

### M4: juice, sound, auto-play and coming back

**Builds:** Auto-roll and Auto-steer; Take over and Hand back on the real mat; Ringside speeds 1x, 2x, 4x and Skip with
per-kind defaults; event illustrations and vignettes; paper Foley (die, hop, stamp, bell) and the package's audio cues;
guarded haptics; the Fast animations preference; portrait backdrops as the art lands; the Night Shift; the Highlight
Binder; "Next on the docket"; the performance budgets' final targets; v1 Story Mode files retired.

**Acceptance:** with Auto-roll and Auto-steer on, a chapter plays with taps only at decisions the rules reserve for the
player; taking over a watched bout lands on a playable mat with the exact state; every animation has a still twin
(test); every final budget in §8.4 is met by `npm run measure:story`.

**Browser checks:** the full Arc 1 path with auto-play on at 2x, a take over and hand back, the Night Shift, in both
themes at the three phone sizes, tablet and desktop, plus reduced motion and Fast animations.

**Ledger (44 changes):** SM2-002 to SM2-004, SM2-006 to SM2-008, SM2-015 to SM2-017, SM2-020 to SM2-022, SM2-024, SM2-026 to SM2-027, SM2-033, SM2-077, SM2-117, SM2-125, SM2-130, SM2-133 to SM2-135, SM2-138 to SM2-142, SM2-144, SM2-147 to SM2-148, SM2-157, SM2-159 to SM2-160, SM2-162, SM2-169, SM2-174 to SM2-176, SM2-193 to SM2-194, SM2-200 to SM2-201, SM2-206

## 12. Owner questions

Each has a default, so none blocks M1 or M1.5.

1. **Gold Star amounts (Q1).** Proposed: 2 per chapter first clear, 6 per arc complete, +1 for a Crossed Paths chapter. Are
   Gold Stars credited to the protagonist only (so finishing Parry's arc upgrades Parry, even if you do not own her yet),
   or to a shared pool you spend on any fighter? (This needs a word with the Forge team; Story Mode only grants.)
2. **World Changes outside Story (Q2).** Proposed default **on** for the five presentation-only kinds (a location's look
   on the Quick Duel mat, a Job Board contract, a Ladder event, fighter banter, a pinned Home post) and **off** for
   anything that changes match rules (a card joining the Market). Daily Bout and Night Shift stay the same for
   everyone. Agree?
3. **A v1 run in progress (Q3).** Close it with a "Case closed early" receipt and offer its Desk Items as the first v2
   Keepsake (proposed), or keep the v1 board alive until that run finishes? And should chapters already won in v1 pay
   their first-clear Gold Stars when v2 arrives?
4. **HP between chapters (Q4).** Proposed: HP resets each chapter; a Keepsake and one card carry. Or should HP carry
   across the whole arc for more tension?
5. **Arc 3 (Q5).** Proposed: the demo's Arc 3 is **Coupon Carl** (full sprites, fights Steve and Parry), and Steve's arc
   becomes Arc 4 the day his sprites land (asset order 1). Or hold Arc 3 for Steve and play it on silhouettes until
   then?
6. **4th chapters (Q6).** Each demo arc's 4th chapter is cut from the campaign's ending and post-credits, with a canon
   rematch as boss (Parry vs Gramma for the lid; Bento vs Snack-Fu 5000; Carl vs Coach Karen). Approve these bosses, or
   name others?
7. **Chapter length (Q7).** 14-20 rolls: 5-7 minutes on the board, 10-15 minutes with the 3-4 bouts if you play the
   boss by hand. Longer, shorter?
8. **Hand-played vs watched fights (Q8).** Proposed: routine fights default to Watch at 2x (Quick-file only at 75% odds
   or better, half XP), the elite asks, the boss defaults to Fight it myself. Agree?
9. **The demo events (Q9).** Appendix A (60 global) and the 12 per chapter are first drafts. Approve them as a batch for
   the demo, or one at a time like cards?
10. **The wheel (Q10).** The die stays the default mover; the wheel is a build piece that can replace a die (and the
    gamble wheel). Or do you want the wheel as the default mover?

---

## Appendix A: the demo's global event pool (60)

Each event has a free **Walk away** option (not repeated below). Costs and gains show as icons before you choose.
Rarity: C common, U uncommon, R rare, L legendary. "→" marks a chain or a later consequence. HP = run HP, 🧾 = Receipts.

| # | Event | R | Delivery | Setup | Options (cost → gain) |
|---|---|---|---|---|---|
| G01 | The Laminator Is Warm | U | sticky | LAMINATOR IS ON. DO NOT LAMINATE YOUR LUNCH. (Again.) | 3 🧾 → copy 1 card · 2 HP → +4 XP, sets `laminator.jammed` (→ G02 next lap) |
| G02 | The Laminator Repairman | C | cast | A man in a lanyard asks who jammed the laminator. | Confess: 2 🧾 → +1 nudge · Blame the printer: → +3 XP, IOU -3 HP at next bout |
| G03 | Snack-Fu Gives Change | C | overheard | The vending machine dispensed change. It has never done this. | Take it: +3 🧾, and the nearest shop is "Out of Order" until next lap (board) · Put it back: the nearest shop restocks now with one rare item (board) |
| G04 | Unattended Stapler | C | NB | A stapler sits alone on the corkboard ledge, loaded. | Take it: equip a random Equipment next bout · Staple a note: +2 XP |
| G05 | Fire Drill (Probably) | C | bulletin | The alarm says drill. The smoke says otherwise. | Walk out calmly: heal 4 · Run the stairs: +5 XP, -2 HP |
| G06 | Form WX-19, Blank | U | memo | A blank WX-19 in the tray. Nobody signs a blank WX-19. | Sign it: +6 🧾, sets `wx19.signed` (→ G07 at boss gate) · Shred it: remove a card |
| G07 | WX-19 Comes Due | C | memo | The form you signed has been processed. | Pay: -5 🧾 · Contest it: fight a Carbon now for its reward |
| G08 | The Recording Secretary Asks for a Quote | C | cast | "One sentence for the minutes, please. Make it a short one." | Something humble: the Secretary appears as a cameo on a space 4-8 ahead; land there for a witness statement (board) · Something quotable: -1 HP, the opponent of your next bout starts with -1 Focus ("they read the minutes") (bout) |
| G09 | Thursday Leftovers | C | sticky | Someone labelled a container "THURSDAY. NOT YOURS." | Eat it: heal 6, IOU -2 HP at lap start · Leave a thank-you note: +2 XP · *Domestic* tag: Reheat it properly: heal 8, no IOU |
| G10 | The Lost and Found Box | C | NB | Three odd things, none claimed. | Pick 1 of 3 Market cards (common) |
| G11 | A Very Specific Coupon | C | sticky | VALID FOR ONE (1) ITEM. TUESDAYS. IF THE CLERK IS SAD. | Keep it: one item free at the next shop you land on **exactly** (board) · Trade it: swap any two spaces within 6 ahead (board) · *Bargain hunter* tag: both |
| G12 | Ink Spill | C | NB | The good pen exploded in the drawer. | Clean it: -1 HP → +1 nudge · Leave it: +2 🧾, curse "Inky" (first card drawn next bout is discarded) |
| G13 | The Wobbly Chair | C | overheard | The chair has a reputation. | Sit anyway: +3 XP, 33% -3 HP (shown) · Fix it: -2 🧾 → +1 max HP |
| G14 | Practice Dummy Left Out | C | NB | The dummy is in the hallway, looking motivated. | Spar: +5 XP, -2 HP · Tidy it away: heal 3 |
| G15 | Elevator of Poor Decisions | U | overheard | It offers floors that do not exist. | Ride it: move the peg 1-6 forward (die shown; through `move()`, so it halts at story stops and the gate) · Press Close: +1 reroll |
| G16 | Overtime Slip | C | memo | To: you. Re: hours. Please sign where it says "voluntarily". | Sign: +4 🧾, and the boss gate moves 3 spaces later this chapter (board) · Decline: +2 XP, a training space appears 2 ahead (board) |
| G17 | The Belt Inspection | U | cast | A clipboard and a measuring tape. | Pass inspection: -2 🧾 → +3 max HP · Bluff: 50% +6 XP / 50% -4 HP |
| G18 | Coffee of Unknown Origin | C | overheard | "Nobody brewed it. It just... is." | Drink: -1 HP, start your next bout with a card of your choice from your deck in hand (bout) · Water the office plant with it: the next event space ahead becomes a rest (board) |
| G19 | The Suggestion Box | C | NB | The slot is taped shut from the inside. | Pry it open: pick 1 of 2 Desk Items, -3 HP · Post a suggestion: +2 XP, → G20 later |
| G20 | Your Suggestion Was Adopted | U | memo | Memo: "Effective immediately." | +1 nudge and +3 🧾 |
| G21 | Lanyard Swap | C | sticky | RED = ALL ACCESS. BLUE = SNACKS. DO NOT SWAP. | Take the red one: open the nearest locked door on this board (board) · Take the blue one: +1 pocket-die slot this chapter (dice) |
| G22 | Carbon Copy in the Copier | U | NB | Someone left a fighter in the copier. A carbon walks out. | Fight it now (Carbon bout, pays a card pick) · Report it: +3 🧾 |
| G23 | The Receipt Roll | C | NB | A full roll of receipt paper, unguarded. | Take it: +4 🧾, sets `receipt.roll` (→ G24) · Leave it |
| G24 | Accounts Wants Its Roll Back | C | sticky | A note on your locker: "We know." | Return it: -4 🧾, +3 XP · Keep it: IOU -2 HP at chapter end |
| G25 | Wet Floor, Allegedly | C | NB | The sign says wet. The floor is dry. The sign is lying. | Walk around: lose 1 pip next move · Walk across: 50% +3 XP / 50% -2 HP |
| G26 | Payroll Error (Your Favour) | U | memo | Your stub shows one extra zero. | Report it: +5 XP · Keep it: +8 🧾, → G27 next lap |
| G27 | Payroll Corrects the Error | C | memo | They found the zero. | Pay it back: -6 🧾 · Argue: elite-tier Carbon bout now |
| G28 | The Breakroom Microwave | C | overheard | Four people waiting, one microwave, no timer. | Wait your turn: heal 5, lose 1 nudge · Cut in: +2 🧾, curse "Rude" until next rest (shop prices +1) · *Kitchen* tag: Fix the microwave: everyone eats; +1 Witness assist next bout |
| G29 | Night Exchange Under the Desk | U | NB | Something is traded under the desk at night. Today, it's your turn. | Trade a card: remove a card → pick 1 of 3 uncommon cards · Trade 4 🧾: random Desk Item |
| G30 | The Sensei's Mug | U | NB | The mug says WORLD'S OKAYEST SENSEI. It is full. | Refill it: -2 🧾 → +1 Witness assist for the boss · Drink it: +6 XP, curse "Caught" |
| G31 | Floor Wax Fumes | C | bulletin | Custodial waxed everything. | Hold your breath: -1 HP · Skate: move 2 spaces forward now (through `move()`) |
| G32 | Locker Combination | C | NB | Your locker opens on the third try. Not yours. | Close it: +2 XP · Look inside: pick 1 of 2 Equipment cards for the next bout |
| G33 | The Department Photo | C | bulletin | Staff photo at 3. Stances, please. Say "liability". | Pose in your stance: the opponent of your next bout starts with 1 card stripped from their hand ("they studied the photo") (bout) · Duck out: move to the nearest crossroads or hub (move) |
| G34 | The Shredder Is Hungry | U | NB | The shredding bay hums. It wants paper. | Feed it a card: remove a card, +2 🧾 · Feed it 3 🧾: cleanse all curses |
| G35 | The Staff Party Spinner | U | overheard | A prize spinner at the staff party. Odds printed on the side. | Spin (wheel: 50% +6 🧾, 30% +4 XP, 20% -3 HP) |
| G36 | The Raffle | C | bulletin | One ticket, one prize, ninety entrants. | Buy a ticket: -1 🧾, 10% a Desk Item (shown) · Sell your ticket: +1 🧾 |
| G37 | A Witness Waves | C | cast | Someone from the chapter's cast waves from across the hall. | Wave back: +1 Focus next bout · Go over: +3 XP, lose 1 pip next move |
| G38 | Courier With an Unpaid Invoice | U | cast | "Sign here, here, and here." | Sign: +4 🧾, sets `invoice.open` (→ G39 next lap; changes one boss line) · Refuse: fight a Carbon now |
| G39 | The Courier Returns | U | cast | Same courier, two invoices. | Pay both: -6 🧾 · Pay one: -3 🧾, IOU -3 HP at boss gate |
| G40 | Spare Uniform on a Hanger | R | NB | Pressed, labelled, your size. | Take it: +1 Spare Uniform this chapter · Donate it: +6 XP |
| G41 | The Kata Problem on the Whiteboard | U | NB | A half-solved Kata Problem in dry-erase. | Solve it (Kata Problem tile): pick 1 of 3 rare cards · Erase it: +2 XP |
| G42 | Budget Hearing Overflow | U | minutes | The hearing ran long. The room is free. | Practise there: copy 1 card, -3 HP · Nap there: heal 8 |
| G43 | The Rooftop Garden | C | NB | Tomatoes, permits, and one bench. | Sit: heal 4 · Water the plants (2 steps): next lap a Garden rest appears on this space (heal 8 or a card copy), and the tomatoes are ripe for whoever lands there (board, multi) |
| G44 | Sandbox Wellness Session | C | overheard | "Find your centre. Or a coin. Either is fine." | Find your centre: +1 max HP · Bury a card in the sand: remove it now; a copy of it comes back at the chapter's last rest (deck, multi) |
| G45 | Pneumatic Tube Misdelivery | U | NB | A canister lands at your feet, addressed to someone else. | Open it: random Desk Item, IOU -2 🧾 at chapter end · Send it on: +4 XP |
| G46 | The Equipment Cage Is Open | U | sticky | The cage door is propped with a mop. | Borrow: Equipment card for the next 2 bouts · Close it: +3 XP |
| G47 | Server Room Hum | C | NB | It is warm. It is loud. It is somehow peaceful. | Rest: heal 5 · Unplug something: +1 nudge, 25% next shop closed (shown) |
| G48 | Late Bell | C | overheard | "Did the bell ring late?" "No." "It did." "It did not." | Pretend too: +2 XP, and the next story scene gains a line about it (flag) · Point it out: -1 HP, the opponent of your next bout starts with 1 less Focus (bout) |
| G49 | The Uniform Laundry | C | sticky | Your gi comes back two sizes and one colour off. | Wear it: curse "Itchy" (-1 Focus next bout), +4 🧾 · Return it: lose 1 pip next move |
| G50 | Visitor Parking Validation | C | memo | THIS BOOTH VALIDATES ANYTHING. ASK NICELY. | Validate your Receipts: the next Supply Closet pays double (board) · Validate the tube: the next shortcut tube is free this chapter (board) |
| G51 | The Grand Reopening | U | bulletin | Surplus Supply is reopening. Everything is on sale, including things that aren't. | Shop now: a mini shop (2 items at -2 🧾) |
| G52 | Archive Basement Draft | C | NB | A cold draft from a door marked ARCHIVE. | Go down: pick 1 of 3 Market cards, -2 HP · Close the door: heal 2 |
| G53 | The Retirement Card | C | NB | Everyone has signed it except you. You do not know who is retiring. | Sign it: at the boss gate the retiree turns up as a witness: +1 Focus for the boss bout (multi, bout) · Read it: see what the next 6 spaces hold this lap (board) |
| G54 | Spiral Ramp Race | U | overheard | Two interns bet you can't beat them down the ramp. | Race: 60% +5 🧾 / 40% -3 HP (shown) · Referee: +3 XP |
| G55 | The Bento Line (cameo) | U | cast | A fighter from another arc is ahead of you in line. | Let them go first: +1 Witness assist next bout · Ask about their week: +4 XP, sets a cameo flag for a later arc |
| G56 | The Night Receptionist Looks Up | R | NB | She has never looked up before. | Say goodnight: +1 max HP and heal 6 · Ask what she writes: +8 XP, a Night Book line |
| G57 | Lost Badge Photo | C | NB | It is you, from a year that hasn't happened. | Keep it: start the boss bout with one card of your choice on top of your deck (bout) · Hand it in: the Lost and Found (G10) appears on a space 3-6 ahead (board) |
| G58 | The Audit Notice | R | memo | The Temp Auditor will see you now. | Comply: -4 🧾, remove 2 cards · Stall: IOU an elite-tier bout at the boss gate, +8 XP |
| G59 | A Clipwell Memo | L | memo | A memo signed "C." Three staples. Paper slightly too heavy. | Read it: pick 1 of 3 legendary-tier perks, -5 HP · File it unread: +10 🧾 |
| G60 | The Department Founding Plaque | L | NB | The plaque says "Who signed this?" It is not a question. | Sign it: +1 max HP per lap so far and a Desk Item · Polish it: heal to full |

Counts: 35 common, 20 uncommon, 3 rare (G40, G56, G58), 2 legendary (G59, G60). The common share is above the 60%
draw weight on purpose: the pity counter and the per-lap tier step pull the rarer ones forward. **Revision 4** replaced
the 13 thinnest events (G03, G08, G11, G16, G18, G21, G33, G43, G44, G48, G50, G53, G57: each was "+2-3 XP or +1-3
Receipts") with events that change the board (swap spaces, open a door, move the gate, plant a cameo or a rest, a free
tube, a restock), the next bout (a stripped card, less Focus, a chosen opening card) or run in two steps; renamed G35;
replaced "upgrade" with "copy" (G01, G42); and routed G15 and G31 through `move()`. 51 of 60 now have a non-numeric
effect (85%). **Deliveries:** NB (Night Book) 22 (37%), overheard 9, memo 9, sticky 7, cast 7, bulletin 5, minutes
1 (under the 40% warning). Abbreviations in the Delivery column: NB = Night Book entry; cast = a character speaks with
a sprite or bust. Protagonist-tagged options: G09 (domestic), G11 (bargain hunter), G28 (kitchen); M3 brings ten or
more, with the tags in fighter data. Chains and later consequences appear in G01-G02, G06-G07, G19-G20, G23-G24,
G26-G27, G38-G39, G43, G44, G53 and the IOUs in G02, G09, G24, G39, G45, G58; gambles with printed odds in G13, G17,
G25, G35, G36, G54; trades and removals in G06, G29, G34, G44, G58; cameos in G08, G37, G53, G55, G56, G57; one Kata
Problem challenge (G41); curses in G12, G28, G30, G49 with a cleanse in G34 and at every rest. Every number is a first
draft for the sim to tune.

## Appendix B: the Dec 7 plan, kept and dropped

**Kept:** the performance split and budgets; the bottom-sheet card for every space (the Docket idea, now S6-S9); Watch,
Take over, Hand back, Quick-file, speeds and per-kind defaults; full card faces and a separate Take; Who fights; the
seeded attempt counter for bouts; one filing path for finished bouts; Desk Items to 24 with sets; Receipts; archetype
tags; the cross-run cooldown; Case Numbers; the Night Shift; the Highlight Binder; the save rule that an old tab must
never destroy a v2 save; the reduced-motion still twins; the audit at phone, tablet and desktop in both themes.

**Dropped or replaced:** the act sheet and leg view (replaced by one board per chapter); risky and safe lanes and forks
(rejected by the owner); Hall Passes as the mover (replaced by choose, roll two, keep one, with pocket and nudge tokens); "any fighter
carries the Recruit's file" (replaced by battling as the protagonist); Briefcases and Clauses at M3 (Clauses move to
M4, Briefcases are dropped in favour of the arc Keepsake); the Corner Kit (folded into perks); act-based structure as the
player's main unit (acts remain only as the Saga spine's grouping).

## Appendix C: research notes and lines we will not cross

- **Movement:** board games with dice and junctions (landing versus passing effects, landing odds), loop games where
  each lap is harder, dice-placement games where randomness comes first and decisions after, and roguelike map graphs
  where the visible route is the strategy. Mobile dice-board games and "one tap, one event" roguelites inform the
  pacing; their common complaints (small event pools, repeats, thin variety) shape §4.
- **Never:** dice or rolls as a scarce currency with refill timers; energy; paid rerolls; streak penalties; wheels
  animated to fake near-misses; hidden costs; outcomes that swing at random between great and run-ending. Also never
  copy any specific game's name, art, characters or look; genre mechanics only.
- Sources for these notes were web-search summaries and published design talks; exact numbers in shipped games change
  between versions and are read as shape, not specs.

## Appendix D: the critic's review of revision 3, point by point

A critic reviewed revision 3 (the framework, the asset requests and the 214-row ledger) against the repository.
Revision 4 accepts nearly every point. The table lists each one, what it changes, and where. Ledger rows SM2-215 to
SM2-256 are new; rows SM2-032, 035, 054, 065, 067, 076, 078, 079, 083, 092, 093, 102, 136 and 197 were revised; the
milestones are now M1, M1.5, M2a, M2b, M3 and M4.

| # | Point | Verdict | What changed (where) |
|---|---|---|---|
| 1 | First playable build came after 131 rows | accepted | M1.5 vertical slice (one chapter, ink board, roll-two-keep-one, travelling peg, 20 events, 2 fights and the boss as Parry, level-ups, receipt) on a 390 x 844 phone; M2 split into M2a and M2b (§11; SM2-215) |
| 2 | Arcs had 3 chapters; parry-4 had no boss | accepted | every arc cut to 4 chapters from the ending and post-credits, each 4th boss named in data from the canon; `story:check` enforces 4-6 chapters and a boss per chapter (§0, §1.1, §2.7; SM2-092, SM2-217) |
| 3 | The hand-off waited for M3 | accepted | Bento's Crossed Paths chapter 1 and the S14 hand-off are in M2a (§11; SM2-218) |
| 4 | World Changes stayed inside Story | accepted, one kind rejected | `location.variant`, `jobBoard.add`, `ladder.eventAdd`, `banter.add`, `home.pin`, one reader `engine/world-flags.mjs`, ≥ 4 outside-Story changes promised (§1.3; SM2-220, SM2-221). **Rejected:** `dailyBout.opponentPool.add`, because the Daily Bout (and the Night Shift) is the same seeded bout for everyone and a per-save change would break that |
| 5 | Not owning the protagonist | accepted | Story loan badge, no collection credit, zero-fighter save tested (§1.1; SM2-216) |
| 6 | Steve has no sprites | accepted (both fixes) | Arc 3 is Coupon Carl (full pack, fights Steve and Parry); Steve's sprites are asset order 1 because he is Parry's chapter 3 boss; his arc becomes Arc 4 when they land (§0, asset requests §2; SM2-219, Q5) |
| 7 | One template = short vs long again | accepted | four topologies + hand-authored boards; branches must differ by theme; validator rejects length-or-cost-only junctions (§3.1; SM2-222, SM2-223) |
| 8 | No reason to aim beyond the next roll | accepted, one example changed | board objectives (collect, unlock, convert, exact), doors and keys, exact-landing pay, lap mutations; "calmer" fights dropped. "An event becomes an elite" became "an event becomes an optional Carbon challenge" so the 3-4 bout budget (point 22) holds (§3.1, §3.5; SM2-224, SM2-225) |
| 9 | anyOf gate collapsed chapters to one lap | accepted | `allOf` (stops seen and laps ≥ 2) plus `opensOnLap` per story stop; the sim fails a one-lap chapter (§2.3, §3.5; SM2-035, SM2-226) |
| 10 | Forced stops threw pips away | accepted | halt, scene, resume with the leftover pips (§3.4; SM2-054) |
| 11 | Dice were not a decision | accepted | pre-roll tray pick, pocket die, exact-landing pay, no strictly better die in the sim (§3.3; SM2-228, SM2-229) |
| 12 | The wheel only in gambles | accepted | `type: "wheel"` die with data segments, a build piece (§3.3; SM2-230; Q10) |
| 13 | Pools repeat across chapters | accepted | no global or act repeats per arc, per-save seen ledger across chapters, chapter pools ≥ 12 with ≥ 6 replay-only (§4.2; SM2-065, 067, 076) |
| 14 | 13 thin events | accepted, one effect changed | the 13 replaced with board, bout and multi-step events; protagonist-tagged options; ≥ 50% non-numeric warning (Appendix A, §4.1; SM2-231, SM2-234). "Opponent starts with a status" needs a new generic seat field (positions has none today), so it is an M3 engine-rule review; the demo uses the seat fields that exist (Focus, HP, a stripped card, an opening card) |
| 15 | Voice monotony | accepted, with a correction | deliveries varied (Night Book 37%), validator warns over 40% (§4.1, Appendix A; SM2-232). Correction: only G01 began "Entry. <time>."; the problem was that the column assigned every setup to the Night Book voice |
| 16 | G15 and G31 vs stops and the gate | accepted | one engine `move()` for every movement (§3.4; SM2-227) |
| 17 | "Wheel of Workplace Fortune" | accepted | renamed "The Staff Party Spinner" (G35) |
| 18 | Perks stop mattering at the boss | accepted | ≥ 2 of 3 options bout-relevant; boss-odds delta on every pick (§5.1; SM2-235) |
| 19 | `upgrades.json` does not exist | accepted | upgrade replaced by `card.copy` (+1 copy). The "Second Printing twin" option was not taken: no twin map exists either (§5.2; SM2-083) |
| 20 | Quick-file dominates | accepted | Quick-file only at ≥ 75% odds and for half XP; elites and the boss never (§3.6; SM2-238) |
| 21 | Fights do not scale to level | accepted | `scaling.json` by run level and lap, sim win-rate bands per lap (§3.6; SM2-236) |
| 22 | 9 bouts per chapter | accepted | 3-4 bouts (2 fights, 1 elite in a wing, the boss); sim minutes include bout time (§3.6, §2.7; SM2-032, SM2-237) |
| 23 | Level-up fatigue | accepted | 5-7 picks, bigger perks, visible tag meter and Mastery (§5.1; SM2-078, SM2-079) |
| 24 | No win or loss scenes per bout | accepted | `scene`, `onWin`, `onLoss`, `barks` on every bout; v1 victory and defeat import into them (§2.3; SM2-239) |
| 25 | No per-tile bout | accepted | tile `bout` override (§3.1; SM2-239) |
| 26 | `speakers.json` ignored | accepted | it is the cast registry (aliases, art slug, expressions); the invented cast folder now keys off it (§2.4, asset requests §8.3; SM2-240) |
| 27 | Script names only via the roster | accepted | package and speaker alias tables (§2.4; SM2-240) |
| 28 | No whole-scene branching | accepted | `choice.options[].goto` and scene `variants` (§2.4; SM2-241) |
| 29 | Two effect shapes, two condition grammars | accepted | one of each, one table (§2.8; SM2-242) |
| 30 | No text limits | accepted | 140 characters, auto-split with a warning, 360 x 780 preview (§2.4; SM2-243) |
| 31 | IDs and package swaps | accepted | `renamed` map; grant keys by canon chapter (§2.9, §6.1; SM2-244) |
| 32 | Spot coordinates from a generator | accepted | dev-only spot picker, absent from production builds (§2.9; SM2-245) |
| 33 | No audio cues | accepted | optional `cue` on scenes and beats (§2.4; SM2-246) |
| 34 | Generators cannot make exact SVG/webp/9-slice | accepted | ask for 2x PNG; `story:art` converts; we draw the SVG icons (asset requests §0; SM2-247) |
| 35 | Wrong sprite inventory | accepted | inventory generated by `scripts/story/story-asset-inventory.mjs` and checked by `npm run story:assets`. Note: Auntie Parry and Sensei Ducktape have 25 webp **and** 32 PNG; Coupon Carl has two folders (32 PNG, and 25 webp under the long name) (asset requests §1; SM2-247) |
| 36 | Chapter art too heavy for a phone | accepted | build-time 540w/1080w derivatives with `srcset` and a ~30 KB scene-card thumbnail (§2.6, §8.4; SM2-248) |
| 37 | v1 key read-only vs collections living in it | accepted | `story-archive` key, copied once, union-merged every load, drawers read it (§8.3; SM2-197, SM2-249) |
| 38 | v1 act progress had no v2 position | accepted | data mapping table, arcs won via `livingDojoNode`, Archive shelf (§8.3; SM2-250) |
| 39 | Seen scenes unmapped | accepted | `legacyIds` on scenes (§2.4, §8.3; SM2-251) |
| 40 | Snapshot after a package change | accepted | validated against the new package; "Case reassigned" receipt keeps grants (§8.3; SM2-252) |
| 41 | New keys outside export and sync | accepted | registered, round-trip test (§8.3; SM2-253) |
| 42 | Two tabs, last write wins | accepted | revision counter and `storage` listener (§8.3; SM2-254) |
| 43 | `story-bouts.ts` reused "unchanged" holds rules | accepted | `boutSetup` in `engine/story/chapter-run.mjs`; the app only launches (§3.6, §8.2; SM2-255) |
| 44 | Odds computed in the app | accepted | `engine/story/odds.mjs`, fixed 24-seed set, Web Worker, cache, ≤ 150 ms budget (§3.6, §8.4; SM2-136) |
| 45 | Auto-steer, equivalence, gate text and prices must come from engine descriptors (the critique's last line was cut off in the copy received; this is its evident fix) | accepted | stated explicitly in §3.3 and §7, enforced by `tests/saga-no-rules-in-app.test.mjs` (SM2-256) |


# Story Mode rebuild (December 2026)

Status: **design doc, step 1 of the Story lane** (owner's Phase 2, December 17 brief). Claude owns Story; ChatGPT reviews continuity; the owner has the final say. This doc decides the shape. The build PRs that follow it carry the prose.

What this doc changes: how many chapters there are, what one chapter is, how the mystery is delivered on screen, and the quality bar every chapter must pass. What it keeps: what happened. The canon in `BIBLE.md` (the casserole dish, WX-19, the Roof Rider, Room 6, the copier, Clipwell, the Renewal Hearing, Ida Holloway) stays as it is. The 24 key and 17 side testimonies (BIBLE §4.4, D-16) stay, in their canon order.

---

## 1. Goals

1. **The first Story hour is the best hour in the game.** A new player reads one Night Book line, is inside Auntie Parry's case within a minute, makes a real choice within two, fights within five, and finishes Act I's first case in about twelve minutes. At the end of the hour they have closed Act I and want to know who is upstairs.
2. **Every chapter is somebody's chapter.** Its objective, board, events, set piece and boss could not be moved to another fighter without rewriting them.
3. **Ten memorable events beat a hundred forgettable ones.** Fewer boards, each written by hand, with no chapter falling back to a shared pool on a first run.
4. **A mystery a player can hold in their head.** Three questions on screen, a small named cast of documents, and one new name per case at most.
5. **Warm, deadpan, bureaucratic martial-arts comedy with sincerity underneath.** Jokes punch up at paperwork and the people who profit from it; the fighters are never the joke for being who they are.
6. **Story feeds the rest of the game**: Ladder events, Boss Blitz dossiers, Personnel Files, Today's Night Shift, through data and the one reward door.
7. **Watching is never punished.** Watch-or-take-over stays on every bout. Story pays the same way whether the player watched or played (owner, December 17: "STOP PENALIZING AUTO"; decision 280 already keeps Story off the Timesheet).

## 2. What is wrong today (with evidence)

Measured on `main` at 2effd315 with `npm run story:check`, the chapter files and ChatGPT's inventory (`docs/handoff/2026-12-15-chatgpt/Dojo-Story-Inventory.csv` on `push/plan`).

| # | Problem | Evidence |
|---|---|---|
| W1 | **Too much story, too thin.** 42 arcs × 4 chapters = 168 chapters, each with 2 fights, an elite and a boss (about 670 bouts), and about 255,000 characters of script. At ten minutes a bout the saga runs well past 100 hours. | `story:check`: 42 arcs, 168 chapters, 296 events. Script character count summed over `chapters/*/script.json`. |
| W2 | **148 of 168 chapters have no events of their own.** Only 20 chapters ship a local events file; 8 meet the volume target, 12 hold three events each. The rest draw from act decks of 6 events (Acts II, III and IV) and one 60-event global deck, so the same events recur across dozens of chapters. | Inventory CSV: 148 "No chapter events file", 12 "Expand local pool", 8 "Meets volume targets". `events/act-II.json`, `act-III.json`, `act-IV.json`: 6 events each; `global.json`: 60. |
| W3 | **Every chapter has the same shape.** Every one of the 168 has 3 laps and 6 scenes (165 of 168). The board shape is chosen by the chapter's slot, not its story: every chapter 1 and 4 is "ring-wings", every chapter 2 "figure-8", every chapter 3 "two-loops". | `story:check` board-shape listing; `laps.max` = 3 in all 168 `chapter.json`. |
| W4 | **Objectives are one counter with different labels.** 125 chapters "collect", 42 "find the key", 1 "land exactly". In the engine they are the same thing: land on N marked tiles (`advanceObjective` in `engine/story/effects.mjs`). Labels repeat word for word ("Collect 3 witness statements" ×42, "Find the key and 2 files behind its door" ×9). | `chapter.json` `objective.kind`; inventory CSV objective column. |
| W5 | **Bosses easier than their own fights.** In the Baron's arc the fights are Certified and the boss is Student; the same inversion runs through Acts III, V and VI (approval sheet P-261). | `ch-002-1/chapter.json`: `fights.difficulty: certified`, `boss.difficulty: student`. |
| W6 | **Too much lore per screen.** Baron chapter 1's 28 beats bring in the ceiling bond, The Last Dance, Val's copied Saturday, the copier night, Lord Leasehold, Fairly Reasonable Mutual and the Wellness Exhibition. The bible's mystery is a five-link chain over about 50 register events; a player meeting it one chapter at a time cannot hold it. | `ch-002-1/script.json`; BIBLE §3 (EVT-01 to EVT-37), §4.1. |
| W7 | **The turn comes too late.** The first gut-punch (Ducktape signed it) is the 8th key campaign, which is the 32nd key chapter, so ten or more hours in. | story-mode.md §2; key order in `campaign-briefs.json`. |
| W8 | **Places don't match the story.** The Baron's dance-floor chapter is staged in "projection-training-suite" and "mail-canal-sorting-dock", card Location names reused as backdrops. | `ch-002-1/script.json` `backdrop`. |
| W9 | **The world barely changes.** 8 of 168 chapters carry a World Change, so finishing a story rarely changes the Ladder, the Job Board or anything else. | `chapter.json` `worldChanges`. |
| W10 | **The completion check can't fail.** The Story audit logged success at its 600-step cap without reaching a receipt (ChatGPT roadmap R1). Nothing proves a player can finish a chapter, let alone an act. | `scripts/story/audit-story.mjs`; roadmap R1. |

What works and is protected (ChatGPT's list, which I agree with, plus three of my own):

- **The jump from the Night Book into Auntie Parry's case.** Night Book line, then a casserole dish full of invoices, then "Bring the person who keeps catching Steve." It is the best opening in the game.
- **The Night Receptionist** (Ida Holloway) and her two registers, the Night Book and the Minutes.
- **The Field Agent**, the player's own role: the person at the front desk handed a case sleeve.
- **Chapter-specific objectives.** The idea is right (W4 is about the engine, not the idea).
- **Watch or take over** on every bout (Ringside's Take over and Hand back, decisions 319 and 323).
- *Mine:* the canon itself (BIBLE), the 24/17 key/side split, and the text-only rule (decision 205).

## 3. Three directions

### A. Fill in place

Keep 168 chapters. Write the missing pools to the guide's targets (ChatGPT's estimate: 113 first-run and 67 replay-only events for the 12 thin pools alone, and about 2,000 more for the 148 empty ones), fix the boss inversions, vary the objectives.

- For: no structural change, no save break, nothing authored is lost.
- Against: it is the "hundred forgettable events" route. Even fully written, 670 bouts and 100+ hours is a length nobody finishes, and the turn still lands ten hours in (W7). It turns a writing problem into a volume problem.

### B. The Casebook: keep the canon, cut the count, deepen every case *(picked)*

One fighter's testimony becomes **one case**: one hand-made board of about 12 to 15 minutes, with three story stops (the problem, the turn, the verdict) that follow the brief's want, obstacle and change. 24 key cases make the main line, 17 side cases are optional and unlock in their act, plus a short prologue, a two-part finale and a coda: **44 boards instead of 168**. Every case passes a written quality bar (section 5) that `story:check` enforces.

- For: each board can be written by hand. The main line is about 6 hours, so the turn (Ducktape's statement) lands about 2 hours in instead of 10. The best of the 255,000 characters already written becomes source material, so most of the writing is choosing and sharpening, not starting cold. It fits the owner's "quality over quantity" and ChatGPT's S1.
- Against: about three quarters of the current chapters retire, and saves break (allowed: owner rule, "saves can break"). Chapter IDs change, so the Night Shift rota, story digests and tests move with them.

### C. Episodic Night Shifts

Drop the serial. Every session is a standalone night at the front desk built from event pools, and the mystery drips in through the Corkboard.

- For: endless, daily-friendly, cheap per session.
- Against: the owner asked for an arc, chapters and characters. It throws away the bible's best feature, a mystery that pays off, and it makes pools bigger instead of better.

### Why B

A fails the "ten memorable events" test by design, and C fails the brief. B is the only direction where every board can be good. It also matches what already works: Parry's four chapters are the best Story we have because they are dense with local events. B makes every case look like Parry's, then cuts it to one board so it lands harder.

## 4. The arc

### 4.1 The spine, as the player meets it

The backstage canon (BIBLE §0) stays complete. On screen the player chases **three questions**, one after another, and each act answers one and raises the next:

1. **Why is help being billed?** (Acts I and II.) Answer: a copier upstairs copied one clause onto everyone.
2. **Who is selling us?** (Acts III and IV.) Answer: the office upstairs, Foldwell, through one catalogue.
3. **Whose signature let them in?** (Acts V and VI.) Answer: Sensei Ducktape's, unread, ten years ago, after a denial written before the fight.

Then the finale asks the only question left: **can we win by their own rules?**

**On-screen name budget.** The whole main line uses at most these proper nouns for its paperwork and villains: *the Night Book*, *the Minutes*, *WX-19*, *Clause 9*, *Foldwell*, *the Administrator*, *Room 6*, *the Roof Rider*, *Schedule A*, *the Temporary Auditor*, *Director Clipwell*, *Clause 12*, *the Renewal Hearing*. Everything else in the bible (Lord Leasehold's fifteen per cent, Fairly Reasonable Mutual by name, the four trading names, the undated Tuesday's mechanics) stays backstage or goes in side cases and Torn Pages, where a curious player can find it. **Rule: one new proper noun per case, at most.**

**The three threads** from story-mode.md §1 stay, simplified:

- **The door upstairs.** The locked ADMINISTRATOR door sits at the top of every act's case map, and each act opens with one Night Book line about it. It opens in Act VI.
- **The Field Agent's record.** One line the ledger copies onto the player's own record each act, struck at the act's end. This is what makes the mystery personal.
- **The opposition's voice.** The Temporary Auditor at his terminal in every act, cheerful and getting worse. Clipwell's memos ("Dictated but not read. D.C."), then his cassette transcripts, then Clipwell in person at the finale.

### 4.2 Act by act

| Act | Title | Question answered on screen | The act's set piece (played, not read) | Struck from your record |
|---|---|---|---|---|
| Prologue | The Night Book | (raises) Why is there a casserole dish full of invoices? | The cold open at 11:52 p.m., then "Earlier that day": a three-space training board and your certification. | n/a |
| I | The Invoice in the Casserole Dish | Help is being billed under a rule from the night of the mustard (WX-19). | Parry's dish: forty-one invoices, read aloud. | "Instructor credential, issued in error." |
| II | Property of the Front Office | Everyone is billable *and* property, because of one clause. Ducktape signed it. | Ducktape stands up at the Hearing (Mr. Clip's case). | "Equipment: field agent, one unit." |
| III | Three Shows, One Ceiling | The office upstairs profits from the chaos and destroys originals. | Saturday night: three audiences, one hall (Baron's case). | "Compulsory interview: one hour, billable." |
| IV | Rank, Salvage and Luck | One catalogue, one seller: Foldwell. | The Catalogue slides together on the auction table (Belt Collector's case). | "Lot 22: one white belt (revocable)." |
| V | The Original Records | Originals outrank copies. Clause 12: if the license lapses, Foldwell gets everyone. | The scorched page in the copier's feed path (Doodle's case). | "Duplicate enrollment: the Field Agent, Forms A and B." |
| VI | Closing Time | It started with a teaspoon and a report written before the fight; the signature on the slip is Ducktape's. | The door to Room 6 opens (Joe's case). | (struck at the finale) |
| Finale | The Renewal Hearing | Can we win by their rules? Yes. | You present the evidence, then the bout against Clipwell. | "Registered party, assignable under cl. 12." |
| Coda | Thursday Dinner | n/a | No bout. An empty chair, and mustard on the side. | n/a |

## 5. The case: what one chapter is

### 5.1 Shape

`Tease (one line) → Open stop → board → Turn stop → board → Verdict bout → Close`

- **One board**, 24 to 40 spaces (the package rule), its shape picked for the story (a kitchen, a stage, a salvage yard). The gate opens once the story stops are seen and two laps are done; the sim bands stay as they are (14 to 20 rolls, 3 to 4 bouts).
- **Bouts:** two routine fights, an elite on an optional wing (a Boss Blitz boss where the story puts one), and the verdict bout against the case's opponent; a run meets three or four. Every bout can be watched or taken over.
- **Three story stops** carry the brief's want, obstacle and change. Each stop is at most four text boxes on screen (story-mode.md §8.1 writing budget stays: 240 characters a box).
- **Target length:** 12 to 15 minutes of board, plus the bouts, by hand; about 6 on Autopilot with bouts watched at 2×.

### 5.2 The quality bar (enforced by `story:check` for every case)

| Rule | Bar |
|---|---|
| Own events | At least 12 events a first run can meet, from the case's own file, and at least 6 replay-only (the package guide's own targets, now errors for a case). A case draws only its own events (`events.mix` = chapter 1, act 0, global 0). |
| Delivery mix | No delivery (Night Book, Minutes, cast, memo, overheard) above 40% of the case, as today. |
| Consequence | At least half the events change more than a number: a board change, a flag a later stop reads, a loaner card, a Witness, a boss twist. |
| Set piece | Exactly one placed (not drawn) special event, the moment the case is remembered by. |
| Objective | A kind from the vocabulary in 5.3. No two key cases in a row share a kind. The label names the case's own thing ("Read all forty-one invoices aloud"), never "Collect 3 statements". |
| Callback | At least one flag the case sets is read by a later case or the finale (a line changes, a Witness appears, an exhibit is offered). |
| Exhibit | Each key case files one exhibit to the Corkboard. The finale reads them. |
| Names | At most one new on-screen proper noun (4.1). |
| Difficulty | The verdict bout is never easier than the case's fights (fixes W5). The elite, an optional detour, may be the hardest bout. Difficulty steps up across each act. |
| Place | The backdrop is a place in the story (a Dojo room or a named location from the brief), never a card Location reused. |
| Finishable | A seeded sim reaches the case's receipt in under a set number of rolls, with and without the optional clue, and fails the check if it cannot (fixes W10 for content). |

### 5.3 Objective vocabulary

Today every objective is one counter (W4). The rebuild adds generic objective resolvers to `engine/story` (P-207), each a data kind, none naming a chapter or fighter:

| Kind | What the player does | Example |
|---|---|---|
| `collect` | Land on N marked spaces | Steve: get three people to sign that he is *not* a black belt. |
| `exact` | Land exactly on one space N times | Parry: land on the falling square with nobody else in it. |
| `deliver` | Pick something up at A, carry it to B without a bout knocking it loose | Carl: carry the four-cent receipt to the front desk. |
| `avoid` | Finish the lap without landing on N marked hazards | Davey: cross the practice bay without being "locked" by a stem clamp. |
| `underRolls` | Reach the gate in N rolls or fewer | Lee: ring the closing bell before the bell rings itself. |
| `hold` | Keep HP at or above a line until the gate | Gramma: teach the falling class without being "unfit to continue". |
| `escort` | A Witness token moves with you; keep it out of hazard spaces | Joe: walk Kwon to the bottom of the stairs, not up them. |

The first Act I build uses the kinds that exist today (`collect`, `exact`, plus a key-and-door board); the new kinds land in their own engine PR before Act II.

## 6. The case plan

The key line in canon order (BIBLE §4.4). Objective kinds alternate. "Exhibit" is what the case files to the Corkboard for the finale. Bosses named are the case's verdict opponent from the brief; act elites are Boss Blitz bosses chosen with the Boss lane.

| # | Case (fighter) | Objective | Set piece | Exhibit |
|---|---|---|---|---|
| P | The Night Book (prologue) | `exact`: land on your certification stamp | Cold open at 11:52; "Earlier that day." | Your case sleeve |
| 1 | The Last Clean Casserole Dish (Auntie Parry) | `exact`: the falling square, empty | Forty-one invoices, read aloud | The orange dish and WX-19 §4 |
| 2 | Buy One, Get Your Soul Back (Coupon Carl) | `deliver`: the four-cent receipt | The PRICELESS sleeve opens: a second receipt, one jar of mustard | The mustard receipt (with a navy thread) |
| 3 | Some Guy Saves the Day (Steve) | `collect`: three signatures saying he is not a black belt | Steve teaches the Field Agent the fall, badly, then well | The false black belt line on your record |
| 4 | I Am the Manager Now (Coach Karen) | `underRolls`: reach the Board before the postal queue closes | Karen escalates; the Licensing Board sits at the Dojo | Act I bouts, entered as the first Minutes |
| 5 | The Right to Bounce Back (Wavey Davey) | `avoid`: the stem clamps | Davey's thumps are entered as speech | The clamp order, signed "the Administrator" |
| 6 | Test Subject Has Left the Vehicle (C-07) | `collect`: three test-log pages | C-07 presses its own stop button | The salvage order with the triplicate stamp |
| 7 | Your Memories Are Not Temporary Files (The Rebooter) | `escort`: a Witness past the update terminal | The deletion list, with friends' names on it | The service log: "per signature on file" |
| 8 | Some Assembly Not Required (Mr. Clip) | `exact`: fasten the page to the original | **Ducktape stands up** | Clause 9, read in full |
| 9 | The Ceiling Shall Not Have Me (Baron von Backflip) | `deliver`: the coat-check ticket to the box office | Saturday: three audiences, one hall | The coat-check ticket that contradicts the booking |
| 10 | With Great Punch Comes No Responsibility (Punchline Pete) | `avoid`: the compulsory-interview desks | Pete refuses the microphone | The scripted interview questions |
| 11 | The Event of the Afterlife (Venue Val) | `collect`: three versions of one Saturday | The recording secretary walks out of the Tuesday with no date | Val's booking ledger, dated in her hand |
| 12 | Now You See the Evidence (Miss Direction) | `hold`: keep the waiver in play | The envelope opens: three staple holes | The envelope with three staple holes |
| 13 | The Holy Grail Is a Yogurt Cup (Honorable Trash Panda) | `deliver`: return a thing to its owner's pocket | Panda gives something back | The salvage register, "abandoned" items still owned |
| 14 | Mint Condition, Morally Damaged (The Belt Collector) | `collect`: three belts with names sewn under the lot number | The Catalogue slides together: one seller | The Catalogue: one account, D. Clipwell |
| 15 | The Library Is Not a Mausoleum (Librarian Lin) | `escort`: the restricted cabinet out of the burn queue | "A first-hand diary is an original." | Lin's ruling, in the Night Book's margin |
| 16 | Death Is Not a Valid Mailing Address (Boo-Fu) | `hold`: Boo's waiver stays unshredded | Boo appeals as a resident | The waiver, unshredded |
| 17 | The Man Who Missed His Own Hearing (Blurred Monk) | `underRolls`: be one person before the register closes | The lobby photograph, 18:41 | The lobby photograph |
| 18 | In Permanent Ink, Against Orders (Ink Fist) | `exact`: sign one true statement | He signs his own mistakes too | The counterpart's pressed-through back |
| 19 | Please Do Not Erase Me (Doodle Bopper) | `avoid`: the eraser carts | **The scorched page** in the feed path | The Roof Rider's front page |
| 20 | No VIP Entrance to a Broken Nose (Tia Three Gates) | `deliver`: the toll-booth template to the Board | Plan 2: the Dojo as "premium units" | Clause 12 and Plan 2 |
| 21 | Better Late Than Eternally Employed (Late Bell Lee) | `underRolls`: ring before the bell does | The original closing notice closes the building | Lee's bell log, 19:52 |
| 22 | Clock Out or Die Trying (Janitor Joe) | `escort`: walk the key to the door | **Room 6 opens**; the Incident night, as she heard it | The maintenance slip and its ghost signature |
| 23 | The Scarf of Unreasonable Length (Gramma Uppercut) | `hold`: teach the class, not unfit | "It was a teaspoon, dear," in full, in public | The original WX-19, ticked afterwards |
| 24 | The Fix That Stuck Too Long (Sensei Ducktape) | `exact`: lay the counterpart over the slip | The signatures match | Ducktape's counterpart |
| F1 | The Renewal Hearing: the evidence | Present exhibits (each one taken off a Clipwell phase) | Ida signs her name in full | n/a |
| F2 | The Renewal Hearing: the bout | Verdict bout against Director Clipwell (Boss Blitz contract) | The Clause he invokes is the one he loses by | n/a |
| C | Thursday Dinner | No bout | The empty chair | n/a |

**Side cases (17, optional).** Each is one board unlocked in its act after the key case before it, to the same quality bar except the exhibit rule (a side case adds an annex line to the act's ruling instead, and never gates a reveal). Each pays a **Witness** (the fighter can step into your corner for one bout on later boards) and opens the fighter's **Personnel File classified record**. Act I: Bento. Act II: Bobby, the Squirrels, Broski, Knuckleton, Karatesaurus. Act III: Dan, Wynn, Glitterpunch, Mimen. Act IV: Kixalot, the Nerfhammer, El Pollo Rojo, Ronin. Act V: Paper Crane, Margo. Act VI: Kwon.

**Callbacks owed to Act II.** Karen's case asks how to file Sentry Bobby's statement and sets one of two world flags: `world.bobby-filed-in-his-words` or `world.bobby-filed-typed`. Bobby's side case answers it in its cold open, one line for each flag. In his own words, Bobby has read his statement back and kept the tag showing. Typed clean, his statement is on file but does not sound like him, and he asks to say it again. His case is still the generated `ch-031-1`, which `story:import` would overwrite, so the lines arrive with his hand-written case (decision S1-22).

**What happens to the 168 chapters.** Each case is cut from its arc's four chapters: the strongest scenes and events are kept and sharpened, the rest retire with their chapter files when the act's PR lands. Each case keeps its arc's first chapter ID (for example `parry-1`; see 12.1), and the other three chapter IDs retire, so old saves holding `parry-2` to `parry-4` lose those entries (allowed). The retired chapters' text stays in git history for writers to quote.

## 7. Cast use

- **Ida Holloway, the Night Receptionist,** narrates every case: a Night Book line before it (the tease) and after it (the bridge), and the Minutes during bouts from Act I's end. Her arc (BIBLE §2: the pens, the second copy, the declined contract, the name) is unchanged; each act's beat lands inside one named case so it can't be skipped.
- **The Field Agent** is the player: never named, never voiced, addressed as "Agent". Every case gives the Agent one thing to do with their own hands (carry the receipt, hold the page flat, walk the key), which is what the objective is.
- **Each case's protagonist** speaks the most lines in their case. **Witnesses** (finished fighters) turn up in later cases for one line and one assist, chosen by flags, at most one per case, so the cast feels like a building, not a roster.
- **Recurring faces**, at most one appearance each per case: the Temporary Auditor (the Auditor space; his lines get worse by act), Thursday Dinner (Parry and Gramma's mustard exchange, which changes every act), the Dummy (stranger every act), Snack-Fu 5000.
- **Who never speaks as themselves on screen:** Master Mimen (cards: "(Mimen holds up a card: ...)"), Wavey Davey (his own captions, shown as his), the Squirrels (Minutes speaks for them in their own case only). Clipwell is never on screen before the finale.
- **Sprites.** Every fighter's 32 existing poses are used by the stage through script cues, mapped once in `content/story/stage-acting.json`: a `line` holds the ready or thinking pose, a `reveal` cue uses focus, a `vs` stop uses entrance, `won` uses victory and the loser's defeat, `impact` uses hit-reel. The existing acting art (`app/assets/story/acting/`, about 60 images such as `parry-holds-lid`, `gramma-stops-knitting`, `janitor-joe-holds-room-six-key`) goes to the set piece it already depicts. New art is requested only for set pieces with no existing image (section 11).

## 8. Dialogue voice

**The register.** Warm, deadpan, bureaucratic. People talk about absurd things in the flat voice of someone filling in a form, and then, once a case, somebody means something and says it plainly. The comedy is in the paperwork. The sincerity is in the people.

**Rules.**

1. Short sentences. At most 240 characters a box, usually under 140.
2. No exclamation marks from Ida, ever. Few from anyone (Pete may; it is his whole problem).
3. Every case has one plain sentence with no joke in it. Put it after the set piece.
4. Jokes punch up: at forms, fees, clauses, and the people who bill for help. Never at a fighter for what they are.
5. Specific nouns beat adjectives: "the blue pen", "a gravy boat", "four cents", not "a pen", "some dish", "a little money".
6. A callback must change meaning, not just repeat. The third time a line comes back it should land differently.
7. Junior-safe always (BIBLE §6.2).

**Voice sheet (samples for the build PRs to match).**

> *Ida, Night Book, cold open:* "Entry. Tuesday. Eleven fifty-two p.m. A casserole dish has been delivered to the front desk. It contains invoices. It does not contain casserole. Noted."

> *Ida, Night Book, the Agent's first shift:* "New Field Agent tonight. I gave them a case sleeve. It was the only one without a coffee ring. I want that on the record."

> *Parry, on the invoices:* "Rescue of one Steve from a falling drill. Rescue of one Steve from a vending machine. Rescue of one Steve from both of his shoelaces. They've billed him for being caught."

> *The Temporary Auditor, Act I:* "Just reconciling! Don't mind me. Your lunch has been reclassified as a benefit in kind. It's still lunch. It's just also taxable."

> *The Temporary Auditor, Act IV:* "Please don't take it personally. You're an asset class."

> *Clipwell, memo:* "Kindly accept all invoices at the front desk, full stop. Thank you for your service, full stop. Dictated but not read. D.C."

> *Gramma, the plain sentence:* "I wanted her to win. That's all it was. I wanted my friend to win something once."

> *Ida, the last entry:* "For the record, I was there. Every night. My name is Ida Holloway. You can stop calling me the night receptionist. Actually, don't. I liked it."

## 9. Pacing

| Milestone | Target (by hand) | How |
|---|---|---|
| First Night Book line | 0:05 | Story opens on the cold open, no menu, for a player with no Story save ("Begin: The Dish" hero card, P-203). |
| First choice | 1:00 | Parry's open stop ends on a choice. |
| First bout | under 5:00 | The routine fight sits within the first two rolls on Parry's board. |
| First case filed | about 12:00 | One lap, gate on objective. |
| Act I closed | about 55:00 | Prologue + 4 key cases. Bento's side case is offered, not required. |
| First gut-punch (Ducktape stands up) | about 2 hours | Key case 8. Today: 10+ hours. |
| Main line | about 6 hours | 24 key cases + finale + coda. Side cases add about 4. |

- **Stopping places.** Every case is a natural stopping place; the receipt's "Next case" is the primary action (P-045) with the next case's one-line tease.
- **Short board** stays the phone default (story-mode.md §1).
- **Skip to the roll** (P-202): any scene can be skipped and read later from the Arc Ledger.
- **Retry** never repeats a scene the player already read in that run.

## 10. Rewards (through the one reward door)

Story's rewards follow the owner's pay table (approval sheet P-001, owner ruling December 13: Story first clear about 850 Merit an hour, replay about 400) and the December 17 rule that Auto is not penalised. **Numbers belong to the economy lane**; Story declares *what* a case pays in data and every payout goes through `careerStore.fileResult` (bouts) or `careerStore.fileIdeaPay` (first clears, set chests). Story adds no pay rule of its own outside those doors.

| Moment | Pays | Through |
|---|---|---|
| Each bout | Merit by bout kind (fight, elite, verdict), watched or played alike | `fileResult` (existing `story-pay.ts`) |
| First clear of a case | Gold Stars for the protagonist (existing `forgeMaterial` reward) and the case's exhibit or Witness | `fileIdeaPay` / package rewards |
| Act closed (all key cases) | The act's Interim Ruling, an Interoffice Envelope chest (P-086), and the act's World Changes (section 12) | `fileIdeaPay` |
| Side case | Witness + Personnel File classified record | package rewards |
| Corkboard page finished (all exhibits of an act) | A set chest (P-041) | `fileIdeaPay` |
| Replay | Replay share, capped weekly so replays never beat the Ladder (owner ruling, December 13) | existing replay rules |
| Loss | Torn Page consolation, never less than today (P-018) | existing |

Nothing finite can be farmed: first-clear rewards pay once per case per career.

## 11. Ties to the rest of the game

| Mode | What Story gives it | What Story takes from it | Owner of the other side |
|---|---|---|---|
| **Corporate Ladder** | Each closed act adds two Ladder corridor events (World Change `ladder.eventAdd`, data only) drawn from that act's cases: e.g. after Act I, "The Casserole Dish" corridor event. | Nothing. Story keeps its own board; the Ladder's dice tray is shared code, not shared content. | Ladder lane (event format and balance) |
| **Boss Blitz** | Each act's elite in Story is a Boss Blitz boss by ID through the boss contract, and beating it in Story files a line in that boss's Blitz dossier. The finale bout uses the Boss lane's Clipwell. | The boss rules, as Bosses V3 ships them. Story never defines boss mechanics. | Boss lane |
| **Today / Night Shift** | The Night Shift's rota draws only from cases the player has filed (no spoilers, P-030), and is the main replay hook. | The Today row and its once-a-day bonus. | Today lane |
| **Daily Bout** | Nothing in this rebuild. | Nothing. | Daily lane |
| **Personnel Files** | Key case filed: the fighter's file is stamped "Testimony filed" with the case's bridge line. Side case filed: the classified record opens. | The file pages. | Collection/Personnel |
| **Job Board** | An act's close may post one Story epilogue contract (existing, decision 416). | | Economy lane |

## 12. Build plan

Each step is its own focused PR (5 to 10 items), ready for review, behind `npm run story:check` staying green. Story board JS is near its 240 KB budget and Home's first paint near 250 KB, so **no new code goes into Home**, case content loads on demand as chapters do today, and any new Story screen is lazy-loaded.

| PR | Scope | Items |
|---|---|---|
| S0 | **This doc** | Doc, decisions log rows. |
| S1 | **The first Story hour: Act I** | Package rules for `format: "case"` chapters: an arc may hold one case (today: 4 to 6 chapters), case files are hand-authored rather than generated by `story:import` from `content/story/campaigns/` (the generator skips case arcs), and the `--sim` bands for a case (one or two laps, 8 to 14 rolls, 3 bouts); prologue board (cold open + training square); `case-parry`, `case-carl`, `case-steve`, `case-karen` written to the quality bar with existing objective kinds; Bento's side case; Act I opener and bridges; `story:check` rules for `format: "case"` chapters (own events, zero first-run shared draws, set piece, difficulty order, finishable sim); retire `parry-1..4`, `bento-1..4`, `ch-005/006/033-*`; re-record the Act I story digests in their own commit. |
| S2 | **Objective vocabulary** | `deliver`, `avoid`, `underRolls`, `hold`, `escort` as generic resolvers in `engine/story` with seeded tests and plain labels; the HUD shows each kind's progress. No case or fighter IDs in code. |
| S3 | **Act II** | Davey, C-07, Rebooter, Clip cases (Ducktape stands up); 5 side cases. |
| S4 | **Act III** | Baron pilot first (ChatGPT's S1 idea: the coat-check ticket that contradicts the Saturday booking, preserved for a later visit), then Pete, Val, Miss Direction; 4 side cases. |
| S5 | **Act IV** | Panda, Belt Collector (the Catalogue); 4 side cases. |
| S6 | **Act V** | Lin, Boo-Fu, Monk, Ink Fist, Doodle (the scorched page), Tia; 2 side cases. |
| S7 | **Act VI** | Lee, Joe (Room 6), Gramma, Ducktape; Kwon. |
| S8 | **Finale and coda** | Exhibits presented against Clipwell's phases (P-220), the bout, Ida's signature, Thursday Dinner. |
| S9 | **Ties** | Ladder corridor events per act, Boss Blitz dossier lines, Personnel stamps, Night Shift rota from filed cases. |

Every content PR: ChatGPT checks continuity (chronology, prior knowledge, fighter voice, repeated jokes, props) before merge; open questions go to the owner in the PR body.

**Tests every content PR adds.** A seeded sim finishes each new case with and without its optional clue; a first run draws no shared events; the verdict bout is never easier than the fights; every flag a case reads is set somewhere earlier on the key line; no on-screen text names more than the case's one new proper noun beyond the budget list.

### 12.1 S1 as built (Act I)

- **Cases keep their arc's first chapter ID** (`parry-1`, `bento-1`, `ch-006-1`, `ch-033-1`, `ch-005-1`) instead of a new `case-<slug>` id, so each keeps its board art, title card and the engine tests built on it. Each case files all of its fighter's Living Dojo chapters (`livingDojoNodes`), so the lead's first-completion foil and the Personnel filing still pay.
- **Boards are the best board of each arc**, relabelled for the case: Parry's hand-placed board, Carl's key-and-door board (the key is picked up on the way past, and opens the refund drawer), Steve's exact-landing board, Karen's and Bento's own. Five shapes across Act I.
- **Goals alternate on the key line:** collect (Parry), key and door (Carl), exact landing (Steve), collect (Karen). The new goal kinds in 5.3 come in S2.
- **Callbacks** are `world.` flags an authored choice sets; a win now keeps them (engine change, tested), and later cases read them with `worldFlag`: Steve remembers how Parry stood, Karen remembers whose refund Carl did first.
- **Act I's elite** (the Boss Blitz Snack-Fu 5000) stands on Carl's case, where the act's elite stood before.
- **Gold Stars:** a case pays 8 on first clear plus its arc's 6 (14 a fighter; it was 15 for Parry and 12 for the cut arcs). The economy lane owns these numbers.
- The twenty Act I chapters they were cut from are kept, readable, in `docs/story/archive/act-one/`.

### 12.2 S2 as built (objective vocabulary)

- `engine/story/objectives.mjs` holds one resolver per kind (collect, key, exact, deliver, escort, avoid, underRolls, hold). Each is called at a landing, a pass, a lap's end, a lost bout, the open gate and the end of every action. `engine/story/objective-check.mjs` holds `story:check`'s rules for each kind. Decisions S2-1 to S2-9 are in `docs/decisions/story-s2-objectives.md`.
- Carl's case now uses `deliver` and Karen's uses `underRolls` (15 rolls). Parry's, Steve's and Bento's keep their kinds. The equivalence digests are unchanged.
- The Story board chunk is 191.0 KB gzip (budget 240 KB). The new kinds cost about 1 KB, so no code moved out of the chunk.

## 13. Risks

- **Lost content.** About three quarters of today's chapters retire. Mitigation: each act PR lists what was cut and why, and the text stays in git history.
- **Lanes touching shared files.** Pay numbers (economy), boss rules (Boss lane) and Ladder events (Ladder lane) are referenced by ID only; changes go through the lead.
- **Generated files.** Today `package.json`, `arcs/*.json`, `chapter.json`, `script.json` and `board.json` are generated from the campaign scripts, and a hand edit fails `npm test`. S1 moves case arcs out of the generator one act at a time instead of fighting it; until an act ships, its old chapters stay generated and playable.
- **Budgets.** New objective kinds add engine code to the Story board chunk; S2 measures it and moves code out of the chunk rather than raising a budget.
- **Canon drift.** Nothing in this doc changes what happened. Any new prop (the coat-check ticket) is marked *proposed* and logged in `canon-log.md` when its PR lands.

## 14. Decisions taken in this doc

Recorded in `docs/owner-decisions.md`:

1. Story's direction is **the Casebook**: one board per testimony (24 key + 17 side), a prologue, a two-part finale and a coda, 44 boards instead of 168.
2. The canon in `BIBLE.md` is kept; only how it is told changes.
3. On screen the mystery is three questions with a fixed name budget, and one new proper noun per case at most.
4. Every case passes the quality bar in 5.2, enforced by `story:check`.
5. A first run of a case draws no events from shared act or global decks.
6. Story pays watched and hand-played bouts alike; all pay goes through `fileResult` and `fileIdeaPay`; the economy lane owns the numbers.
7. The first build slice is Act I (the first Story hour), using today's objective kinds; the new objective kinds follow in their own PR.

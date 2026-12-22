# Writing a Story Package (Story Mode v2)

A Story Package is a folder of plain JSON that a writer delivers. No code changes are needed: the engine reads it,
`npm run story:check` validates it, and the game plays it. The demo package is
`content/story/packages/act-one-invoices/`; copy its shape. The full design is `docs/story-mode-v2-framework.md` (§2-§6).

## Folder

```
content/story/packages/<packageId>/
  package.json              id, title, version, schemaVersion 1, saga.arcs (order), aliases, curses, rules (number overrides)
  arcs/<arcId>.json          protagonistId (a fighter's Catalog ID), protagonistTags, chapters (4-6, or 1 for a case), format, next, rewards.onComplete
  chapters/<chapterId>/
    chapter.json             title, livingDojoNode, objective, laps, storyStops, bouts, rewards.firstClear, retells,
                             consolation.tornPage ({ id, title, text }: what a lost run still files on the Corkboard)
    script.json              scenes of beats (third person; a line or caption over 140 characters plays as continuation beats)
    script.md                optional: the same script written screenplay style (see "Scripts in Markdown" below)
    board.json               spaces (x, y as % of a portrait board), edges, start, bossGate, wings
    events.json              the chapter's own events: at least 12 a first run can meet, plus 6 marked replayOnly
  events/act-<n>.json        the act's pool
  events/global.json         the general pool (60 in the demo)
  perks.json  deskItems.json  dice.json
```

The smallest complete example is `tests/fixtures/story-packages/late-shift/`: one playable chapter and three planned
ones, written only in JSON. The tests load it, validate it, play it to the end and pay its Gold Stars.

A chapter that is not written yet can be listed with `{ "id", "title", "status": "planned", "tease" }`: it counts toward
the arc's 4-6 chapters and shows as "coming soon".

### Round 2 notes (Dec 12)

- **Story v2 is the only Story.** The 41 fighters' Classic campaigns are being turned into v2 arcs (39 new arcs;
  Parry and Bento already have theirs) by a generator
  (`scripts/story/story-classic-plan.mjs`, being built, not on main yet). The Renewal Hearing becomes the final arc. Night
  Book replays fold into the Highlight Binder; the NIGHT BOOK caption voice stays.
- **Generated files.** In `act-one-invoices`, `package.json`, `arcs/*.json`, `chapter.json`, `script.json`,
  `board.json` and the generated entries in `events/act-I.json` are built by `npm run story:import`; a hand edit to
  them fails `npm test`. Writers deliver their strings as a copy sheet instead (see
  `docs/for-chatgpt/story-round-2.md`). The hand-authored files are `chapters/<id>/events.json`, `events/global.json`,
  the `"source": "writer"` entries of `events/act-I.json`, `perks.json`, `deskItems.json` and `dice.json`.
- **"Draft:" convention.** Placeholder copy invented by the engine team starts with `Draft:`. The writer's pass
  replaces it and removes the prefix. Nothing that starts with `Draft:` ships.
- **Story words only.** Story packages use Story words: Desk Items, Receipts, levels and perks, dice, World Changes,
  Gold Stars, Lost Property (the `treasure` space, formerly the Supply Closet). Never use the Corporate Ladder's words
  or game-wide feature names as Story labels. The one canonical list of which words belong to which mode is
  `docs/for-chatgpt/PROMPT-round-2.md` §3 rule 7. Ladder content that a World Change adds uses Ladder words (Petty
  Cash, not Receipts).

The JSON Schema for every file is `content/story/schema/story-package.schema.json`.

## Scripts in Markdown

A chapter's script may be written as `script.md` instead of by hand in JSON. Convert it with
`npm run story:script -- <package id or chapter folder>`, which writes `script.json` (what the game reads); `npm run
story:check` fails if the two ever disagree. To start from an existing chapter, `npm run story:script -- <chapter
folder> --to-md` writes its `script.md`.

```
# parry-3.open @ first-aid-certification-classroom
CAST: Gramma Uppercut (left), Auntie Parry (right)
LEGACY: 001-chapter-3:preMatch

NIGHT BOOK: Entry. Seven p.m. Mrs. Parry went into Mrs. Gramma's falling class with the dish under one arm.
GRAMMA [taunt, flat]: Is this about the lid or the boy?
PARRY [thinking] {reveals EVT-17}: Both.
ACTION: Gramma holds up the lid.
? What does Parry say?
  - Admit she has been catching him {flag arc.parry-admitted; xp +3}
  - Blame the invoice printer {flag arc.parry-blamed-printer; goto parry-3.printer}
GRAMMA {when arc.parry-admitted}: Then fall properly once.
MEMO: To all staff. The invoice printer is not to be blamed. Signed, C.

# parry-3.printer
VARIANT {when world.invoices}: parry-3.printer-taped
VARIANT: parry-3.printer-plain
```

- `# <scene id> @ <backdrop>` starts a scene. `CAST:` lists who is on stage (`(left)` or `(right)`); `LEGACY:` lists the
  v1 scene keys it replaces (only to migrate old v1 saves; new arcs leave it out).
- `NAME: text` is a spoken line. `[pose, expression]` after the name sets the stage. Names are the package's aliases
  (`PARRY`), a speaker's aliases or name in `content/story/speakers.json`, or a fighter's full name (`Auntie Parry`); an
  unknown name is an error that suggests the closest one.
- Captions are `NIGHT BOOK:`, `MINUTES:`, `NARRATOR:`, `MEMO:`, `STICKY NOTE:` and `OVERHEARD:`; stage directions are
  `ACTION:`, and `CUT:` and `ILLUSTRATION:` take their fields in braces (`CUT {backdrop break-room-sink}:`).
- `? prompt` asks a choice; each option is a line starting `- `. In braces: `flag <name>` sets a flag, `xp +3` (also
  `receipts`, `hp`, `maxHp`, `focus`) changes a number, `goto <scene>` jumps, and `effect { ...json }` is any other
  effect from the one effect schema.
- Any beat may carry `{when <flag>}` (or `{when { ...condition json }}`), `{reveals <canon event>}`, `{cue {"sfx": "..."}}`
  or `{account ...}`; separate several with `;`. Lines over 140 characters are a warning: they play as continuation beats.
- Beats are numbered `b1`, `b2`, ... in order; a beat that needs a fixed id writes `{id c1}`.

## The rules a package must follow (checked by `npm run story:check`)

- Every arc has 4 to 6 chapters, or is a **case** (`"format": "case"`, docs/story/rebuild-2026-12.md): one chapter for the fighter's whole testimony, held to the case bar: at least 12 first-run and 6 replay-only events of its own and no shared decks (`events.mix` chapter 1, act 0, global 0), a `setPiece` that is one of its story stops, a verdict bout never easier than its fights, and `livingDojoNodes` listing every Living Dojo chapter it files. A case's files are the writer's: `story:import` never generates them. Every playable chapter has a boss (`bouts.boss.opponentId`), a board and a script.
- The protagonist fights every bout of their arc (a Story loan: the player does not need to own them) and never fights
  themselves.
- A board has 24 to 40 spaces, every space has a way forward, and the start can be reached again from every space.
  Story stops and the boss gate sit on every way round the board. Where the path splits, the branches must differ by
  wing theme or by what is on them, never only by length or cost.
- A speech line, caption or stage direction over 140 characters still works: it plays as continuation beats, split at
  sentence breaks (story:check warns, so you can split it yourself where you want the pause). An event's text has a hard
  140-character limit per paragraph.
- A chapter lost and tried again keeps the story already seen: its story stops do not halt the peg again, except a stop
  whose scene asks a choice, which plays again so the choice is made on this try too.
- Voices: an event's `delivery` is `night_book`, `memo`, `sticky_note`, `overheard`, `cast` (a character speaks),
  `minutes`, `bulletin`, `narrator_caption` or `receipt` (the slip itself). No voice may be more than 40% of a chapter's
  own events; mix them.
- Every event has a free "Walk away" option; costs are negative amounts and show first; a gamble can cost at most 6 HP
  or 5 Receipts; chains (`next`) never loop; random events never set `world.` flags (only authored story does).
- Speakers resolve to a fighter, a speaker in `content/story/speakers.json`, or a package alias (write `"speaker": "PARRY"`
  when `package.json` has `"aliases": { "PARRY": "<Catalog ID>" }`).
- An event may start a fight, an elite or a carbon with `bout.now`; the boss is fought only at the boss gate.
- Rewards use the career pipeline's kinds. Gold Stars, the Forge's upgrade material, are
  `{ "kind": "forgeMaterial", "id": "gold-star", "amount": 2, "for": "protagonist" }`, paid once per chapter
  and once per arc, ever.

- Every board names its shape in `topology`: `hand` (positions placed by hand over the board art), `ring-wings`,
  `figure-8`, `two-loops`, `switchback` or `hub-spokes`. A package's playable chapters use at least four shapes. The
  shape is how the board is drawn; the rules read only the spaces and their edges.
- To place spaces on delivered board art, run `npm run dev` and open `/dojo-deckbuilder/spot-picker.html`: pick the
  chapter, load the art, drag each space onto it (or select it and tap where it goes; arrow keys nudge), watch the
  "too close to tap" warning, and download `board.json` into the chapter's folder. The page is never in a build.
- Every board has at least one shortcut tube (`"kind": "shortcut"`, `exit`, `cost` in Receipts), and about one space in
  six acts when the peg passes it (a hazard, a witness, the Front Desk, or a noticeboard with `passing`).
- A board goal (`objective`) needs as many ways to progress as its `count`: spaces with `"objective": true`, or exact
  landings that give progress (`"exact": { "effects": [{ "kind": "objective.progress" }] }`, on the Front Desk for "land
  exactly on the Front Desk").
- A fight space can pin its own bout: `"bout": { "opponentId": "<Catalog ID>" }` on a `bout` space (give it a `label`,
  such as "Rematch at the hatch"). Each bout kind can name its scenes: `scene` (before), `onWin`, `onLoss`.
- An arc hands over to the next lead with `next`: `{ "arcId", "when": { "arcComplete": "<this arc>" }, "chapterId",
  "scene", "stamp", "tease" }`. The `scene` is written in that chapter's `script.json`; it plays before the first roll
  when the player meets the new lead from the arc complete screen (not when the chapter is replayed), and the chapter
  is filed under the `stamp` ("Crossed Paths"). The next arc's `opensAfter` usually names the same condition.
- An elite pays a pick of two Desk Items or one rare perk; a routine fight can be quick-filed at the package's
  `rules.quickFile.minOdds` (default 75%) for `rules.quickFile.xpShare` of its XP (default all of it: Story's Auto pays as by hand). Elites and the boss
  are always fought on the mat or watched.

Missing art is a warning, never an error: every screen has a paper placeholder. A sprite pose is different: a beat's
`pose` and a cast member's `pose` must be one of the poses in `app/mat/fighter-sprites.ts` (`ready-stance`, `strike-high`,
`taunt`, `victory`, `thinking`, …); a misspelt pose is an error, with the closest real pose suggested.

`npm run story:check -- --sim 200` also plays every chapter 200 times from seeds and checks the bands: 14-20 rolls,
2 laps, 3-4 bouts, 5-7 level-ups, 8-12 events met, at least 85% of runs reaching the boss gate, no voice over 40% of the
events met, no repeated events, no perk offered twice, every level-up with two fight perks, every lost run paying a
consolation, no soft-locks, and at least 3 board changes as each new lap begins (in 95% of laps).

## Laps change the board

As each lap after the first begins, the board changes and the changed spaces wear a "New" tab for that lap. A chapter's
own changes go in `chapter.json` `laps.mutations` (`{ "onLap": 2, "label": "Someone has put the kettle on", "effects":
[{ "kind": "board.plant", "tileKind": "rest", "ahead": [1, 4] }] }`). On top of those, the package's `rules.lapMutations`
apply every lap from lap 2; the engine's defaults are: the shop restocks, a visited event becomes a **Carbon challenge**
(an optional bout off the docket that pays a card pick; a loss halves HP and never ends the run), a new event is planted
ahead, fights already won become training, and a closed door is propped open. A change is announced only when it changed
a space. Set `laps.defaultMutations: false` on a chapter to use only its own.

Board effects for mutations: `board.plant` (`tileKind`, `ahead: [min, max]`), `board.transform` (`from`, `tileKind`,
`where`: `any`, `visited` or `won`; one space, or every one with `all: true`), `board.restock`, `board.door` (`state`
`open` or `closed`, `all`), `board.swap` (`within`). The board's skeleton (start, gate, story stops, doors, keys,
crossroads, shortcuts) never changes.

## World Changes: the story changes the game

A chapter can change the game outside Story Mode. Write them in `chapter.json` as `worldChanges`; each fires **once
ever**, when the chapter is first won (`"when": "win"`, the default) or when a beat with `"reveals": "<canon event>"` is
shown (`"when": { "revealed": "EVT-17" }`), and prints a Bulletin on the receipt listing exactly what changed. The
Saga screen keeps "World changes so far".

```json
"worldChanges": [{
  "id": "wc-invoices-everywhere",
  "when": "win",
  "bulletin": { "headline": "WX-19 invoices are now issued Department-wide.", "body": "Every desk has a stack." },
  "effects": [
    { "kind": "flag.set", "flag": "world.wx19-everywhere" },
    { "kind": "location.variant", "location": "office-cubicle-maze", "variant": "invoices-taped" },
    { "kind": "jobBoard.add", "contracts": ["job-world-wx19-refund"], "flag": "world.wx19-everywhere" },
    { "kind": "ladder.eventAdd", "events": ["world-falling-class-audit"], "flag": "world.falling-class-audit" },
    { "kind": "banter.add", "lines": ["world-wx19-parry-1", "world-wx19-bento-1"], "flag": "world.wx19-everywhere" },
    { "kind": "home.pin" }
  ]
}]
```

| Effect | What the player sees | What else you deliver |
|---|---|---|
| `flag.set` | Nothing by itself: story conditions (`worldFlag`) and other modes' content read it | a `world.` flag |
| `location.variant` | Quick Duel and the mat: that place shows its variant backdrop and a taped note | optional art `app/assets/locations/backdrops/<location>--<variant>.webp`; `location` is a backdrop's file name |
| `jobBoard.add` | Job Board: the contract is posted every day, for this player only | the contract in `content/job-board.json` with `"requires": { "worldFlag": "<the flag>" }` |
| `ladder.eventAdd` | Corporate Ladder: a new event stop in runs begun after it | the event in `content/ladder-events.json` (`id`, `deck`, `bands`, `rarity`, `requires`, `title`, `text`, `options[].effects` as `{ kind, amount }`) with the same `requires` |
| `banter.add` | Any non-story bout: the speaker may open with the line before the bell (after a line aimed at this opponent, before first-meeting and general lines), until it has been said recently | the line in `content/world-banter.json` (`id`, `speakerId`, `text` of 140 characters or fewer, `audience`) with the same `requires`; the speaker needs a voice file |
| `home.pin` | Home: the Bulletin is pinned on the Department Bulletin until read (Home is gaining a Today page and a Memo of the Day; this effect is unchanged for now) | nothing |
| `eventPool.add` | Story boards: new events | events in the package with `"requires": { "worldFlag": "<the flag>" }` |
| `careerReward` | A career reward, once | `{ "reward": { "kind": ..., ... } }` |

`npm run story:check` checks that every contract, event or banter line a World Change names exists and is gated on a flag that same
World Change sets, that locations exist, and that ids are unique. Random events never set `world.` flags.

## Perspective links between arcs

- **Same event, other side:** list the canon event in `retells` on both chapters (in different arcs). The later one's
  first scene shows a margin note: "You saw this from Parry's side in Arc 1, ch 2". The Bible must list both leads.
- **Minor character becomes the lead:** `arc.introducedIn: { "chapterId", "scene" }` puts a brass "Lead in a later arc"
  tab on that character in that scene.
- **Hand-off:** `arc.next` (above) plays the next lead's switch scene and files the stamp.

## Seasonal and special event sets

Extra events can ship as a **set** that is switched on in data, by a date window, or both, without code changes. Put
each set in `events/sets/<set id>.json` inside the package:

```json
{
  "id": "winter-party",
  "label": "The office holiday party",
  "tease": "Someone has hung tinsel on the fire extinguisher.",
  "enabled": true,
  "window": { "from": "12-01", "to": "01-06" },
  "weight": 0.3,
  "mode": "add",
  "events": [ ... events in the usual shape ... ],
  "perks": [ ... optional perks in the usual shape ... ]
}
```

- `id` matches the file name. `enabled` (default `true`) is the switch: set it to `false` to ship a set dark.
- `window` ("MM-DD" to "MM-DD", may run across New Year) limits it to a season; leave it out for a set that is on
  whenever it is enabled.
- `weight` is the set's share of the draws (default 0.3, more than 0 and at most 1); `mode` is `add` (on top of the
  chapter, act and general pools) or `replace-global` (the general pool rests while the set runs).
- A set's `perks` are offered only while the set is on.
- Which sets are on is decided when a chapter starts (from the player's date) and kept with the run, so a replay or a
  reload deals the same events. The same event rules apply as everywhere (free Walk away, costs first, no voice over
  40% of the set, no world. flags).
- `npm run story:check` validates each set; `npm run story:check -- --sim 200` also plays every chapter with all sets
  on and fails a chapter that leaves its bands.

To ship a season: add one file, check it, done. To retire it: set `"enabled": false` or delete the file.

## Perks

`perks.json` lists perks: `id`, `name`, `text`, `rarity` (`common`, `uncommon`, `rare`), `tags`, `board: true` for a
perk that only changes the board, and `effects`. A perk is offered at most once a chapter (aim for 40 or more). A
stronger version names what opens it with `unlock`: `{ "perks": ["<id>"] }` (an upgrade), `{ "perks": ["<a>", "<b>"] }`
(a synergy) or `{ "tag": "guard", "picks": 2 }` (a Mastery); it is offered as an extra fourth option once open.

## Lots of events

Events come in four rarities: `common`, `uncommon`, `rare`, `legendary`. No lap goes by without something uncommon or
better: once a lap has dealt `rules.pityAfter` events with nothing uncommon, the next one is drawn from the uncommon and
rarer events (the demo sets `pityAfter: 0`, so each lap's first dealt event is the special one). A chain's follow-up
(`next`) counts as special too. Give every chapter pool a few uncommon events so the floor has something to draw;
`npm run story:check -- --sim 200` prints "laps with nothing uncommon" and fails above 0.


Quiet landings deal an event (`rules.eventLandings`, by default `storySeen`, `storyLocked`, `gateClosed`, `witness`,
`door`), and a space with `"passing": [{ "kind": "event.draw" }]` (a noticeboard; give it a `label`) deals one as the
peg passes it: the peg stops, the event plays, and the move carries on with the pips left (an option that moves the
peg by steps adds to them).

## Space kinds

start, bout, elite, boss-gate, event, shop, rest, training, story, treasure, hazard, crossroads, shortcut, witness,
door, key.

## Effects and conditions (one vocabulary for everything)

Effects: `xp`, `receipts`, `hp` (or `"full"`), `maxHp`, `focus`, `card.add` (a `cardId`, or a `pool` with `offer: 3`
for pick-one), `card.remove`, `card.copy`, `card.fromDeck` (`to: hand | deckTop`), `deskItem.add`, `token.add`
(`nudge`, `reroll`, `pocket`, `spareUniform`), `dice.add`, `modifier`, `move` (`steps`, `range`, or
`to: { nearest: kind }`), `board.plant`, `board.swap`, `board.door`, `board.state`, `board.reveal`, `bout.next`
(`seat: you | opponent`, `hp`, `focus`), `bout.now`, `iou` (`dueAt: nextBout | lapStart | bossGate | chapterEnd`),
`flag.set`, `flag.clear` (`run.`, `arc.`, `world.`), `event.next`, `event.draw` (deal an event now), `curse.add`, `curse.clear`, `objective.progress`.

Conditions: `flag`, `notFlag`, `allOf`, `anyOf`, `not`, `arcComplete`, `chapterWon`, `lapsDone`, `lap`,
`storyStopsSeen`, `level`, `hpAtMost`, `receiptsAtLeast`, `protagonistTag`, `worldFlag`, `objectiveDone`.

## Art and components a package can ask for

Referenced by logical id, resolved in order from the package's art folder, the location backdrops, the fighter sprite
packs and the chapter illustrations (`docs/story-mode-asset-requests.md` lists sizes and formats):

- a portrait board sheet per chapter (1080 x 1920), with the space positions read off it by the dev-only spot picker;
- a backdrop per scene location (portrait), and dialogue poses or expressions beyond the 32 combat poses;
- busts for the non-fighter speakers; arc covers; chapter title cards;
- event illustrations (optional: an event without one shows its icon on a taped index card);
- reference art for the dice, the prize wheel and the peg (the shipped versions are drawn in SVG).

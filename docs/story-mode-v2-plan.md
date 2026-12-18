# Story Mode v2: the plan

> **Superseded where it differs (Dec 11).** The owner's Saga vision (third-person arcs, battling as the protagonist,
> a real board per chapter with dice and a travelling peg, lots of events, growth inside a chapter, Gold Stars,
> World Changes) is specified in `docs/story-mode-v2-framework.md`, which supersedes this plan wherever the two differ.
> The ledger (`docs/story-mode-v2-changes.json`) is re-aimed there, and its milestone lines now live in the framework.
> This plan remains the record of the performance study, the reference study and the critique; what carries forward
> from it is listed in the framework's Appendix B.

**Revision 2, Dec 7.** This revision folds in the owner's newest message, the completeness critique (46 items), the
study of the two roguelikes the owner named, and the measured performance baseline
(`docs/story-mode-v2-performance.md`). Appendix A shows the critique items one by one, Appendix B the points we did not
take and why, and Appendix C the reference patterns we turned down.

Owner (Tommy), Dec 7, newest: "For story mode v2, I want to see at least a hundred measurable changes. This is not a
fix or an update; this is a true v2. It needs to have dramatically improved performance. It needs to be significantly
better in every aspect that's measurable. Some good references that you can use are Capybara Go and Rogue Legends.
Both of these have excellent roguelikes."

Owner, Dec 7, earlier: "I think we need to really focus some time and energy on story mode, right now the core is there
but the Implementation is kinda trash. I want you to rebuild story mode (use the data and story we already have) but
rebuild the interface, make it something I WANT to play, make it fun, make it the penultimate mode, get that auto play
with enhancements working for it, make me crave coming back for more, this is a full overhaul not just a tweak."

Earlier wishes (docs/archive/roadmap.md Phase 4, now brought forward): "at least 100% better in every possible way"; an improved
story that explains major events in the Paper-Fu universe; "a paper map where it stamps the levels that you complete and
you hop over the ones that you go past. It would have a pop-up window that shows you the battle that you can then drill
into and go into the battle and take over. Other events would also be in that same pop-up style window, hopefully fully
animated"; deeper roguelike elements; inspect the full card you could draw; auto-battle built on the Corporate Ladder's
and amped up; stop any battle at any point and take over; fully Second Printing.

---

## 1. For the owner, in plain English

### What you get

- **Every act becomes a hand-drawn paper map.** Your token walks a pencilled road. Spaces you finish get an ink stamp,
  and spaces you jump over get a pencil arc. A finished sheet earns a brass "Filed in full" seal.
- **You choose where you land.** You hold two **Hall Passes** (for example "2" and "3"), and each one shows the space
  it lands on. Hop the fight to save HP, or land on it for the card.
- **Every space opens the same pop-up card** (the **Docket card**): a battle with both fighters, the opponent's whole
  deck and odds; or an event, a shop, a rest or a story scene, each with its own short animation.
- **Every battle can play itself.** Pick **Watch** (1x, 2x or 4x, with coaching calls), **Fight it myself** or
  **Quick-file** (the result in about a second). While watching, **Take over** drops you onto the real mat at that
  exact moment, and **Hand back** returns the fight to your agent.
- **Runs go deeper.** 24 Desk Items (half of them change how you play), item pairs that unlock a bonus, a run money
  called Receipts with shops, one-use Corner Kit boosts, optional difficulty Clauses, starting Briefcases, and events
  whose choices come back later.
- **Reasons to come back that never nag.** One shared Night Shift page a day (no streak to lose), the Stamp Ledger,
  unlocks that carry between runs, and "The Case So Far", which explains the universe's big events as you uncover them.
- **Your saves carry over**, and the story text you have stays as it is.

### What "measurable" means here: 147 changes, each with a before and an after

The change ledger, `docs/story-mode-v2-changes.md` (data: `docs/story-mode-v2-changes.json`), lists **147 distinct
changes** (SM2-001 to SM2-147). Each has today's value (measured, counted from the code, or absent), a target,
how we check it and the build that delivers it; each build in §10 lists its ledger IDs. The headline ones (phone
profile: iPhone 13, CPU slowed 4x, Fast 3G):

| | Today (v1) | v2 target |
|---|---:|---:|
| Load to a playable map (cold) | 9.4 s | **4.5 s or less** |
| Load to a playable map (repeat visit) | 5.9 s | **2.5 s or less** |
| Code downloaded to reach the map | 808 KB | **300 KB or less** |
| Open Story Mode to your first fight | 23.2 s, 17 taps | **9 s, 7 taps** |
| Won bout back to the map | 12.4 s, 4 taps | **3 s, 1 tap** |
| Pop-ups and scenes | 30 frames a second | **55 or more** |
| Bouts you can auto-battle | none | **all of them** |
| Scorecard (fun, map, auto-play, depth and 8 more) | 32.3 / 100 | **90.9 projected** |

### The builds, in order

1. **M1a, auto-play first.** The pop-up card and Watch / Quick-file on today's board, plus the speed split that cuts
   the download to the map roughly in half. You can watch your fights in the first build.
2. **M1b, the map.** The paper map, Hall Passes, stamps.
3. **M2, live take-over.** Watch any bout, take over at any moment, hand it back; the batch "file the easy ones".
4. **M3, run depth.** Desk Items, shops, Clauses, Briefcases, unlocks, The Case So Far.
5. **M4, polish and coming back.** The Night Shift, the Stamp Ledger, animations and sound, the final measurement.

### What I need you to decide (full list in §12)

1. Hall Passes instead of the spinner? (Recommended: yes.)
2. Does a watched or Quick-filed chapter count as won, foil and confidential records included? (Recommended: yes.)
3. Take-over pay: in proportion to how much of the bout you played. (Recommended.)
4. About 15 new event scenes are new story text. May we write them in the Bible's voice for your approval?
5. "Penultimate mode": did you mean the flagship, the best mode? (We built it that way.)
6. "Rogue Legends": we studied the 2025 mobile dice-board roguelike "Rogue Legend". Tell us if you meant another game.

---

## 2. Ground rules this plan keeps

- **AGENTS.md.** Light and dark are co-equal; 44 px targets; reduced motion; the Paper-Fu visual language (paper
  surfaces, ink-blue structure, ember action, brass certification, clipped corners, tape, stamps, offset paper
  shadows). Green is only for guard. Semantic tokens from `app/ui/globals.css`; decorative layers owned by their component.
- **One engine, and every rule has a home.**
  - No rules in `app/play/play-setup.tsx` or the mat's runtime modules. Nothing branches on a card ID or name.
  - Every bout is a real `EngineSession`. Every run choice and every bout seed is keyed from the run seed
    (`app/ladder/run-seeds.ts`). The only `Math.random` left in Story Mode is `newRunSeed`; chapters stop using it (§4.5).
  - **Every number and list is data in `content/story/story-mode.json`:** the pace deck and special passes, prices,
    odds thresholds, stop kinds, Desk Item, Kit, Clause and Briefcase effects, the corner's bot level, the incident
    cooldown. The take-over pay rule sits beside the auto-battle pay table in `content/packs.json`.
  - The run modules (`story-passes`, `story-economy`, `story-standing-orders` and the rest) are pure, framework-free
    and Node-tested, with no React imports. They are run-layer modules beside `app/ladder/run-kit.ts`, shared with the
    Corporate Ladder where they overlap. They are not mat logic.
- **Behaviour-sensitive changes are named as such** (AGENTS.md), each pinned by a regression test that ordinary play is
  unchanged: the solo and Boss Blitz mats restoring from a launch request (§4.5), the `EngineSession` `driveSeats`
  option, the Hand back control in the mat chrome, and the mat's quick return for Story bouts.
- **The story stays the source.** `content/story/story-mode.json`, `content/story/campaigns/` and `docs/story/` are used
  word for word. New text is of two kinds, and both go to the owner per milestone after `npm run story:check` and the
  canon checker:
  - connective text: names, button and choice labels, generic lines;
  - **new incident scenes** (about 15, §4.8). This is new story text, sourced from `docs/story/events.json`, and needs
    the owner's yes (O-4).
- **Owner decisions carried forward** (rows 205-243): 205-207 and 214 (the Bible is canon; D-16; one act per run;
  checkpoints keep the story); 209 (auto-battle pays 60% Merit, 750 a day, no bonuses, tickets or stamps); 220 (Carbons
  never speak; locked acts stay sealed); 222, 230, 234 (the Care Package; Campaigns retired; old links land); 225 (the
  Second Printing cut-over comes before v2); 229, 232 (a bout is never lost; the result is noted the instant it ends);
  233 (the pager's two-finger page turn); 236 (Home leads with your own game; dailies are one quiet row); 238 (no
  sideways scroll); 239 (board token and avatar); 240 (Field Commendations, awaiting the owner).
- **Out of scope.** Rewriting existing story text, new combat rules, card copy, and the full game-mat redesign.
- **IP.** Genre conventions only. Nothing copies another game's name, feature names, art, characters or look. Map icons
  are Paper-Fu objects (invoice, stamp, mug, locker key), never the familiar skull, campfire and chest set. No
  figurine-on-a-table presentation. Clauses are unnumbered and named in the Bible's voice, not a numbered tier ladder.
  Every milestone's acceptance has an IP review line (§10).

---

## 3. What we took from the reference games

The owner named two games. We studied their **mechanics only**. Nothing of their names, feature names, art or look
comes across. The research could not open the store pages (WebFetch was blocked), so it works from search summaries:
the shape of the design, not exact numbers.

- **Reference 1** is a one-button, day-by-day idle roguelike: every tap advances a day and deals an event, fights are
  automatic, and the choices are the game.
- **Reference 2.** No game is called exactly "Rogue Legends". The closest fit, and the one we used, is the 2025 mobile
  **dice-board roguelike "Rogue Legend"**: a token moves across a tile board, tiles trigger fights, buffs, shops and
  chance events, fights are automatic, and a pick-one-of-three perk follows each fight. It matches the owner's own
  stamped-map wish. A third game with a similar name, a classic lineage roguelite where each death passes the run to
  one of three heirs, was studied for the coming-back loop (O-14 asks which one the owner meant).

What players praise in these games: almost no friction, build identity from small picks, the "one more push" loop.
What they criticise: repeated events, tapping fatigue with no auto, few real decisions, a build ceiling after an hour,
paywalls, energy, ads and paid speed. Each pattern below is marked **Adopted**, **Adapted** or **Rejected**.

| # | Pattern (mechanic) | Verdict | How it lands in Story Mode v2, and why |
|---|---|---|---|
| R1 | One-tap advance with an auto toggle | **Adapted** | Hall Passes stay a choice, but when both passes land on the same kind of space, or a STOP clips both to the same space, the token moves with no tap (§4.3). **Standing Orders** is the auto toggle with an editable stop list (§4.6). Fixes the reference's tapping fatigue without making movement a non-choice. |
| R2 | Every step pays something | **Adapted** | No landed space is empty (the generator already turns an empty space into "?"). Hopped spaces pay **nothing by default**, so hopping stays a trade; "every hopped space pays 1 Receipt" exists only as a Desk Item, a build choice. |
| R3 | Pick one of three after a fight; archetypes; payoff picks; rarity | **Adopted** | Offers stay one of three with a reroll. Offers are tagged by archetype from existing card keywords and subtypes (Attack, Kata, Guard, Equipment, Focus), a **build meter** shows the run's lean ("Kata-heavy, 4 of 6"), and after two picks in a tag the seeded weights lean toward it (weights in data). Rare picks get the brass certification mark, never green. Payoff effects come only from Desk Items with a generic "tag count ≥ N gives a boon" resolver, never new card rules. |
| R4 | Relics that combine | **Adopted** | **Matched sets**: two related Desk Items declared as a pair in data unlock a named bonus through one generic resolver (the code never branches on an item ID). A stamped "Matched set" note shows it. At least 6 sets. |
| R5 | Visible risk on forks; elites as high-variance nodes | **Adopted** | The fork card shows the whole stretch, its icons and expected payout (cards, Torn Pages, Desk Item chance, HP risk from the odds model), and a one-line verdict after the fork ("Risky road: +2 cards, −7 HP"). Escalation is the optional **Senior** upgrade on a Carbon and the Clauses. |
| R6 | Two-way choice events with visible stakes; no repeats | **Adopted** | Choices show effect chips before you pick. Each act gets at least 4 choice incidents. An incident never repeats within a run, and a cross-run cooldown means the 20th run deals ones you have not seen lately (§4.8). |
| R7 | Short chapters sized for a phone session | **Adopted** | Target: one page in 5 to 8 minutes with Watch at 2x and Standing Orders, an act in a few sessions; the save is written after every space. The Short board stays for quick play. |
| R8 | Watchable auto-battle with speed tiers, readable beats | **Adopted, minus the lock** | 1x, 2x, 4x, Step and Skip are free from the first bout. Readable beats (card played, damage, Focus, statuses, Combos, Momentum), coaching lines, a three-line "Why I lost" from the Incident Report, and Take over at any beat. Speed is never locked behind progress or payment. |
| R9 | Losing still moves you forward; choose among three run starts | **Adapted** | A failed run advances Deeds (the unlock tracks) and its restart screen stamps what you kept. Each run start offers **three Briefcases** from those unlocked (§4.8). |
| R10 | Silly traits as comedy | **Adapted, small, M4 stretch** | Cosmetic, narrative-only "Assignment notes" on the Briefcase slip (for example a changed announcer line), drawn from existing Witness lines. Never a hidden penalty. |
| R11 | Limited permanent meta progression | **Adapted** | One track: the **Filing Cabinet**, unlocked by **Deeds** (things you do), with no second currency to grind. Power stays capped so story bosses still matter, and every unlock reads as story progress (Night Book, Corkboard). |
| R12 | Boss gates and readiness | **Adopted** | The page's boss stamp is drawn from the first space; its deck opens in the inspector; the odds slip ("if your agent fights") is the readiness check. The Care Package stays an assist after a knockout (decision 222), never a purchase. |
| R13 | The board and token as a toy | **Adapted** | The pass tears off the tray, the token hops, the stamp thumps. A pure dice roll is **rejected**: it is v1's non-choice. |

Patterns rejected outright are in Appendix C (energy, gacha, ads, paid or locked speed, many currencies, gear and pets,
idle income, guilds, harmful random traits, numbered difficulty tiers, streak chores).

---

## 4. The design

### 4.1 Structure of the mode

- **A run spans one act; checkpoints keep the story** (story-mode-roguelike.md D1-D2). A knockout with the Spare
  Uniform spent restarts the page with a fresh kit and offers the Care Package, as in v1.
- **Lead and Testimony, one rule said out loud.**
  - **Your Lead** is the fighter you pick at the act's start (card face, ability, HP and starter deck, each
    inspectable). The Lead fights every board bout with the run's HP, deck and Desk Items.
  - **A chapter is a Testimony.** The page's testifier fights it as written, at full HP, and it never costs run HP.
  - **Testimonies are seeded and printed like the run.** The seed is `keyedRng(run.seed, page, nodeId, attempt)` with a
    stored attempt counter, so a retried chapter is a new bout and a reload is the same bout. Recommended: a Testimony
    uses the run's printing (O-11; `content/edition-policy.json` today says chapters follow "story").
  - Every bout's Docket card carries a **Who fights** strip: "Your Lead · run HP 18/25 · your kit · Second Printing",
    or "Testimony · Gramma Uppercut fights as written · your run waits · Second Printing".
  - **A Testimony win feeds the run:** the testifier joins your Corner as a Witness (v1 rule) and you get a **Testimony
    pick**, one card from the testifier's starter deck (existing fighter data) in the run's printing.
- **The flagship mode.** Story Mode becomes the first tile on the Play hub, and its cover leads with one ember button
  (Begin, Continue or Go to the hearing). Home keeps decision 236: it already leads with a Story Mode run in progress,
  and that Continue card gains a map thumbnail and the stamp count. O-10 confirms "penultimate".
- **Second Printing.** After the cut-over (decision 225), new runs default to the Second Printing. CI simulates all six
  acts and the finale on each printing (§10, M2). `story:check` verifies that every Corner Kit, Desk Item and Briefcase
  effect resolves to cards in both `marketFor` pools (`app/ladder/run-kit.ts`). Ringside shows Momentum, Learned Combos and
  Location changes.

### 4.2 The paper map

- **One sheet per act, two zoom levels.**
  - **The act sheet** (zoomed out) is the whole act as a drawn page. Landmarks come from the act's `board` field,
    drawn from a reusable SVG vignette kit (kitchen, grocery aisle, serving hatch, front desk, equipment cage, lab
    dock, stage, parking lot, lost property, auction table, archive, reading room, side entrance, Room 6). Key pages
    are solid ink legs, side pages dotted spurs, interludes margin vignettes. The ADMINISTRATOR door sits at the top,
    the Interim Ruling is a brass seal at the end. A locked act stays sealed (decision 220).
  - **The leg view** (zoomed in) is where you play: one page's spaces on a curved road; forks split for real.
  - "Fold out" is a button or the `-` key. There is **no pinch gesture**: the browser's own pinch-zoom always works
    (no `user-scalable=no`, no `touch-action: none` on the map or sheet).
  - **The camera follows the token, but never fights you.** Once you pan or scroll by hand, it stops following until
    the next move. Under reduced motion it jumps.
  - This replaces `PageBoard`, the stretch pager (`app/story-board-stretches.ts`) and `ActMap`.
- **Fog with clear information.** The current stretch and the next fork are fully drawn; further stretches show only
  their shapes under a paper fold. The fork forecast (v1 `laneForecast`) is always readable.
- **Layout is pure and seeded.** `app/story-map-layout.ts` turns (page board, act, run seed) into coordinates: a seeded
  spline through the landmarks, forks that branch and rejoin, space centres at least 56 px apart at phone scale, the
  same drawing for the same seed.
- **Drawn, not filtered.** Pencil strokes are pre-baked as SVG paths with a tokenised dash. There is no `feTurbulence`
  on the live leg view (it is too slow on phones). No raster art.
- **Art direction gate.** An art-direction spec (line weights, palette tokens per theme, stamp shapes, tape, how a
  landmark is drawn) is written first, and the owner reviews **3 vignettes in both themes** before the other 11 are
  drawn (O-13).
- **Keyboard and screen readers.**
  - The map is **one tab stop with roving focus**: arrow keys move along the path (and choose a branch at a fork),
    Enter opens the Docket card, Home and End jump to the start and the current space.
  - Each space announces position, kind, state, hopped and route-not-taken ("Space 4 of 9, risky road, Carbon,
    hopped").
  - **"Spaces as a list"** is an equivalent list view for screen readers and for 200% zoom.
- **Stamps and hops.**

  | What happened on the space | Mark |
  |---|---|
  | Finished (event resolved, shop visited) | Ink-blue SEEN stamp |
  | Testimony won | Ember FILED stamp |
  | Elite won | Brass CERTIFIED stamp |
  | Carbon won | The invoice slip, stamped PAID IN FULL |
  | Spared (a loss with the Spare Uniform) | Ink SPARED stamp |
  | **Tiers**, added to any stamp | Gold ring (no damage taken); Clause seal (filed under one or more Clauses); ember "Fought it myself" edge; brass Night Shift corner |
  | Hopped over | A pencil arc and a "passed" tick; icon at 70% ink, text 4.5:1 or better |
  | Ahead | Clean paper, full ink |
  | The road not taken | Light pencil cross-hatch |

  Each stamp has a seeded rotation (±6°) and offset, the same on every visit. **Dark mode has its own stamp tokens**:
  no `mix-blend-mode: multiply` on night paper (stamps would vanish), and the SEEN stamp meets 3:1 non-text contrast on
  dark paper. A STOP flag uses `--pf-danger` plus an icon plus the word STOP, never colour alone.
- **Story lives on the map.** The act opener, page tease and bridge are written in the margin; Corkboard finds are
  taped where they were found; the Recruit's record is a strip pinned at the bottom-left; **The Case So Far** (§4.10)
  is a margin timeline.
- **The phone height budget is measured, not guessed.** At 390 × 664 the app header, the site thumb bar, the Run Dock
  and the safe area all take height. M1b measures them with the real chrome and uses `dvh`. **The site thumb bar is
  hidden on the map and the Docket card** (the header menu stays), so the map keeps at least 440 px. Phone landscape
  (664 × 390) uses a side sheet; tablet portrait gets its own layout (bottom sheet at 60%, map above).

### 4.3 Moving: Hall Passes (O-1)

- **The pace deck** holds 1, 1, 2, 2, 2, 3, 3 (in data), reshuffled with `keyedRng(run.seed, page, "passes", n)`. You
  hold two passes face up.
- **Landing previews.** Each pass shows its landing space as an icon and a label of 12 px or more. You choose a landing,
  not a number.
- **No empty choices.** When both passes land on the same kind of space, or a STOP clips both to the same space, the
  token moves at once with no tap and a one-line note ("Both passes reach the fork"). Only a choice between different
  landings is a decision, and only those count in measure 8.
- **Mandatory stops** (in data: forks, chapters, elites, key objects, the Interim Ruling) cut a move short and show a
  STOP flag before you choose.
- **Story is never lost by hopping.** An unread must-read beat (a Torn Page, or a before, after or during special)
  stops the token; a beat already read plays as a margin note in passing.
- **One movement path.** Special passes (Express 4, Detour, Errand 1, Hold) and the `move` encounter cards
  (`effects.move` 1 or 2, Acts I and VI) all go through `playPass`, so stops, must-read stops and hop arcs behave the
  same. **Detour** moves back one space but never back across a stop, a fork or a resolved chapter.
- **The Short board** uses a single "Move 1" pass.

### 4.4 The Docket card: one pop-up for every space

- **One component, `app/story-docket.tsx`, one anatomy:** a kind tab (clipped top-left, icon per kind: ENCOUNTER,
  TESTIMONY, ELITE, EVENT, SHOP, REST, STORY, FORK, WITNESS, AUDITOR), a header stamp area ("AMOUNT DUE: ONE REMATCH",
  shown, never spoken), a hero (the face-off, a vignette or the speaker), a body, and a pinned action bar with the
  safe-area inset (one ember primary, quieter secondaries).
- **Where it appears, and what kind of window it is.**
  - **Phone portrait:** a modal bottom sheet (native `<dialog>`, focus trapped, Escape closes, focus returns to the
    space), up to 88% height, with a map strip on top. Phone landscape: a modal side sheet.
  - **Tablet landscape and desktop:** a **non-modal panel** (`role="complementary"`, labelled) docked 420 px wide beside
    the space, with a leader line. F6 and a "Back to map" control move between panel and map; Escape closes it.
    Clicking another space while it is open shows a **peek** of that space (read-only) with "Back to your space".
  - **Nested dialogs.** The `CardInspector` opened from the Docket is the top dialog: Escape closes only it, and focus
    returns to the card tile inside the Docket.
- **Gestures, one per axis and surface.** The body's pager turns on a horizontal swipe inside the body; drag-to-dismiss
  works only on the sheet's grab handle (vertical); the two-finger trackpad page turn (decision 233) works on the map
  only, never inside the Docket. Each pairing is tested.
- **Cards inside the Docket are tiles, not squeezed faces.** On a phone the body shows card name tiles (12 px or more,
  44 px tall) or thumbnails; each opens the full inspector. Full faces appear inline only where there is room
  (desktop, and the Offers face, which gives each card a full page in the pager).
- **Faces** (each maps one v1 `Pending` kind, so v1 logic drives v2 screens unchanged in M1a):

  | Face | v1 pending / space | What it shows |
  |---|---|---|
  | Bout | `bout` (encounter, Carbon, Senior Carbon), act elite | Both fighters; Who fights; opponent's key cards, whole deck one tab away; prizes in concrete terms; odds slip "if your agent fights"; Corner Kit; Witness call; Care Package when due; Watch / Fight it myself / Quick-file with pay stated |
  | Testimony | `chapter` | The testifier and the opponent; "as written"; "Read the testimony" or "Skip to the bout" if already read; the same three ways in |
  | Event | `incident`, mystery | The event's text, 2-3 choices with effect chips (`describeStoryEffects`), "Later:" chips for delayed effects; its vignette |
  | Offers / Shop | `offers` (find, card pick, vending, supply, lost-found), shop | One full card face per pager page; inspect; a separate "Take this card"; reroll; "Leave it" with what you get instead |
  | Rest | dinner, dummy | The heal, the Dummy's line, the stamp |
  | Story | `scene`, Torn Page, key object | The scene player inside the card; after a bout, the victory, defeat and outro scenes play here |
  | Fork | `fork` | Both roads, forecast chips with expected payout, "Take this road" |
  | Witness / Auditor | `witness`, `auditor` | Pick a Witness (assist inspectable); pay or contest |
  | Page done / Ruling | `page-done`, `ruling` | TESTIMONY FILED banner, stamp count, the next page's tease |

- **Every event kind is animated, with a still twin** (M4, after the art gate): the vending drop, the Supply Closet
  shredder, steam for the dinner, the burn bin for a Destruction Order, the bell for `move` cards, the Lost and Found
  box, the Auditor's ledger, the Torn Page flutter. Choices "ink in" their effect chips. Under reduced motion each is a
  still drawing.
- **Thin events become honest.** v1's one-button "Carry on" cards (Free Lunch, Not Store-Bought and the other `heal`,
  `move`, `scene` and `loaner` encounter cards) become Story faces, not events. Mystery weights favour incidents with
  choices.

### 4.5 Bouts: Watch, Take over, Hand back

**In M1a** Watch and Quick-file arrive on today's Quarterly Review `CoachedBout` and the Ladder's bout reel, for
encounters, Carbons and Testimonies (all Quick Duel). **In M2** `LiveBout` replaces it, adds the act elites (Boss
Blitz) and the Hearing, and brings live take-over.

- **`LiveBout`** (pure, `app/story-live-bout.ts`) generalises `CoachedBout`.
  - **Who plays is separate from who is human.** `setup.humanSeats` stays `[0]` ("the player's seat") in every Story
    bout, whether watched, taken over or handed back, so the Care Package (`withAllowedAssists`) and `matchReceipt`
    always see the same setup. A new generic `EngineSession` option, **`driveSeats`**, says which seats the bots step.
    Watch drives `[0, 1]`; Take over drives `[1]`. This is a generic engine-session change with its own test that a
    session without `driveSeats` behaves exactly as today.
  - **LiveBout owns the seat policy.** The duplicate `seatPolicy` in `app/ladder/ladder-page.tsx` and
    `app/today/quarterly-coaching.ts` goes. **The Ladder's `autoBattle` becomes `new LiveBout(...).skipToEnd()`** (a Ladder
    snapshot test proves identical results), and `CoachedBout` becomes a thin wrapper with "calls at rounds" (a
    Quarterly Review snapshot test). This is the owner's "borrow the Corporate Ladder's auto-battle code and amp it up",
    done literally.
  - `step()` runs the engine to the next visible beat. The engine computes about three beats ahead of playback, in
    slices of 8 ms or less so the main thread never has a long task.
  - `coach(planId, atBeat)` restores from the decisions up to the shown beat with the new policy, so a call lands on the
    beat you see. `takeOver(atBeat)`, `handBack(saved)` and `skipToEnd()` complete the set.
  - **The corner's bot level is data**: `"certified"` by default; "Sensei in the corner" (a Kit item) and a Desk Item
    raise it.
- **No save-scumming, and no lost bouts** (decisions 229, 232).
  - The moment the engine reaches a winner, the result is noted (`noteFinishedBout`), before playback shows it. It is
    revealed only on screen.
  - `run.live.beat` is saved on every shown beat (throttled to one write per 500 ms, plus on `visibilitychange`).
  - Test: reloading at any beat never yields a different outcome unless the player made a new call after that beat.
- **The solo mats learn to restore.** `QuickDuelMat` (`app/mat/match-table.tsx`) and the Boss Blitz table restore a
  `SavedSession` when the launch request carries `start.restore`; today only the friend mat reads it. `rulesVersion` is
  normalised so a LiveBout always uses the mat's. **Behaviour-sensitive:** a regression test proves ordinary launches
  are unchanged.
- **Take over:** save the LiveBout at the shown beat into `run.live`; queue the mat with `restore`; go to `#play`. The
  mat chunk is **preloaded while the Bout Docket or Ringside is open**, and the way in is a paper wipe (a View
  Transition where supported) with a plain cut under reduced motion.
- **Hand back.**
  - A small control in the mat chrome, rendered only when `MATCH_EVENTS[kind].handback` is set (`story-mode` and
    `story` only). A test proves no other event kind renders it.
  - It writes the session to a **localStorage hand-off key** through a generic, registry-driven hand-off (not
    sessionStorage, which is per tab), then opens the Story map, where Ringside resumes with "Handed back, round 6".
  - **One source of truth.** On load, the run takes the longest decision log whose prefix matches `run.live`, from the
    hand-off key, the mat's `ENGINE_DUEL_STORAGE_KEY` save or `run.live`. The mat's duel save is cleared when the bout
    is handed back or filed.
- **One filing path.** A pure **`fileFinishedBout`** per event kind (`story-mode` for board bouts, `story` for
  Testimonies) covers `recordStoryBout`, `recordChapterWin`, the first-completion foil (`careerStore.awardFoil`) and
  the confidential records. Ringside, Quick-file and the mat all call it, keyed by the finished-bouts key so
  `noteFinishedBout` dedupes across tabs and reloads (the in-memory `filed` WeakSet is no longer the guard). The
  victory, defeat and ending/post-credits scenes play in the Docket's Story face after Ringside, and after the mat.
- **The mat's quick return.** For `story-mode` and `story` events, the mat's result goes straight back to the map in one
  tap, where the stamp, HP tick and receipt land; the K.O. comic and payroll stay one tap away on the receipt. Gated on
  a `MATCH_EVENTS` flag. **Behaviour-sensitive:** other modes are unchanged (test).
- **The bout reel grows** (`app/mat/bout-reel.ts` `ReelBeat`): roster HP and the active fighter (dojo-drama corners of
  three, `app/story-finale.ts`), boss stages and knockouts within a roster, Second Printing Learned Combos, Momentum and
  Location changes, purchases and Defences.
- **Witness cut-ins** play at the bell (for a Focus assist) or when the loaner card instance is played, read from the
  instance's origin, never from a card ID.
- **Ringside** (evolves `app/mat/bout-reel-dialog.tsx`):
  - live stepping; a status strip (round, Belt pips, Momentum, Location, the opponent's hand count); speed: Step, 1x,
    2x, 4x, Skip to result;
  - the coaching tray (the current plan stamped CALLED, one call a round);
  - tabs: **My hand**, **Draw pile** and **Discard**, each a sorted list with counts (never the seeded order), plus the
    in-bout Market; every entry is a name tile of 12 px or more that opens the inspector;
  - commentary and banter (never for Carbons, decision 220), Paper Foley;
  - an ember **Take over** button, always visible;
  - **nudges** that never take focus or interrupt: "Your agent is on the ropes: Take over?" at 30% HP, "Finish it
    yourself?" at 25% or less for the opponent; "Pause on big moments" (on for elites and the finale) also pauses under
    reduced motion. No timed prompts.
  - **Screen readers:** a polite live region announces each beat at 1x and Step; at 2x and 4x it announces one summary
    per round.
  - **Keys:** `T` (take over) and Space (pause) act only while focus is inside Ringside, and can be turned off in
    Settings (WCAG 2.1.4).
  - **Phone:** a wireframe is drawn and approved before M2 code, including the roster and boss layout.
- **Odds slip**, in brass and labelled "if your agent fights": Favoured, Even, Underdog or Long shot, plus "Expect to
  lose about 4-9 HP". From 12 practice bouts in a Web Worker, seeded `keyedRng(boutKey, "odds", i)` (never the real
  seed). The worker gets an explicit `table.cardPool` (a worker cannot read the career store), shows a band after 6
  bouts, refines, and caches per (bout, deck hash, plan, kit). Thresholds are data.
- **Quick-file** runs in the same worker by default, so it never blocks the main thread.
- **Watching must not be the only sensible choice.** CI simulates the corner (default level) against each act's
  Carbons, encounters and elite, per printing. The target band: **the corner wins 60-75% of Even bouts**. The corner
  level and plans are tuned in data until every act sits in the band.
- **Coaching plans** are data (`corner.plans`), built only from `GAME_PLAN_HABITS`. The starting three are the
  Quarterly Review's (By the book, All-out offense, Cover up); five unlock over runs (Counter-puncher, Spend it all,
  Shop smart, Study up, Read the room). Study up and Read the room need `learnComboChance` and `lookahead` in
  `GAME_PLAN_HABITS`, a generic validation change in `engine/bots/difficulty.mjs` (the Quick Duel fingerprint test shows
  the defaults are unchanged).
- **Corner Kit**: one-use items played on the Bout card before the bell (one slot; a Desk Item gives a second): Opening
  Move (`deckTop`), Second Wind (`hp +3`), Locker Key (`equipment`), Warm-up (`focus +1`), Scouting Report (the
  opponent's opening hand, read from the setup), Sensei in the corner (raised corner level for one bout), Film Study
  (24 practice bouts). All validated by `story:check`, no card IDs.
- **After a bout: short for routine, full for moments that matter.**
  - **Routine encounters:** a stamp toast and an HP tick on the map, with "See receipt". No tap needed.
  - **The full highlight strip and Bout Receipt** play for elites, Testimonies, the first win against each Carbon
    kind, no-damage wins, comebacks and any bout you took over. A setting changes this ("Always", "Moments only",
    "Never").
  - The highlight picker (`app/story-highlights.ts`, pure) chooses up to 5 beats. The receipt lists how the bout was
    played ("Watched · took over R6 · handed back R9"), HP before and after, the two cards that mattered
    (inspectable), the calls, and the rewards with the auto share.
  - The **Highlight Binder** keeps your best moments as compact replay codes (`app/replay/replay-archive.ts`,
    `app/replay/replay-code.ts`), up to 10, capped at 64 KB, replayable through Instant Replay.
- **Pay, stated on the button before you choose** (decision 209; rule in `content/packs.json`).
  - Fight it myself: full Merit and card stamps.
  - Watch and Quick-file: the auto-battle table (60% Merit, no bonuses, tickets or stamps). Story's auto bouts share
    the Ladder's 750-a-day auto cap.
  - Took over: **pro rata** by your share of your seat's decisions (an authorship log, `run.live.swaps`, passed into
    `matchReceipt`). Card stamps go only to cards you played. "Watch to 1 HP, take over, swing" earns almost exactly
    the auto rate. `matchIdFor` dedupes, so one bout pays once (O-3).
  - Story progress counts the same in every mode (O-2).
- **Batch play.** "Quick-file all Favoured and Even encounters on this page" on the fork and page cards; a Standing
  Orders option to Quick-file every non-elite bout, stopping on a loss or the HP line. After Act I is filed, the game
  offers once to make "auto-encounters" the default; it never switches on by itself.
- **Remembered defaults**: encounters Watch at 2x, Testimonies at 1x with banter, elites and the Hearing at 1x with
  Pause on big moments. A first-time player is nudged once to try "Fight it myself" in Chapter 1.

### 4.6 Standing Orders: the board plays itself until it matters

- **`app/story-standing-orders.ts`** (pure) returns the next automatic step (which pass, which road, skip a read scene,
  auto-rest below the line) or a stop reason. The stop kinds and defaults are data.
- **Route preference:** Seek fights, Seek rest or Straight on.
- **It stops for** unread story, Testimonies and elites, card, Desk Item and shop choices, HP below your line, any space
  kind you flag, and **odds not ready yet** when it would Quick-file (it stops; it never waits silently).
- **On screen:** each automatic step animates at travel speed (under reduced motion: instant moves and one summary
  line); a "Standing Orders: on · Stop" chip sits in the dock and Stop works at once. A run with Standing Orders equals
  the same choices made by hand.

### 4.7 Card inspection everywhere

- Every card anywhere in Story Mode opens the full face in the shared `CardInspector`: offers, shop stock, the run deck,
  the Lead pick, the opponent's deck, Ringside's hand, draw pile and discard, Bout Receipts, the Testimony pick,
  loaners and the pool binder.
- Taking a card is always a separate button. A tap never takes.
- The Deck drawer shows faces grouped by type, with counts and "added this run" marks.
- **"What you could be offered"** shows the run's edition pool for the next pick, filtered by the offer rules, as a
  browsable binder.

### 4.8 Run depth

All of these use existing engine positions and Ladder boons. No new combat rules.

- **Receipts**, the run's money: earned from wins (more for Senior Carbons), "Leave it" on a card pick and some events.
  Spent at the Supply Closet (shred: 4 Receipts, +2 each use), vending (Receipts, or HP as today), and a new
  **Commissary** shop space (2-3 cards and one Corner Kit item). A shop space stays unresolved until you leave it, so
  you can re-enter it from the map (tested). Receipts never leave the run and are never bought (O-4).
- **Desk Items: 6 → 24, at least 12 that change how you play.** The cap stays 5. Elites offer a choice of two plus a
  rare card pick. Build-defining items use the run systems this plan adds, for example:
  - every hopped space pays 1 Receipt;
  - one Detour pass every page;
  - Witnesses assist twice;
  - shops always stock a rare;
  - Testimony wins add a second pick;
  - your Watch plan can be changed twice a round;
  - Carbons drop Corner Kit items;
  - your corner fights at the next level up;
  - Film Study is always on;
  - a second Corner Kit slot;
  - the first card pick of each page is one of four;
  - a "tag count" payoff: with 5 or more Kata in the deck, +1 Focus at each bell.
  The rest are stat nudges (starting Focus, max HP, heal after a win, rerolls, Receipts per win) and 4 **Liabilities**
  that trade a cost for a boon.
- **Matched sets**: at least 6 declared pairs (R4).
- **Archetype tags and the build meter** (R3).
- **Events with consequences.** An incident choice can plant a **Later note** on a space ahead (`dealt` gets a
  `later:<spaceId>` entry), taped on the map.
- **Incidents: at least 4 choice incidents per act.** Today there are 9, in Acts I, V and VI only, so this means about
  15 new incidents with outcome text: **new story text**, sourced from `docs/story/events.json`, canon-checked and
  approved by the owner (O-4). Each run never repeats an incident, and a cross-run cooldown (data) holds back the ones
  dealt in your last 3 runs of that act. If the owner declines new text, the event-choice share target drops from 80%
  to the share the existing incidents reach, and measure 7 is re-projected.
- **Senior upgrade**: a toggle on a Carbon's Bout card: +5 HP and one difficulty step for a rare pick and +3 Receipts
  (v1's `eliteCarbon` rule offered as a choice).
- **The Case Number**: the run seed shown as "Case WX-19-4821"; "Open a case by number" replays it in its own slot
  (§8).
- **Clauses**: opt-in difficulty clauses, unnumbered, named in the Bible's voice ("No Spare Uniform", "Carbons one step
  harder", "Shops cost +2"); each adds a seal to the act's Ledger entry, and the Ledger keeps the heaviest set you have
  filed per act.
- **Briefcases**: starting kits unlocked across runs; each run start offers three of them (R9).
- **The Witness Corner**: Witnesses called on the Bout card, assists inspectable, the per-page cap shown.

### 4.9 Coming back (never nagging)

- **The Night Shift**: one seeded page leg a day (UTC), **the same for everyone**: `cardPool: null`, a fixed Lead and
  kit, and `shared: true` in `MATCH_EVENTS` (which also rules out the Care Package). Its score is spaces stamped, then
  HP left, then gold rings. Your best is kept; the archive never expires; "nights played" is a count, never a streak
  that resets. It shares the Daily Bout's existing Today row on Home (decision 236), so Home still has one quiet daily
  row (O-7).
- **The Stamp Ledger**: every act sheet with its stamps and tiers, the "Filed in full" seals and your heaviest Clause
  set per act, so a 20th run still has something to stamp.
- **The Filing Cabinet and Deeds**: unlocks earned in play (Desk Items into the pool, coaching plans, Briefcases,
  Clauses), each with its progress shown ("Win 3 bouts without taking damage: 2 of 3"). A failed run still advances
  Deeds.
- **Field Commendations** (decision 240): the hook is reserved for the owner's chosen shape.
- **Session-end hook**: leaving shows "Next on the docket: the Senior Carbon at the grocery (Elite, drops a Desk
  Item)"; Home's Continue card shows the same line.
- **No dark patterns**: no streak resets, loss timers, paid shortcuts or countdowns.

### 4.10 Story delivery

- **The Case So Far** answers "explain the major events of the Paper-Fu universe" with the text we already have.
  `docs/story/events.json` holds 37 events (EVT-01 onward) with a `summary`, a `why` and a spoiler `truth`, and every
  incident and encounter carries an `eventId`. A margin timeline on the act sheet (and a Corkboard tab) reveals each
  event's `summary` when a space carrying its `eventId` is stamped, and its `truth` only once the act is filed.
- The cold open leads straight into the map; must-read beats stop the token; read beats become margin notes.
- The first Torn Page that repeats the cold open is not dealt on Act I's first page (a placement rule in data); "TEXT
  ONLY" leaves page titles; a chapter's Location comes from its own setting or is left off.
- **One-time ceremonies.** The cold open, the act opener, the map drawing itself and the Lead-pick theatre play in full
  once, then skip.

### 4.11 Juice, sound and motion

- Stamps press and settle with a paper thump; the token hops; the pass tears off; Docket cards unfold with tape; the
  reward card flips; the receipt prints; act sheets fold and unfold.
- **Short and interruptible.** Docket unfold and stamp animations take 250 ms or less and any tap finishes them. A "Fast
  animations" preference halves every duration.
- **Performance rule for motion:** only `transform` and `opacity` animate; offset paper shadows are static layers; the
  map is a static SVG layer with a separate token layer.
- Haptics only as a guarded extra.
- **Reduced motion: a still twin for every moment, each in the M4 grep test.** Stamps appear in place; the token appears
  on its space; the camera jumps; cards fade; the highlight strip is static; Ringside steps with no shake; the Docket
  strip's "pulsing space" is a still ring; the cold open's map appears drawn; the act fold is a cut; stamps do not fly;
  the HP ledger shows the new value; Standing Orders moves instantly with one summary line.
- **No green beyond guard.** `--pf-health-high` is green, so Story Mode's HP bars (Ringside, receipt, ledger) use ink
  with ember when low, and heal chips (Errand, Second Wind) use ink and a "+" icon. The mat's own HP convention is
  unchanged. This is added to the "accidental green" check.

---

## 5. The measurable changes (first cut; the ledger supersedes it)

**The change ledger (`docs/story-mode-v2-changes.md`, 147 rows) supersedes this table.** It folds rows that were two
views of one change into one (gzip and raw bytes, open and close, taps and seconds on one path, frame rate and dropped
frames), drops the scorecard rows 65-78 (they are outcomes of the other rows; each ledger row names the scorecard
measures it moves), and adds the changes this table missed: tablet and phone-landscape layouts, save carry-over, Second
Printing compatibility, the Corner Kit, Ringside's beats and nudges, meta-progression, story fixes and more. The table
below stays as the first cut; ledger IDs are what §10 and the acceptance checks use.

Every row is a number we measure today and again after the build. "measure:story" is `npm run measure:story` (phone
profile, median of 5, `docs/story-mode-v2-performance.md`); "scorecard" is the rubric in
`docs/story-mode-v2-scorecard.md`; "test" is an automated test or CI simulation; "audit" is a scripted browser check
in both themes. **M** is the milestone that delivers the target. Numbers that only need to hold (warm blocking time,
the save's size) are budgets in §6, not counted here.

### Load and bytes (measure:story, cold, to an interactive map)

| # | Change | v1 | v2 target | M |
|---:|---|---:|---:|---|
| 1 | JS, gzip | 808.2 KB | ≤ 300 KB | M1a, M4 |
| 2 | JS, raw | 4,154.6 KB | ≤ 1,300 KB | M1a, M4 |
| 3 | Match runtime downloaded before the map | 2,777 KB raw | 0 (loads when a bout opens) | M1a |
| 4 | Mat stylesheet before the map | 454 KB raw | 0 | M1a |
| 5 | JS files | 28 | ≤ 14 | M4 |
| 6 | CSS, gzip | 120.2 KB | ≤ 45 KB | M1a, M4 |
| 7 | CSS, raw | 672.6 KB | ≤ 220 KB | M1a, M4 |
| 8 | Requests | 41 | ≤ 22 | M4 |
| 9 | Bytes on the wire | 1,061.5 KB | ≤ 420 KB | M4 |
| 10 | Images before the map is interactive | 69.8 KB | ≤ 20 KB | M1b |
| 11 | First contentful paint | 6,220 ms | ≤ 3,500 ms | M4 |
| 12 | Map interactive, cold | 9,434 ms | ≤ 4,500 ms | M1a, M4 |
| 13 | Long tasks before the map, cold | 4 | ≤ 2 | M1b |
| 14 | Longest task, cold | 281 ms | ≤ 150 ms | M1b |
| 15 | Total blocking time, cold | 74 ms | ≤ 50 ms | M4 |
| 16 | Map interactive, warm | 5,873 ms | ≤ 2,500 ms | M1a, M4 |
| 17 | Long tasks before the map, warm | 3 | ≤ 1 | M4 |
| 18 | Open Story Mode → map on screen | 4.6 s | ≤ 2.0 s | M1b |

### Responsiveness (measure:story)

| # | Change | v1 | v2 target | M |
|---:|---|---:|---:|---|
| 19 | Tap a space → visible response | 103 ms | ≤ 80 ms | M1b |
| 20 | Tap a space, Event Timing (INP-style) | 136 ms | ≤ 100 ms | M1b |
| 21 | Space pop-up (Docket) opens, first frame | no pop-up | ≤ 100 ms | M1a |
| 22 | Docket fully unfolded | no pop-up | ≤ 250 ms | M1a |
| 23 | Docket closes | no pop-up | ≤ 100 ms | M1a |
| 24 | Run panel opens | 119 ms | ≤ 100 ms | M1b |
| 25 | Run panel closes | 130 ms | ≤ 100 ms | M1b |
| 26 | Deck drawer opens | 150 ms | ≤ 100 ms | M1b |
| 27 | Deck drawer closes | 112 ms | ≤ 100 ms | M1b |

### Frames (measure:story)

| # | Change | v1 | v2 target | M |
|---:|---|---:|---:|---|
| 28 | Map pan/scroll frame rate | 53.2 fps | ≥ 58 fps | M1b |
| 29 | Map pan/scroll dropped frames | 17 | ≤ 5 | M1b |
| 30 | Map pan/scroll longest frame | 34 ms | ≤ 25 ms | M1b |
| 31 | Move and hop frame rate | 51.6 fps | ≥ 58 fps | M1b |
| 32 | Move and hop dropped frames (whole journey) | 88 | ≤ 20 | M1b |
| 33 | Move and hop longest frame | 117 ms | ≤ 33 ms | M1b |
| 34 | Scenes and pop-ups frame rate | 30.0 fps | ≥ 55 fps | M1a, M4 |
| 35 | Scenes and pop-ups dropped frames | 172 | ≤ 30 | M1a, M4 |
| 36 | Other panels frame rate | 41.3 fps | ≥ 55 fps | M1a |
| 37 | Other panels dropped frames | 214 | ≤ 40 | M1a |

### Weight (measure:story)

| # | Change | v1 | v2 target | M |
|---:|---|---:|---:|---|
| 38 | DOM nodes on the map screen | 773 | ≤ 600 | M1b |
| 39 | Map screen height on the phone | 2,300 px (3.5 screens) | 1 screen (the map pans inside it) | M1b |
| 40 | JS heap after GC on the map | 9.1 MB | ≤ 8 MB | M1a |
| 41 | Long tasks over the mid-run walk (mat included) | 120 | ≤ 60 | M2 |
| 42 | Total blocking time over the walk (mat included) | 4,777 ms | ≤ 2,000 ms | M2 |

### Auto-battle speed (measure:story v2 rows)

| # | Change | v1 | v2 target | M |
|---:|---|---:|---:|---|
| 43 | Quick-file a bout, tap → result | not possible | ≤ 1.0 s, no main-thread long task | M1a, M2 |
| 44 | Odds slip: first band / final | none | ≤ 1.0 s / ≤ 3 s | M2 |
| 45 | Ringside frame rate at 4x | none | ≥ 58 fps | M2 |
| 46 | Take over → first playable turn on the mat | not possible | ≤ 1.5 s | M2 |
| 47 | Hand back → Ringside playing | not possible | ≤ 1.0 s | M2 |

### Pacing (measure:story, the quickest path)

| # | Change | v1 | v2 target | M |
|---:|---|---:|---:|---|
| 48 | Open Story Mode → first playable turn: taps | 17 | ≤ 7 | M1a, M1b, M4 |
| 49 | Open Story Mode → first playable turn: seconds | 23.2 s | ≤ 9 s | M1a, M1b, M4 |
| 50 | Taps on that path whose target was off screen | 4 | 0 | M1a |
| 51 | Open Story Mode → first Watched bout playing: taps | not possible | ≤ 6 | M1b |
| 52 | Won bout → the map's next action: seconds | 12.4 s | ≤ 3 s | M1b |
| 53 | Won bout → the map's next action: taps | 4 | ≤ 1 | M1b |
| 54 | Seconds per space, rigged bouts included | 10.15 s | ≤ 4 s | M1b, M4 |
| 55 | Taps per space, bouts included | 5.42 | ≤ 2.2 | M1b |
| 56 | Seconds per space, bouts excluded | 2.36 s | ≤ 1.0 s | M1b, M4 |
| 57 | Taps per space, bouts excluded | 3.25 | ≤ 1.3 | M1b |
| 58 | Map → a bout's first playable turn | 7.1 s, 3 taps | ≤ 3.0 s, 1 tap | M1a, M2 |
| 59 | Off-screen taps over the mid-run walk | 8 | 0 | M1a |
| 60 | No-choice taps (Spin) before Chapter 1 | 5 | 0 | M1b |
| 61 | Scorecard measure 8: taps to the first card pick | 28 | ≤ 18 | M1b |
| 62 | Scorecard measure 8: taps per real decision | 7.0 | ≤ 3.6 | M1b |
| 63 | Matches a page forces you to hand-play | 7-10 | 0 | M2 |
| 64 | A page cleared on Standing Orders and Quick-file (scripted) | not possible | ≤ 3 minutes | M2 |

### The scorecard (rubric re-measure, both themes, both widths)

| # | Change | v1 | v2 target | M |
|---:|---|---:|---:|---|
| 65 | Fun and pull to come back | 3 | 8.5 | M1a-M4 |
| 66 | The map and its feel | 2 | 9.5 | M1b, M4 |
| 67 | Clarity of what to do next | 5.5 | 8.5 | M1a, M1b, M3 |
| 68 | Pop-up battle and event cards | 2 | 9.5 | M1a, M2, M4 |
| 69 | Auto-play and take-over | 0 | 9.5 | M1a, M2 |
| 70 | Card inspection | 0.5 | 9.5 | M1a, M2, M3 |
| 71 | Roguelike depth and choices | 5.5 | 9 | M1b, M3 |
| 72 | Pacing: taps per decision | 3 | 9 | M1a, M1b |
| 73 | Animation and juice, with reduced motion | 4.5 | 9 | M1a-M4 |
| 74 | Phone layout | 3 | 9 | M1a, M1b |
| 75 | Accessibility | 8 | 9.5 | M1b, M2, M4 |
| 76 | Story delivery | 5.5 | 8.5 | M1a-M4 |
| 77 | Scorecard total | 32.3 | ≥ 80 (projected 90.9) | M4 |
| 78 | Measures scoring below 6 | 11 of 12 | 0 | M3 |

### The map (audit, test)

| # | Change | v1 | v2 target | M |
|---:|---|---:|---:|---|
| 79 | Acts drawn as a paper map | 0 of 6 | 6 and the finale | M1b |
| 80 | Hops visible on the phone | 0% (plays off screen) | 100% | M1b |
| 81 | Kinds of space mark | 1 (a check badge) | 5 stamps, 4 tiers, hop arc, road not taken | M1b, M4 |
| 82 | Smallest label on the map | 9 px | ≥ 12 px | M1b |
| 83 | Screens where the primary action is visible on arrival (phone) | fails after forks | every screen | M1a |
| 84 | Landings previewed before you move | 0 (a number roll) | every pass | M1b |
| 85 | Distance between a space and its action on the phone | 1,489 px | same viewport | M1a |

### Pop-up cards (audit)

| # | Change | v1 | v2 target | M |
|---:|---|---:|---:|---|
| 86 | Space kinds that open a pop-up | 0 (scenes only) | all (10 faces) | M1a |
| 87 | Opponent cards visible before a bout | 0 | the whole deck, each inspectable | M1a |
| 88 | Ways into a bout | 1 | 3 (Watch, Fight it myself, Quick-file) | M1a |
| 89 | Event kinds with an animated vignette and a still twin | 0 | ≥ 8 | M4 |

### Auto-battle (test, audit)

| # | Change | v1 | v2 target | M |
|---:|---|---:|---:|---|
| 90 | Story bout kinds that can auto-battle | 0 of 6 | 6 of 6 (encounter, Carbon, Senior, Testimony, elite, Hearing) | M1a, M2 |
| 91 | Beats at which you can take over | none | every beat | M2 |
| 92 | Playback speeds | none | Step, 1x, 2x, 4x, Skip, all free | M2 |
| 93 | Coaching plans | 0 | 3 at start, 8 in all | M2, M3 |
| 94 | Sheets × printings where the corner wins 60-75% of Even bouts | not measured | 14 of 14 | M2 |
| 95 | Reloads that change an auto bout's outcome | not applicable | 0 (test) | M2 |

### Card inspection (audit)

| # | Change | v1 | v2 target | M |
|---:|---|---:|---:|---|
| 96 | Places in Story Mode where a card opens the full face | 0 | 12 | M1a-M3 |
| 97 | Offers taken by one accidental tap | possible (tap = take) | never | M1a |
| 98 | Offers with clipped rules text | all (80 × 120 thumbnails) | none | M1a |

### Run depth (data, test)

| # | Change | v1 | v2 target | M |
|---:|---|---:|---:|---|
| 99 | Desk Items | 6 | 24 (≥ 12 build-defining) | M3 |
| 100 | Matched sets | 0 | ≥ 6 | M3 |
| 101 | Corner Kit items | 0 | 7 | M2 |
| 102 | Shop kinds with prices in data | 0 | 3 | M3 |
| 103 | Event spaces that offer a real choice (200 seeds per act) | 0 of 2 on the seeded page | ≥ 80% | M3 |
| 104 | Choice incidents | 9, in 3 acts | ≥ 4 in every act | M3 |
| 105 | Incident repeats within a run | allowed | 0 | M3 |
| 106 | Movement decisions per page | 0 | every pass choice with different landings | M1b |
| 107 | Clauses | 0 | ≥ 6 | M3 |
| 108 | Briefcases | 0 | ≥ 4, three offered per run | M3 |
| 109 | Seed shown and replayable | no | Case Number and "Open a case" | M3 |

### Coming back (audit, test)

| # | Change | v1 | v2 target | M |
|---:|---|---:|---:|---|
| 110 | Unlocks that carry between runs | 0 | ≥ 20 Deeds | M3 |
| 111 | A daily seeded challenge in Story Mode | none | the Night Shift, archived, no streak | M4 |
| 112 | Major story events explained (The Case So Far) | 0 of 37 | 37, revealed as earned | M3 |
| 113 | Exits that end on a "Next on the docket" hook | 0% | 100% | M4 |
| 114 | Wins that land on the map (stamp, HP tick, reward) | 0% | 100% | M1b |

### Accessibility and phone (audit, test)

| # | Change | v1 | v2 target | M |
|---:|---|---:|---:|---|
| 115 | Labels below 4.5:1 contrast | 1 (dark "Risky", 4.21:1) | 0 in both themes | M1b |
| 116 | Animations with no reduced-motion twin | not tracked | 0 (grep test) | M4 |
| 117 | Tab presses from the map to the current action | 7 | ≤ 2 (roving focus, list view) | M1b |
| 118 | Fixed controls covering an action | the Top button does | never | M1a |
| 119 | Map screen length on the phone | 4.1-4.4 screens | 1 | M1b |

### Reliability (test)

| # | Change | v1 | v2 target | M |
|---:|---|---:|---:|---|
| 120 | Bout seeds from `Math.random` | 1 (chapters) | 0 | M1a |
| 121 | Known old-tab data-loss paths | 3 (plan bump, settings wipe, unvalidated fields) | 0 | M1b |
| 122 | Ceremonies replayed in full on a later run | 4 | 0 | M1b |

---

## 6. Performance: what is slow today, the fixes, and the budget per milestone

### 6.1 What the baseline says

- **The map downloads the mat.** 67% of the JS to the board (2,777 KB raw, 464 KB gzip) is the match runtime, plus its
  454 KB stylesheet, because Story Mode's chunks import shared modules the bundler placed in the mat's chunk. On Fast 3G
  that is most of the 9.4 s cold load. Story Mode's own code is only 63 KB gzip.
- **Warm loads are a chain of round trips**: 7 KB moved, 5.9 s spent, 41 files revalidated one import level at a time
  at 562.5 ms each.
- **Pacing is the largest cost**: 17 taps and 23 s to the first fight, 4 taps and 12 s back from a win, 10 s and 5.4
  taps a space.
- **Frames**: scenes and pop-ups 30 fps, panels 41 fps, hop hitches up to 117 ms.
- **Already fast, and must stay so:** taps answer in 100-150 ms; heap 9 MB; DOM 773 nodes; save 5 KB.

### 6.2 The fixes

1. **Split the mat from the map** (M1a). Move the shared modules Story Mode needs out of the mat's chunk (import
   hygiene plus a `manualChunks` rule in the Vite config) so the map's static import closure never contains
   `playtest-*`. A **bundle budget check** (`npm run check:story-budget`, reading the Vite manifest after a build) fails
   if the map's closure contains the mat chunk or exceeds its gzip budget. Build config only; no rule or mat change.
2. **Load on intent.** The engine and the mat load when a Bout Docket opens (idle priority), so Watch, Fight and Take
   over start warm. Home prefetches the Story chunk in idle time when it shows the Continue card.
3. **Flatten the import chain.** Modulepreload the map's full static closure in one go, so a warm load is one or two
   round trips rather than a chain.
4. **CSS by route.** The map loads only Story CSS; the mat's stylesheet loads with the mat.
5. **Motion that the compositor can do**: only `transform` and `opacity`; static shadows; the map as a static SVG
   layer under a token layer; `content-visibility: auto` on fogged stretches and off-screen Docket pages; strokes
   pre-baked, no live filters.
6. **No long tasks from the engine.** LiveBout steps in slices of 8 ms or less; Quick-file and the odds run in a Web
   Worker.
7. **Fewer screens between moments.** The pinned action bar, the mat's quick return, routine-bout toasts, no-tap
   moves, Standing Orders and batch Quick-file.

### 6.3 Budgets per milestone

Each milestone runs `npm run measure:story` and adds a column to `docs/story-mode-v2-performance.md`. **A row over
budget blocks the milestone's acceptance.** The `UI` block of `scripts/story/measure-story-mode.mjs` is updated in M1a (the
Docket card, Watch, Quick-file) and again in M1b (the map and passes) and M2 (Ringside, take over, hand back), and the
new rows are added then.

| Budget (phone profile, median of 5) | v1 | M1a | M1b | M2 | M3 | M4 |
|---|---:|---:|---:|---:|---:|---:|
| JS gzip to an interactive map | 808.2 KB | ≤ 380 | ≤ 340 | ≤ 340 | ≤ 350 | ≤ 300 |
| CSS gzip to the map | 120.2 KB | ≤ 60 | ≤ 55 | ≤ 55 | ≤ 55 | ≤ 45 |
| Match runtime before the map | 2,777 KB | 0 | 0 | 0 | 0 | 0 |
| Requests to the map | 41 | ≤ 30 | ≤ 28 | ≤ 28 | ≤ 28 | ≤ 22 |
| Cold: first contentful paint | 6,220 ms | ≤ 4,500 | ≤ 4,000 | ≤ 4,000 | ≤ 4,000 | ≤ 3,500 |
| Cold: map interactive | 9,434 ms | ≤ 6,000 | ≤ 5,500 | ≤ 5,500 | ≤ 5,500 | ≤ 4,500 |
| Warm: map interactive | 5,873 ms | ≤ 3,500 | ≤ 3,000 | ≤ 3,000 | ≤ 3,000 | ≤ 2,500 |
| Cold: longest task | 281 ms | ≤ 250 | ≤ 150 | ≤ 150 | ≤ 150 | ≤ 150 |
| Cold: total blocking time | 74 ms | ≤ 74 | ≤ 60 | ≤ 60 | ≤ 60 | ≤ 50 |
| Warm: total blocking time (hold) | 10 ms | ≤ 10 | ≤ 10 | ≤ 10 | ≤ 10 | ≤ 10 |
| Tap a space: Event Timing | 136 ms | ≤ 136 | ≤ 100 | ≤ 100 | ≤ 100 | ≤ 100 |
| Docket: first frame / unfolded | none | ≤ 100 / ≤ 250 ms | same | same | same | ≤ 80 / ≤ 250 |
| Run panel and Deck drawer, open or close | 112-150 ms | ≤ 150 | ≤ 100 | ≤ 100 | ≤ 100 | ≤ 100 |
| Pan/scroll frame rate | 53.2 fps | ≥ 53 | ≥ 57 | ≥ 57 | ≥ 57 | ≥ 58 |
| Move and hop: frame rate / longest frame | 51.6 fps / 117 ms | v1 board, hold | ≥ 57 / ≤ 50 | same | same | ≥ 58 / ≤ 33 |
| Scenes and pop-ups frame rate | 30.0 fps | ≥ 45 | ≥ 50 | ≥ 55 | ≥ 55 | ≥ 55 |
| Ringside frame rate at 4x | none | ≥ 50 (Ladder reel) | ≥ 50 | ≥ 55 | ≥ 55 | ≥ 58 |
| Quick-file, tap → result | none | ≤ 1.5 s | ≤ 1.5 s | ≤ 1.0 s, worker | ≤ 1.0 s | ≤ 1.0 s |
| Take over → first playable turn | none | | | ≤ 2.0 s | ≤ 2.0 s | ≤ 1.5 s |
| **First fight: open Story Mode → first playable turn** | 17 taps, 23.2 s | ≤ 14, ≤ 16 s | ≤ 9, ≤ 12 s | ≤ 9, ≤ 12 s | ≤ 9, ≤ 12 s | ≤ 7, ≤ 9 s |
| **First fight, watched: open → bout playing** | none | ≤ 13 taps, ≤ 15 s | ≤ 6, ≤ 10 s | ≤ 6, ≤ 10 s | ≤ 6, ≤ 10 s | ≤ 6, ≤ 8 s |
| Won bout → map's next action | 4 taps, 12.4 s | ≤ 2, ≤ 6 s | ≤ 1, ≤ 3 s | same | same | same |
| Per space, bouts excluded | 3.25 taps, 2.36 s | ≤ 2.5, ≤ 2.0 s | ≤ 1.3, ≤ 1.2 s | same | same | ≤ 1.3, ≤ 1.0 s |
| Per space, rigged bouts included | 5.42 taps, 10.15 s | ≤ 4.0, ≤ 7 s | ≤ 2.2, ≤ 5 s | same | same | ≤ 2.2, ≤ 4 s |
| Off-screen taps (first fight / walk) | 4 / 8 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| DOM nodes on the map | 773 | ≤ 773 | ≤ 650 | ≤ 650 | ≤ 650 | ≤ 600 |
| JS heap on the map | 9.1 MB | ≤ 8 | ≤ 9 | ≤ 9 | ≤ 9 | ≤ 8 |
| Story save, mid-run, no live bout (budget) | 5.15 KB | ≤ 6 | ≤ 7 | ≤ 7 | ≤ 8 | ≤ 8 |
| Live bout in the save (budget) | none | | | ≤ 16 KB | ≤ 16 KB | ≤ 16 KB |
| Meta save (budget; Binder ≤ 64 KB of it) | none | | | ≤ 80 KB | ≤ 96 KB | ≤ 96 KB |

Measuring notes: service workers stay blocked so a first visit is one load; the rigged mat bout stays so Take over and
Fight it myself are timed the same way as v1; Watch and Quick-file are timed on real, unrigged bouts.

---

## 7. Scorecard projection

Rubric and weights from `docs/story-mode-v2-scorecard.md`. Points are score × weight / 10. Measure 8 is counted
**strictly**: a Hall Pass choice counts as a decision only when the two landings differ in kind, and Watch taps, a
skipped highlight strip and a dismissed receipt all count as taps.

**Measure 8 tap budget** (the scorecard's scripted path: fresh profile to the first card pick after a won encounter,
every scene read, risky at forks, first offer; taps inside a match not counted):

| Step | v1 taps | v2 taps (M1b) | Decisions in v2 |
|---|---:|---:|---|
| Cold open | 3 | 3 | |
| Begin Story Mode / Begin Act I | 2 | 1 | |
| Lead pick | (in Begin Act I) | 1 | Lead |
| Act opener | 2 | 1 | |
| Scene pages on the way | 7 | 4 | |
| Moving (Spin, or Hall Pass choices) | 7 | 2 | 1 (one pair with different landings) |
| Fork | 1 | 1 | fork |
| Incident and other board stops | 4 | 2 | incident |
| Into the encounter | 1 | 1 (Watch) | |
| After the bout | 0 | 0 (routine toast) | |
| Card pick | 1 | 1 | card pick |
| Inspect before taking | not possible | 1 (Take after inspecting) | |
| **Total** | **28 taps, 4 decisions** | **18 taps, 5 decisions** | T/D = 3.6, A = 4.5 |

B = 5 from M2 (every bout on a page, elites included, can be resolved in under a minute). In M1a, B = 2.5 because act
elites cannot auto-battle until M2.

| # | Measure (weight) | Base | M1a | M1b | M2 | M3 | M4 | What earns it |
|---|---|---:|---:|---:|---:|---:|---:|---|
| 1 | Fun and pull (12) | 3 | 4 | 5.5 | 5.5 | 7.5 | 8.5 | Win moment (receipt M1a, stamp on the map M1b); felt progress (map); meta (M3); Night Shift and hook (M4); 1 point held for play-testing "crave" |
| 2 | The map (10) | 2 | 3 | 8.5 | 8.5 | 8.5 | 9.5 | Docket over the board (M1a); drawn sheets, hop on screen, stamps, one journey (M1b); vignettes (M4) |
| 3 | Clarity (8) | 5.5 | 7 | 8 | 8 | 8.5 | 8.5 | Pinned action bar; landing previews; Who fights and terms in place |
| 4 | Pop-up cards (9) | 2 | 7.5 | 7.5 | 9 | 9 | 9.5 | Every face (M1a); elites Watch and take over (M2); animated events (M4) |
| 5 | Auto-play and take-over (12) | 0 | 5 | 5 | 9.5 | 9.5 | 9.5 | Watch, reel and skip, pay stated (M1a); take over and hand back, Standing Orders (M2) |
| 6 | Card inspection (6) | 0.5 | 6.5 | 6.5 | 8 | 9.5 | 9.5 | Full faces, separate Take, opponent deck (M1a); hand and draw pile (M2); pool binder, deck faces (M3) |
| 7 | Roguelike depth (10) | 5.5 | 5.5 | 6 | 6 | 9 | 9 | Hall Passes (M1b); Desk Items, events, Clauses, unlocks (M3) |
| 8 | Pacing (9) | 3 | 5.5 | 7 | 9 | 9 | 9 | A = 3 then 4.5 (M1b); B = 2.5 (M1a) then 5 (M2); 0.5 held |
| 9 | Animation and juice (7) | 4.5 | 5.5 | 7.5 | 8.5 | 8.5 | 9 | Docket unfold (M1a); stamps, result on the map (M1b); paper wipe into and out of bouts (M2); polish (M4) |
| 10 | Phone layout (7) | 3 | 6 | 9 | 9 | 9 | 9 | Action never covered (M1a); one-viewport map (M1b) |
| 11 | Accessibility (5) | 8 | 8 | 8.5 | 9 | 9 | 9.5 | Map keyboard model and list view (M1b); Ringside announcements (M2); full pass (M4) |
| 12 | Story delivery (5) | 5.5 | 6 | 7 | 7 | 8 | 8.5 | Who fights (M1a); cold open into the map, beats on the map (M1b); The Case So Far (M3); fixes (M4) |

| After | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | **Total** | × baseline |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Baseline | 3.6 | 2.0 | 4.4 | 1.8 | 0.0 | 0.3 | 5.5 | 2.7 | 3.15 | 2.1 | 4.0 | 2.75 | **32.3** | 1.0 |
| M1a | 4.8 | 3.0 | 5.6 | 6.75 | 6.0 | 3.9 | 5.5 | 4.95 | 3.85 | 4.2 | 4.0 | 3.0 | **55.6** | 1.7 |
| M1b | 6.6 | 8.5 | 6.4 | 6.75 | 6.0 | 3.9 | 6.0 | 6.3 | 5.25 | 6.3 | 4.25 | 3.5 | **69.8** | 2.2 |
| M2 | 6.6 | 8.5 | 6.4 | 8.1 | 11.4 | 4.8 | 6.0 | 8.1 | 5.95 | 6.3 | 4.5 | 3.5 | **80.2** | 2.5 |
| M3 | 9.0 | 8.5 | 6.8 | 8.1 | 11.4 | 5.7 | 9.0 | 8.1 | 5.95 | 6.3 | 4.5 | 4.0 | **87.4** | 2.7 |
| M4 | 10.2 | 9.5 | 6.8 | 8.55 | 11.4 | 5.7 | 9.0 | 8.1 | 6.3 | 6.3 | 4.75 | 4.25 | **90.9** | 2.8 |

- The owner's bar (64.6, twice the baseline) is crossed at **M1b**.
- The aim (80 with no measure below 6) is met at **M3**. M2 passes 80 but Fun (5.5) is still below 6.
- If M3 or M4 slip, M2 alone is 80.2, 2.5 times the baseline.

---

## 8. Data and save migration

Nothing the player has earned may be lost: the run in flight, chapters won, the Corkboard, the Night Book, the record,
rulings, Claims Cleared and the finale kit. **An old tab open during a deploy must never destroy a v2 save, and a v2
tab must never trust what an old tab wrote.**

### 8.1 What does not move

- **Chapters won** (Living Dojo save) are only read by Story Mode (`app/story-facts.ts`).
- **`StoryProgress`** keeps its shape and parser.
- **`STORY_MODE_KEY`** (`...paper-fu-story-mode-v1`) stays.
- **The finished-bouts note** and `fileNotedBout` (decisions 229, 232) stay the one path by which a result reaches
  the run, now through `fileFinishedBout` (§4.5).

### 8.2 The run save stays version 1, with validated additive fields

- **Version 1 stays** because `parseStorySave` empties any other version, and an old tab could write that back.
- **`run.plan` is never bumped.** An old tab's `parseRun` drops a run whose `plan` is not 1 and would then delete it on
  its next save. If M3 tunes board density, it is carried as a new optional `run.boardParams` read only by v2; an old
  tab keeps playing the plan-1 parameters it knows. (Or density tuning is dropped; §10's drop list.)
- **An old tab keeps unknown fields** (`parseRun` spreads `...rest`), unvalidated, and moves the peg with v1's `spin`.
  So **v2 validates every new field against the current run state on every load**:
  - `passes` (`{ page, drawn, hand, special }`) is kept only if `passes.page === run.page` and `drawn` is consistent
    with `run.spins`; otherwise the hand is dealt fresh from `(seed, page, drawn)` at the current peg;
  - `hopped` entries ahead of the peg are dropped;
  - `live` (`{ key, saved, beat, swaps }`) is kept only if `key` matches the pending bout; if `EngineSession.restore`
    fails (rules changed in a deploy), the bout falls back to its Bout card from the bell, never lost and never filed
    twice;
  - `receipts`, `kit`, `later`, `clauses`, `briefcase`, `chapterAttempts` are clamped and checked against data IDs.
- **Pending kinds.** Every v1 `Pending` maps to a Docket face. M3 adds `{ kind: "shop"; spaceId }`. An old tab turns
  an unknown kind into `spin` and may spin past the shop; because a shop space is never marked resolved until it is
  left, v2 shows it as "unvisited" and it can be re-entered from the map, if the token has not passed it (tested).
- **Two save slots.** The **Night Shift** and **"Open a case by number"** get their own run slot (`nightRun` in the meta
  key, with its own pending and live state), so neither overwrites the act run. Any action that would replace the
  active run shows a confirm.

### 8.3 Preferences get their own key

`parseStorySave` rebuilds `settings` with only `path` and `length`, so v1 and old tabs would wipe new settings. v2
preferences (`standingOrders`, `boutDefaults`, `afterBout`, `hpLine`, `pauseOnBigMoments`, `fastAnimations`,
`shortcuts`, `sound`) live in a third key, `...paper-fu-story-prefs-v1`.

### 8.4 Meta progression gets its own key

- `...paper-fu-story-mode-meta-v1` holds the Filing Cabinet, Deeds, Clauses unlocked, the Stamp Ledger (with tiers and
  the heaviest Clause set per act), the Highlight Binder (replay codes, ≤ 10, ≤ 64 KB), the Night Shift archive and
  `nightRun`, nights played, Case Numbers opened, the incident cooldown and The Case So Far reveals.
- An old tab never touches it, and a corrupt meta save can never break a run.
- **Backfill on first v2 load** (idempotent): FILED for every chapter won; SEEN for every special event in
  `nightBook.seenScenes`; stamps for Torn Pages and key objects on the Corkboard; PAID IN FULL keyed by **encounter id
  (`enc-*`)** for Carbons in `run.encountersSeen` that were won; CERTIFIED for elites won in the **current** run's
  `bouts` (a partial backfill, said so in the "While you were away" note). A page filed under v1 shows a brass "Filed
  before the map" banner.

### 8.5 Content additions (all checked by `npm run story:check`)

- `run.passes` (pace deck, special passes, stop kinds), `run.receipts`, `shops`, `corner` (`level`, `plans`, `kit`,
  `calls`, defaults, odds thresholds), `deskItems` (24, with `liability` and `tags`), `sets`, `archetypes` (tags and
  weights), `clauses`, `briefcases`, `deeds`, `nightShift`, `incidents.cooldown`, `stamps`, `landmarks`, new incidents.
- New checks: every effect key is a known engine position, boon or bookkeeping key, with no card IDs; every Kit, Desk
  Item and Briefcase effect resolves in both printings' `marketFor` pools; every plan validates; every landmark has a
  vignette; the pace deck can reach every mandatory stop; the event-choice share per act; every incident's `eventId`
  exists in `docs/story/events.json`.

### 8.6 Migration tests (`tests/story-mode-migration.test.mjs`)

- Parse the baseline's mid-run save (fixture from `state-d3.json`), the M2 and M3 v1 save shapes and a finale-kit save;
  the run, peg, pending, Corkboard, Night Book, record and finale survive.
- **Old tab spun in between:** a v2 save, then a v1 `spin` applied by the v1 parser, then a v2 load: `passes`,
  `hopped` and `live` are discarded or re-dealt correctly and the run survives.
- An old-tab read of a v2 save keeps the run (no plan bump) and the prefs key is untouched.
- A shop pending turned into `spin` by an old tab can be re-entered.
- The Ledger backfill is idempotent; the pass hand is deterministic.

---

## 9. Architecture

| Module | Kind | Role |
|---|---|---|
| `app/story-map-layout.ts` | pure | Board, act and seed to coordinates; landmark anchors; no-overlap guarantee |
| `app/story-passes.ts` | pure, run layer | Pace deck, hand, `previewPass`, `playPass` (mandatory and must-read stops, `move` cards, Detour rule), no-tap moves |
| `app/story-stamps.ts` | pure | Stamp and tiers for a space; seeded rotation; stable Ledger IDs |
| `app/story-map.tsx`, `app/story-map.css` | React | Act sheet, leg view, fold, fog, token, stamps, margin notes, roving focus, list view, Run Dock |
| `app/story-docket.tsx` (+ faces) | React | One frame; modal sheet on phones, complementary panel on desktop; replaces the panels in `app/story-space.tsx` |
| `app/story-live-bout.ts` | pure | `LiveBout` (step, coach, takeOver, handBack, skipToEnd), seat policy; `CoachedBout` and the Ladder's `autoBattle` built on it |
| `app/mat/engine-session.ts` | engine session | Generic `driveSeats` option (behaviour-sensitive, tested) |
| `app/story-file-bout.ts` | pure | `fileFinishedBout` per event kind (`story-mode`, `story`) |
| `app/story-ringside.tsx` | React | The Watch dialog, evolved from `bout-reel-dialog.tsx` |
| `app/mat/bout-reel.ts` | pure | `ReelBeat` extended (roster, stage, combo, momentum, location, purchase, defence) |
| `app/story-odds.ts`, `app/story-odds.worker.ts` | pure + worker | Practice bouts, odds bands, cache, Quick-file |
| `app/story-highlights.ts`, `app/story-receipt.tsx` | pure + React | Highlight picker, Bout Receipt, Binder via `replay-archive` |
| `app/story-standing-orders.ts` | pure, run layer | Next automatic step or stop reason |
| `app/story-economy.ts` | pure, run layer | Receipts, shops, prices, Senior, Later notes, take-over pay share (read from `content/packs.json`) |
| `app/story-case-so-far.ts` | pure | Which `events.json` entries a run has revealed |
| `app/story-meta.ts`, `app/story-meta-store.ts`, `app/story-prefs-store.ts` | pure + stores | Filing Cabinet, Deeds, Clauses, Briefcases, Ledger, Night Shift, backfill; preferences |
| `app/story-night-shift.ts` | pure | The day's shared seeded leg |
| `app/result/match-events.ts` | data | `handback` and quick-return flags on `story-mode` and `story`; `shared: true` on `night-shift` |
| `app/mat/match-table.tsx`, Boss Blitz table | mat | Restore from `start.restore` (behaviour-sensitive, tested) |
| `scripts/check-story-bundle.mjs` | build check | The map's import closure excludes the mat; gzip budget |

- **Retired once replaced:** the spinner in `app/story-board.tsx`, `app/story-board-stretches.ts`,
  `app/story-act-map.tsx`, the space panels in `app/story-space.tsx`, and the duplicate `seatPolicy` copies.
  `story-mode.ts` keeps `land`, `spin` and `move` for tests.
- **The engine:** no rule changes. `GAME_PLAN_HABITS` gains two existing profile keys, with a fingerprint test.

---

## 10. Build milestones

Every milestone ends with:
- `npm run build`, `npm test`, `npm run story:check` and `npm run check:story-budget` clean;
- `npm run measure:story` with every §6.3 budget met (a breach blocks acceptance), and a new column in
  `docs/story-mode-v2-performance.md`;
- a browser pass on iPhone 13 (390 × 664, touch), phone landscape, tablet portrait and 1440 × 900, each in light **and**
  dark, plus phone dark with reduced motion;
- checks for accidental green (including `--pf-health-high` in Story Mode), theme drift, dead selectors, overlapping
  cascade layers, and regressions in search, navigation, modals, toasts and the live field test (AGENTS.md);
- the scorecard re-measured, and every ledger row on the milestone's **Ledger** line measured and recorded
  (`node scripts/story/story-change-ledger.mjs` checks that the ledger and these lines agree). If a "drops first" item
  slips, its ledger rows move to the next build in `docs/story-mode-v2-changes.json` and on these lines;
- **IP review:** names, icons and layout checked against the best-known roguelike map games;
- an owner-decisions row and the new text listed for approval; commits with both trailer lines.

### M1a: auto-play first, on today's board

**Builds:**
- the performance split (§6.2 items 1-4) and the bundle budget check;
- `npm run audit:story` (`scripts/audit-story-mode.mjs`): the scripted browser audit the ledger's "audit" checks use,
  at 390 × 664, 664 × 390, 820 × 1180 and 1440 × 900, light and dark, plus phone dark with reduced motion;
- the Docket card frame and every face, over the v1 board, driven by the v1 `Pending` kinds; the pinned action bar;
  the Top button hidden;
- Watch (the Ladder's bout reel, 1x and 2x, Skip) and Quick-file on `CoachedBout` for encounters, Carbons and
  Testimonies; pay stated on the buttons;
- Testimony seeding (`keyedRng`, attempt counter) and printing; `fileFinishedBout` with the scenes in the Docket's Story
  face;
- offers as full faces with a separate Take; the opponent's deck; the Lead pick inspectable; Who fights;
- the routine-bout toast and the mat's quick return (registry flag);
- `measure:story` updated for the Docket, Watch and Quick-file.

**Acceptance:** a v1 mid-run save opens with the same peg and pending; every `Pending` kind renders a face; a Watched
and a Quick-filed Testimony file exactly once, with the foil and confidential records (test); a Testimony replays the
same from the same attempt and differs on a retry (test); ordinary mat launches and other modes' result screens are
unchanged (test); the map closure excludes the mat (budget check); `story-mode-run` tests, the Ladder and the
Quarterly Review unchanged.

**Drops first if it runs long:** the opponent's whole-deck tab (key cards stay), the Lead-pick inspector.

**Ledger (19 changes):** SM2-001, SM2-020, SM2-029, SM2-033, SM2-047, SM2-049 to SM2-051, SM2-072, SM2-099 to SM2-102, SM2-122 to SM2-123, SM2-140, SM2-142 to SM2-144.

**Projected score:** 55.6.

### M1b: the paper map

**Builds:** `story-map-layout`, `story-passes`, `story-stamps`; the act sheet and leg view; Hall Passes with no-tap
moves; fog, stamps and tiers, hop arcs, margin notes, taped Corkboard finds, the record strip; roving focus and the
list view; the phone chrome measured (`dvh`, thumb bar hidden on the map and Docket), landscape side sheet, tablet
portrait layout; the cold open into the map; one-time ceremonies; the cover with one CTA, Story Mode first on Play,
the Home thumbnail; the win moment on the map; the art-direction spec and 3 vignettes for the owner's gate; validated
`passes` and `hopped`; the prefs key; the migration tests.

**Acceptance:** pass hands identical for the same seed; a mandatory stop is never passed and an unread must-read beat
never hopped (property test, 200 seeds, all acts, both lengths); no two space centres closer than 56 px; the map is one
tab stop with arrow-key movement; Docket modal on phones and non-modal on desktop, with nested-inspector Escape
behaviour tested; old-tab migration cases pass.

**Drops first:** the act-sheet zoom level (the leg view ships alone), taped Corkboard finds, landscape side sheet
polish.

**Ledger (41 changes):** SM2-005, SM2-009 to SM2-012, SM2-026, SM2-028, SM2-030 to SM2-032, SM2-034 to SM2-035, SM2-037 to SM2-040, SM2-042 to SM2-044, SM2-046, SM2-052, SM2-073 to SM2-075, SM2-097 to SM2-098, SM2-108 to SM2-110, SM2-121, SM2-124 to SM2-132, SM2-135 to SM2-136.

**Projected score:** 69.8 (passes the owner's bar of 64.6).

### M2: live take-over, amped-up auto-battle

**Builds:** `driveSeats`; `LiveBout` with the Ladder's `autoBattle` and `CoachedBout` rebuilt on it; mat restore from
a launch request; Ringside (speeds, coaching tray, hand / draw pile / discard, cut-ins, nudges, Take over) with the
phone wireframe approved first; the extended `ReelBeat`; elites and the Hearing; `run.live` beat persistence; the
localStorage hand-off and reconciliation; the paper wipe and mat preload; Quick-file and odds in the worker; Corner Kit;
the starting three plans; highlights, receipts, Binder; pro-rata take-over pay; Standing Orders; batch Quick-file;
per-printing act simulations with the 60-75% band.

**Acceptance:**
- **Exactness:** watched to the end versus taken over at beat k and handed straight back give the same final game
  (encounter, Carbon, Testimony, act elite; both printings), **including a bout with the Care Package**.
- **Coaching:** a call at beat k equals a fresh restore of the first k decisions plus the new policy.
- **Never lost, never rerolled:** reload at any beat gives the same outcome; reload on the mat after Take over restores
  the mat; a bout finished on the mat files once.
- Ladder and Quarterly Review snapshots unchanged; only `story-mode` and `story` render Hand back.
- Every act and the finale deal, resolve and file on Standing Orders plus Quick-file, per printing, in CI.

**Drops first:** Witness cut-ins, the Highlight Binder, Step speed, the five unlockable plans (move to M3).

**Ledger (31 changes):** SM2-013 to SM2-014, SM2-016, SM2-019, SM2-036, SM2-054 to SM2-058, SM2-060 to SM2-071, SM2-079, SM2-095, SM2-105, SM2-116, SM2-133 to SM2-134, SM2-138, SM2-141, SM2-145.

**Projected score:** 80.2.

### M3: run depth, meta and The Case So Far

**Builds:** Receipts and the three shops; Senior; Later notes; 24 Desk Items (≥ 12 build-defining, 4 Liabilities);
Matched sets; archetype tags and the build meter; elites offering two; the Testimony pick; new incidents (once
approved), no-repeat and cooldown; the pool binder and Deck faces; Clauses; Briefcases (three offered); the Filing
Cabinet and Deeds; the meta store and backfill; unlockable plans; The Case So Far; optional density via
`run.boardParams`.

**Acceptance:** `story:check` passes every new check; at least 80% of event spaces offer a choice over 200 seeds per
act (or the re-projected share if new text is declined); Receipts never go negative; backfill idempotent; the Quick Duel
fingerprint unchanged.

**Drops first:** board density tuning, Briefcases (to M4), Desk Items ship as 18 with at least 12 build-defining (still
2 points on that rubric line), Liabilities.

**Ledger (25 changes):** SM2-059, SM2-076 to SM2-078, SM2-080 to SM2-092, SM2-103 to SM2-104, SM2-106 to SM2-107, SM2-137, SM2-139, SM2-146 to SM2-147.

**Projected score:** 87.4.

### M4: polish and coming back

**Builds:** the Night Shift (shared, own slot, merged Today row) and archive; the Stamp Ledger with tiers; "Next on the
docket"; the event vignettes and the other 11 landmark vignettes after the owner's gate; act fold and unfold, stamp press, Foley, pass tear-off, receipt
print, reward flip; the "Fast animations" preference; guarded haptics; still twins; story fixes; the full
accessibility pass; the performance pass to the M4 budgets; the final measurements.

**Acceptance:** the Night Shift is identical for two clocks on one UTC day and an old day is playable from the archive;
every animation has a reduced-motion branch (grep test); every label 4.5:1 or better on both sheets (scripted); the
scorecard total 80 or more with no measure below 6; all 147 ledger rows measured and recorded.

**Drops first:** Assignment notes (R10), vignettes beyond 8, sound on by default (falls back to the site setting).

**Ledger (31 changes):** SM2-002 to SM2-004, SM2-006 to SM2-008, SM2-015, SM2-017 to SM2-018, SM2-021 to SM2-025, SM2-027, SM2-041, SM2-045, SM2-048, SM2-053, SM2-093 to SM2-094, SM2-096, SM2-111 to SM2-115, SM2-117 to SM2-120.

**Projected score:** 90.9.

---

## 11. Risks

- **Restore and `humanSeats`.** Settled by design: `humanSeats` never changes and `driveSeats` decides who steps. The
  first M2 test proves a watched, taken-over and handed-back bout ends identically, Care Package included.
- **The mat split may touch shared modules.** It is build configuration plus import moves; the bundle check and the
  full test suite guard it. If a module cannot move cleanly, the budget for M1a becomes "mat CSS and the largest
  mat-only modules out", and the rest moves in M1b.
- **Watching becomes the only sensible choice.** The win-rate band, the pay table and the nudges keep fighting
  worthwhile; the band is tuned in data.
- **Art quality** is the biggest quality risk (v1's failure was the implementation). The spec and the 3-vignette owner
  gate come before the rest.
- **New story text** depends on the owner's yes (O-4); a fallback is defined (§4.8).
- **Phone engine speed.** Everything heavy runs in the worker or in sliced steps; a slow device shows the partial odds
  band.
- **Old tabs during a deploy.** No version or plan bump, validated fields, separate prefs and meta keys, tested (§8).

---

## 12. Owner questions

Until answered, the recommended option is built behind data so it can change without code.

| # | Question | Recommended |
|---|---|---|
| O-1 | Movement: Hall Passes, a 3-tab hand, or keep the spinner? | Hall Passes |
| O-2 | Does a Watched or Quick-filed chapter count as won, including the Living Dojo chapter win, the first-completion foil and the confidential records? | Yes; the receipt says how it was played |
| O-3 | Take-over pay in proportion to your share of the bout's decisions; card stamps only for cards you played | Yes |
| O-4 | Receipts and Liabilities; and about 15 new incident scenes, written in the Bible's voice from `docs/story/events.json`, canon-checked, for your approval | Yes to all |
| O-5 | One rule: your Lead fights the board, the testifier fights the chapter | Keep the one rule |
| O-6 | Field Commendations (decision 240): which shape | Shape 1, pick one of three |
| O-7 | The Night Shift shares the Daily Bout's quiet row on Home | Yes, one row, no streak |
| O-8 | Sound on by default in Story Mode | On, following the site's sound setting |
| O-9 | Connective text per milestone (names, labels, generic lines) | Approve per milestone |
| O-10 | "Penultimate mode": did you mean the flagship? Story Mode becomes the first Play tile | Yes |
| O-11 | Testimonies use the run's printing (today chapters follow the "story" policy) | Yes |
| O-12 | After the Second Printing cut-over, new runs default to the Second Printing | Yes |
| O-13 | Approve 3 map vignettes (both themes) before the other 11 are drawn | Gate at M1b |
| O-14 | "Rogue Legends": did you mean the dice-board roguelike "Rogue Legend", or the lineage roguelite? | We assumed the dice-board game |

---

## Appendix A: the critique, item by item

"Taken" means the plan now does what the critique asked. "Taken, changed" means we took the point but chose a
different fix, explained in Appendix B.

| # | Item (short) | Verdict | Where |
|---:|---|---|---|
| 1 | Solo mats never restore from a launch request | Taken | §4.5, §9, M2 |
| 2 | Care Package lost when human seats change | Taken (`driveSeats`, `humanSeats` fixed) | §4.5, M2 acceptance |
| 3 | Chapters not seeded or run-printed | Taken; printing is O-11 | §4.1, M1a |
| 4 | No filing path for Watched or Quick-filed chapters | Taken (`fileFinishedBout`; scenes in the Docket) | §4.5, M1a, O-2 |
| 5 | Auto bouts can be save-scummed | Taken | §4.5, M2 |
| 6 | Hand-back via sessionStorage; two sources of truth | Taken | §4.5 |
| 7 | Take-over pay cannot be built and is gameable | Taken, pro rata | §4.5, O-3 |
| 8 | The bout reel cannot show rosters, stages, SP mechanics, Witnesses | Taken | §4.5, §9 |
| 9 | Watching may dominate | Taken (corner level in data, 60-75% band, "if your agent fights") | §4.5, §5 row 94 |
| 10 | CoachedBout dedup half done | Taken (Ladder `autoBattle` on LiveBout) | §4.5 |
| 11 | Worker-safe setup; Quick-file in the worker; Standing Orders fallback | Taken | §4.5, §4.6 |
| 12 | Old tabs keep unvalidated fields | Taken | §8.2, §8.6 |
| 13 | Board plan 2 destroys old-tab runs | Taken (`run.boardParams`, no bump) | §8.2 |
| 14 | New settings wiped | Taken (prefs key) | §8.3 |
| 15 | No slot for the Night Shift or a case by number | Taken | §8.2 |
| 16 | Binder storage | Taken (replay codes, ≤ 10, ≤ 64 KB) | §4.5, §8.4 |
| 17 | Backfill keys unstable | Taken (`enc-*`; partial backfill said) | §8.4 |
| 18 | Shop pending vs old tabs | Taken (rule and test) | §8.2, §8.6 |
| 19 | Major events not explained | Taken (The Case So Far) | §4.10, M3 |
| 20 | Events not animated | Taken, scoped to ≥ 8 kinds after the art gate | §4.4, M4 |
| 21 | "Penultimate" assumed | Taken, changed (O-10; Home not changed) | §4.1, Appendix B |
| 22 | Draw pile; affinity pool does not exist | Taken, changed (starter-deck pick) | §4.1, §4.5 |
| 23 | Second Printing cut-over not anticipated | Taken | §4.1, M2, O-12 |
| 24 | Desk Items mostly stat nudges | Taken (≥ 12 build-defining) | §4.8 |
| 25 | Measure 8 counted loosely | Taken, changed (strict count, no owner question) | §7 |
| 26 | Into and out of battle not animated | Taken (preload, paper wipe) | §4.5 |
| 27 | Night Shift not the same for everyone | Taken | §4.9 |
| 28 | Art risk unpriced | Taken (spec, gate, pre-baked strokes) | §4.2, O-13 |
| 29 | Rules leak into app modules | Taken | §2, §9 |
| 30 | `move` cards and special passes on one path; Detour | Taken | §4.3 |
| 31 | Desktop Docket vs modal semantics | Taken | §4.4 |
| 32 | Map keyboard and screen-reader model | Taken | §4.2 |
| 33 | Ringside live region and shortcuts | Taken | §4.5 |
| 34 | Pinch to fold out | Taken, changed (no pinch at all) | §4.2 |
| 35 | Gesture collisions | Taken | §4.4 |
| 36 | Reduced-motion holes | Taken | §4.11 |
| 37 | Dark-mode stamps, contrast, STOP, green HP | Taken | §4.2, §4.11 |
| 38 | Phone height budget, landscape, tablet portrait | Taken, changed (thumb bar hidden, not merged) | §4.2 |
| 39 | Ringside phone wireframe; small text | Taken | §4.5, M2 |
| 40 | Receipt tax on every bout | Taken (moments only, setting) | §4.5 |
| 41 | No batch play | Taken, changed (offered, never switched on) | §4.5 |
| 42 | The Ledger runs dry | Taken (tiers, heaviest Clause set) | §4.2, §4.9 |
| 43 | Repeated ceremonies | Taken | §4.10, §4.11 |
| 44 | Incidents need new text | Taken (said plainly, O-4, cooldown) | §4.8 |
| 45 | Generic genre conventions | Taken (IP line per milestone) | §2, §10 |
| 46 | M1 too large; auto-play late | Taken (M1a / M1b; drop lists) | §10 |

## Appendix B: critique points we did not take, and why

- **21, Home lead.** The critique suggested confirming that Story Mode becomes the Home lead. Decision 236 already
  settled Home: it leads with your own game, which is the Story Mode run when one is in progress. Making Story Mode the
  lead for players without a run would reverse a recent owner decision without his asking. We take "first Play tile"
  and ask O-10 about "penultimate".
- **22, the affinity pool.** Rather than inventing per-fighter affinity data (new content to maintain per printing), the
  Testimony pick draws from the testifier's existing starter deck in the run's printing.
- **25, asking the owner whether a pass choice counts.** The scorecard is our measuring tool, not a question for the
  owner. We apply the strict rule ourselves (only landings of different kinds count) and project with it.
- **34, pinch inside a bounded canvas.** No pinch at all: a custom pinch competes with browser zoom and with the
  gestures in item 35, and the button and `-` key cover the need.
- **38, merging the Run Dock into the thumb bar.** The thumb bar is a site-wide shell component; changing it for one
  mode risks every page. Hiding it on the map and Docket gives the same height.
- **41, switching auto-encounters on after Act I.** Changing a default behind the player's back breaks "remembered
  defaults". The game offers it once; the player decides.
- **7, the "full pay at 50% or more" option.** Pro rata alone has no threshold to game.

## Appendix C: reference patterns we turned down

| Pattern | Why not |
|---|---|
| Energy or stamina to play | A timer gate; the owner asked for "crave", not "wait" |
| Gacha pulls, paid passes, ads, VIP | Nothing in Story Mode is bought (§4.9) |
| Faster battle speed locked behind progress or payment | All speeds are free from the first bout |
| Many currencies, gear, pets, mounts, runes | One run currency (Receipts) and one unlock track (Deeds); players criticise the reference's sprawl |
| Idle or offline income | Rewards for being away are a nag loop |
| Guilds and guild bosses | Out of scope for a single-player story mode |
| Harmful random traits | Critics disliked them; our run quirks are cosmetic only |
| Pass-through payouts by default | Hopping would be free; it exists only as a Desk Item |
| Numbered difficulty tiers | Clauses stay unnumbered and named (IP and tone) |
| A pure dice roll for movement | v1's non-choice; Hall Passes replace it |
| Streak-driven daily chores | The Night Shift counts nights played and never resets |
| "Pick 2 of 4" as the default | Kept as a Desk Item, so it is a build choice |

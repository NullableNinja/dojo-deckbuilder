# Story Mode v2 scorecard

How close is Story Mode to what the owner asked for, as one number we can measure again after the v2 overhaul?
Owner, Dec 7: "rebuild story mode (use the data and story we already have) but rebuild the interface, make it
something I WANT to play, make it fun, make it the penultimate mode, get that auto play with enhancements working for
it, make me crave coming back for more, this is a full overhaul not just a tweak." Earlier wishes (docs/archive/roadmap.md
Phase 4): "at least 100% better in every possible way"; a paper map that stamps finished levels and hops over the ones
you pass; a pop-up window for every battle and event that you can drill into and take over, "hopefully fully
animated"; deeper roguelike elements; inspect the full card you could draw; auto-battle built on the Corporate
Ladder's and amped up; stop any battle at any point and take over; fully Second Printing.

Twelve weighted measures (weights sum to 100), each scored 0 to 10 against a written rubric anyone can repeat. A
measure's points are `score × weight / 10`; the total is out of 100.

**Baseline (2026-12-07, Story Mode v1 at `ff5e58a`, before any v2 change): 32.3 / 100.**
**Target: the owner's "at least 100% better", 2 × 32.3 = 64.6. We aim for 80 or more.**

## How the baseline was taken

- Worktree `/home/user/dojo-v2-sm2`, branch `story-mode-v2` at `ff5e58a` (origin/main), unchanged.
  `npx vite build --outDir /tmp/sm2-dist --emptyOutDir` built cleanly; served with
  `npx vite preview --outDir /tmp/sm2-dist --port 4800 --strictPort` (`http://localhost:4800/dojo-deckbuilder/`).
- Chromium through Playwright 1.63 in four contexts: iPhone 13 portrait (390 × 664 CSS px, touch) and desktop
  1440 × 900, each in light and dark (theme set through `localStorage["paper-fu:paper-fu-theme"]` plus
  `colorScheme`). One extra phone dark context with `reducedMotion: "reduce"`.
- **Fresh profile:** empty storage. Story Mode home, the cold open, Begin Story Mode, the run fighter pick, Begin Act I,
  the act opener, then the board: the tease, the opening scene, spins, a fork, two event spaces, to Chapter 1.
- **Seeded mid-run save:** `Math.random` replaced by a fixed LCG (seed 7) in an init script, so the run's seed and board
  repeat (run `story-I-1315315838`, Auntie Parry, Standard board, Key path). Chapter 1 of The Last Clean Casserole Dish
  was marked won in the Living Dojo save, the board was played on to an Encounter (Carbon of Coupon Carl), the bout was
  launched on the mat, and its win was noted the way the mat notes it (`finished-bouts-v1`, 17 HP left). That save was
  then opened on desktop and phone, light and dark: card pick after the win, the Deck and Corkboard drawers, Home.
- Matches themselves were not played to the end by hand; the chapter and encounter were launched to the mat to time
  and count the way in, and their results were filed as the mat files them.
- Screenshots: `/tmp/sm2-shots/baseline/` (75 PNG files). `p-` phone, `d-` desktop, `x-d-` early desktop exploration;
  `-light-` / `-dark-`; `-mid-` the seeded mid-run save; `p-dark-rm-` reduced motion. Raw play logs (every screen,
  its buttons and every tap) are `log-d-light.json` and `log-d-dark.json`; phone metrics are `phone-p-light.json`
  and `phone-p-dark.json` in the same folder, and the seeded mid-run save is the Playwright storage state
  `state-d3.json` (earlier steps `state-begin.json` to `state-d2.json`). The numbers below were the same in light and dark unless noted.

When re-measuring, use the same devices, an empty profile plus the same seeded save, and the scripted paths each
measure names.

## Summary

| # | Measure | Weight | Score | Points |
|---|---|---:|---:|---:|
| 1 | Fun and pull to come back | 12 | 3 | 3.6 |
| 2 | The map and its feel | 10 | 2 | 2.0 |
| 3 | Clarity of what to do next | 8 | 5.5 | 4.4 |
| 4 | The pop-up battle and event cards | 9 | 2 | 1.8 |
| 5 | Auto-play and take-over | 12 | 0 | 0.0 |
| 6 | Card inspection | 6 | 0.5 | 0.3 |
| 7 | Roguelike depth and choices | 10 | 5.5 | 5.5 |
| 8 | Pacing: taps per meaningful decision | 9 | 3 | 2.7 |
| 9 | Animation and juice, with a reduced-motion version | 7 | 4.5 | 3.15 |
| 10 | Phone layout | 7 | 3 | 2.1 |
| 11 | Accessibility | 5 | 8 | 4.0 |
| 12 | Story delivery | 5 | 5.5 | 2.75 |
| | **Total** | **100** | | **32.3** |

The largest gaps against the owner's ask: auto-play and take-over do not exist (0 of 12 points), the "map" is a row of
icons beside a text list (2 of 10), there is no pop-up card for battles or events (1.8 of 9), offered cards cannot be
inspected (0.3 of 6), and nothing pulls a player back tomorrow (3.6 of 12). What v1 does well, and v2 must keep: the
data and run rules, seeded runs, the fork forecast, the card pick and reroll, the Home "Continue Story Mode" hook,
keyboard and screen-reader support, and checkpoints that never lose the story.

## The measures

### 1. Fun and pull to come back (weight 12)

**Method.** Rubric, 10 points, checked on the fresh profile and the seeded save:
- (1) Home offers a one-tap way back into the run, naming where you stand.
- (2) A reason to come back tomorrow that is not a chore: a daily or seeded run, a challenge, a streak with a payoff,
  something new waiting.
- (2) Visible progress you can feel: a stamped map, a growing collection, a percentage, not only counters.
- (2) Meta progression: something earned in a run that changes or unlocks the next run (a new Desk Item in the pool, a
  starting perk, a run modifier, a cosmetic for the board).
- (1) Each session ends on a hook: a tease of the next fight, reward or reveal.
- (2) Wins are celebrated where you return: the board marks the moment (stamp, reward reveal, record line).

**Baseline: 3.**
- Home leads with "Back to the board. Act I · Auntie Parry's page · 21/25 HP · Continue Story Mode" (`p-dark-mid-00-home.png`). 1.
- No daily, seeded-challenge or streak reason to return. 0.
- Progress is counters: "0/6 acts filed", "Claims cleared 2,113 still open", "Pages filed 0 of 24"
  (`x-desktop-light-home.png`); after a chapter win it still read "Pages filed 0 of 24". 1.
- Nothing carries between runs except story items; Field Commendations (decision 240) are a proposal only. 0.
- Each page has a one-line tease ("Mrs. Parry has come to collect her dish.") and the act a question. 1.
- After the chapter win the board says only "Chapter · done. Spin to move on" (`d-dark-00-arrive.png`); after the
  encounter win it goes straight to "Pick one card for the run" with no result, HP or stamp moment
  (`d-dark-fight-after-win.png`). 0.

### 2. The map and its feel (weight 10)

**Method.** Rubric, 10 points, on both widths:
- (3) Each act is a drawn paper map (paths, places, landmarks in the Paper-Fu language), not a list or a row of icons.
- (2) Your piece hops space to space, and the hop is on screen when it happens, on phone and desktop.
- (2) Finished spaces get an ink stamp; spaces you passed are visibly hopped over (different from ones ahead).
- (2) The whole act reads as one journey: the pages, chapters, events and the door upstairs are places on one map you
  can pan or page through.
- (1) The map is where you play: the current space's card opens over the map, not several screens below it.

**Baseline: 2.**
- The act's "map" is a vertical text list of testimonies in a sidebar (`x-d-begin.png`); the board is one stretch of
  one page as rows of 44 px round icons joined by dashes on ruled paper (`x-d-board-first.png`). 0.
- The token hops (a Web Animation on `.board-token.sm-peg`) and is in view on desktop; on the phone the action panel is
  below the board, so the hop plays off screen (`p-dark-motion-after-spin.png`: scrolled to 1,239 px, piece not
  visible). 1.
- Finished spaces get a small check badge; a space hopped over keeps a dashed outline, but neither reads as a stamp
  (`d-dark-04-rescue-invoice.png`). 1.
- Pages are separate boards; "Earlier / Later" pages through five stretches of one page ("Stretch 1 of 5"). 0.
- The space panel sits under the board: at 1,489 px on the phone (2.2 screens down) and below the fold on desktop. 0.

### 3. Clarity of what to do next (weight 8)

**Method.** Rubric, 10 points. Walk the fresh-profile script and every screen of the mid-run save:
- (3) On arrival at every screen the one primary action is visible without scrolling (3: both widths on every screen;
  1.5: one width fails at least once; 0: both fail).
- (2) What a space does is shown before you land (icon plus a readable label, or a peek on hover/tap).
- (2) Forks forecast each route's contents and risk.
- (2) Terms are understood without the glossary: Carbon, Torn Page, Witness, Desk Item, checkpoint, run fighter
  versus chapter fighter.
- (1) The Story Mode home has one clear call to action.

**Baseline: 5.5.**
- Desktop scrolls the space panel's heading into view on every step. On the phone, after "Take the safe route" the view
  stayed on the act's testimony list and the Spin button was off screen (`p-light-06-space-5.png`). 1.5.
- Spaces have icons and 9.5 px labels; "Pick any space to read what it is." 1.
- The fork shows "Short and risky: 5 spaces, 3 encounters, 2 ? spaces / Long and safe: 5 spaces, 2 Dummies, 2 Lost &
  Founds, a ? space" (`d-light-06-which-way-.png`). 2.
- Jargon is unexplained in place, and the run fighter and the chapter fighter are different people with different HP
  ("Auntie Parry against Gramma Uppercut, as written ... Your run's HP, deck and Desk Items wait on the board"). 0.
- After the cold open, "Begin Story Mode" is the one primary; before it the home repeats "Read the cold open" twice
  beside four other buttons. 1.

### 4. The pop-up battle and event cards (weight 9)

**Method.** Rubric, 10 points, on an encounter, a chapter, an elite and two events:
- (3) Every space opens the same pop-up card over the map (battle, event, shop, story beat in one frame).
- (1) A battle card shows both fighters.
- (2) It shows the opponent's deck or key cards, inspectable.
- (1) It shows concretely what you can win (the card pool, the Desk Item, the stamp).
- (2) It offers Watch (auto) and Take over / Fight from the card.
- (1) Events, shops and story beats use the same frame.

**Baseline: 2.**
- No pop-up: every space renders into a panel under the board (`section.sm-stage`); only story scenes open a dialog. 0.
- Encounter and chapter panels show both portraits with "vs" (`d-dark-04-rescue-invoice.png`). 1.
- No opponent deck, no cards. 0.
- Rewards are words only: "A win heals a little and deals a card pick", "drops a Desk Item". 0.5.
- One button: "Fight →" or "Play chapter 1 →". 0.
- Events, offers and rests share the same panel (consistent, not a pop-up). 0.5.

### 5. Auto-play and take-over (weight 12)

**Method.** Rubric, 10 points, on an encounter, a chapter and the act elite:
- (3) Any bout can be auto-battled from the board.
- (2) An auto-battle can be watched as an animated reel (at least the Corporate Ladder's bout reel), and skipped.
- (3) You can stop an auto-battle at any moment and take over with the exact game state, and hand it back.
- (1) The board itself can auto-advance (spins, scenes already read, sensible default choices) until a real decision.
- (1) Auto play pays a stated, fair share (the Ladder's table) and says so before you choose.

**Baseline: 0.** Story Mode has no auto-battle, no reel and no take-over; every chapter, Carbon, Senior Carbon and act
elite is played by hand on the full mat (`d-light-ch-02-mat.png`, `d-dark-fight-02.png`). The Corporate Ladder has an
auto-battle and a bout reel (`app/ladder/ladder-page.tsx` `autoBattle`, `app/mat/bout-reel-dialog.tsx`), and the Quarterly
Review a watched, coached auto-battle (`app/quarterly-review*.ts(x)`), but neither offers taking over mid-bout and
Story Mode uses neither.

### 6. Card inspection (weight 6)

**Method.** Rubric, 10 points:
- (3) An offered card shows its full face at a readable size (rules text not truncated).
- (3) You can inspect a card (full face, rules, breakdown) without taking it; taking is a separate, deliberate action.
- (2) The run deck shows card faces and opens the inspector.
- (2) You can see what you could draw or be offered (the pool) and what the opponent brings.

**Baseline: 0.5.**
- Offer cards show an 80 × 120 px thumbnail and a clipped text ("Choose one permanent Item in your hand. You may
  equip it now. If it is...", `d-dark-fight-after-win.png`; on the phone one card per row, same clip,
  `p-dark-mid-02-offers.png`). 0.5.
- A tap or click on the card takes it at once; there is no inspect. 0.
- The Deck drawer is a list of names and counts, no faces, no inspector ("Bad Habit ×5, Basic Body Kick ×1 ...",
  `d-light-mid-02-deck.png`). 0.
- No pool or opponent preview. 0.

### 7. Roguelike depth and choices (weight 10)

**Method.** Rubric, 10 points, from the data (`content/story/story-mode.json`) and the seeded run:
- (2) Forks with visible trade-offs.
- (2) Card picks after wins, with a reroll; removal (shred) and buy-with-HP spaces.
- (2) Relics: at least 12 distinct Desk Items with build-defining effects (1 for 6-11, 0 below 6 or effects that are only
  small stat nudges).
- (2) Event spaces with real two- or three-way choices (2: at least 80% of event spaces dealt in a page offer a real
  choice; 1: at least half; 0: fewer).
- (2) Run variety and stakes beyond the board: modifiers or ascension, a shown and shareable seed, unlocks into the pool.

**Baseline: 5.5.**
- Forks forecast their contents; risky adds encounters and an elite. 2.
- "Pick one card for the run" with "Reroll all three (1 left this run)" and "Leave it"; Supply Closet shreds, Snack-Fu
  5000 trades HP for a card, Lost & Found lends. 2.
- Six Desk Items (The orange lid, A Thursday Dinner leftovers tub, The Rebooter's backup drive, A borrowed pen, Carl's
  PRICELESS sleeve, The spare side key) over Ladder boons (Max HP, Focus, Equipment, heal, reroll). 0.5.
- Nine Office Incidents, each with two choices, but in the seeded page both event spaces dealt were single-button text
  ("Free Lunch: Carry on +6 HP", "Not Store-Bought: Carry on, Nothing happens"; `d-light-08-free-lunch.png`,
  `d-light-10-not-store-bought.png`). 1.
- Runs are seeded but the seed is never shown; no modifiers, ascension or unlocks. 0.

### 8. Pacing: taps per meaningful decision (weight 9)

**Method.** Count taps `T` from the Story Mode home (fresh profile) to the first card pick after a won encounter,
following the scripted path (read every scene, risky route at every fork, take the first offer), not counting taps
inside a match. A meaningful decision `D` is a choice between at least two real options: the run fighter, a fork, a
card pick, an incident with two or more choices, a Witness call, a shop. Then:
- `A = clamp((13 − T/D) / 2, 0, 5)` (5 at 3 taps per decision or fewer, 0 at 13 or more).
- `B` = 5 if every bout on a page can be resolved in under a minute when the player wants (auto), 2.5 if some can, 0 if
  none. Report the count of hand-played matches per page alongside.
- Score `= A + B`, to the nearest 0.5.

**Baseline: T = 28, D = 4 (run fighter, two forks, one card pick), T/D = 7. A = 3, B = 0. Score 3.**
- 28 taps: cold open 3, Begin Story Mode 1, Begin Act I 1, act opener 2, page board to Chapter 1 16 (of which 7 are
  scene pages and 5 are Spin), Spin, fork, Spin 3, Fight 1, card pick 1. Logs: `log-d-light.json`, `log-d-dark.json`.
- Spin is a tap with no choice: forks and story stops always stop the piece, so the 1-3 roll rarely matters.
- Into a chapter: Play chapter 1, eight scene pages, Fight!, the scene card's "Got it" = 11 taps and 14 s before the
  first move on the mat (`d-light-ch-01-intro.png`, `d-light-ch-02-mat.png`).
- The seeded Act I page holds 52 spaces: 3 chapters, 11 risky Encounters (Carbon bouts and text cards), 1 Senior Carbon,
  plus forks and rests. A risky player hand-plays about 3 chapters + 3-6 Carbon bouts + 1 elite, roughly 7-10 full
  matches a page; Act I is 4 pages on the Key path, the story 24.

### 9. Animation and juice, with a reduced-motion version (weight 7)

**Method.** Rubric, 10 points, with motion on and with `prefers-reduced-motion: reduce`:
- (1) The piece hops along the path.
- (1) The spin or move has its own feedback.
- (2) Landing on and finishing a space stamps it (ink stamp, press, settle).
- (2) Rewards are revealed (card pick flip, Desk Item, Corkboard pin, record line).
- (2) Pop-up cards and the way into and out of a battle are animated.
- (1) A won or lost bout has a moment on the board when you return.
- (1) Reduced motion has an equivalent, still version of each (nothing lost, nothing moving).

**Baseline: 4.5.**
- Token hop in an arc (decision 239). 1.
- Spinner dial rotates 0.6 s and shows the number. 1.
- A check badge appears on finished spaces; no stamp. 0.5.
- No reveal: the picked card only appears as a line "Added to deck" in the side panel (`d-light-mid-04-after-pick.png`). 0.
- Story scenes turn like pages (`story-turn-forward`); the face-off on the mat is good (`d-dark-fight-01.png`); the
  board itself has no transition into battle. 1.
- No result moment on return. 0.
- Under reduced motion `document.getAnimations()` is empty on spin and the piece just appears
  (`p-dark-rm-after-spin.png`); `app/story-mode.css` turns off the spinner, strike and coda animations. 1.

### 10. Phone layout (weight 7)

**Method.** iPhone 13 portrait, light and dark, fresh profile and seeded save. Rubric, 10 points:
- (2) No sideways scroll on any screen.
- (3) The board (with your piece) and the current action fit in one viewport.
- (2) The primary action sits in the first viewport on arrival and is not covered by fixed UI.
- (1) The board screen is at most two viewports long.
- (1) No label smaller than 11 px.
- (1) Fixed controls (bottom bar, Top button) never overlap the content's actions.

**Baseline: 3.**
- `scrollWidth` never exceeded the viewport on any screen (`phone-p-light.json`, `phone-p-dark.json`). 2.
- The board starts around 700 px and the space panel at 1,489 px; they never share a screen
  (`p-light-05-board-full.png`). 0.
- Scroll-into-view usually brings the action up, but not after a fork (measure 3), and the floating Top button sits on
  the panel's action row (`p-dark-motion-after-spin.png`). 1.
- Board screen 2,734-2,903 px, 4.1-4.4 viewports. 0.
- Space labels are 9.5 px and the lane tags 9 px. 0.
- The Top button overlaps the space panel. 0.

### 11. Accessibility (weight 5)

**Method.** Rubric, 10 points, both themes:
- (2) Every action reachable by keyboard, focus visible, focus moved to each new space.
- (2) Dialogs trap focus, close on Escape and return focus.
- (2) Touch targets at least 44 px.
- (2) Text contrast at least 4.5:1 (3:1 for 18 px or bold 14 px) in both themes, small labels included.
- (2) Screen readers: spaces labelled with position and state, spins and results announced.

**Baseline: 8.**
- Keyboard reaches every action; the space heading takes focus on change (decision 219); seven Tabs from the top of the
  board to the first offer. One phone scroll miss (measure 3). 1.5.
- The Deck drawer traps focus and Escape returns focus to "Deck". 2.
- No interactive element under 44 px on the board (the radio inputs sit inside full-size labels). 2.
- Measured: light labels 5.3-6.8:1; dark "Risky" lane tag 4.21:1 at 9 px (fails AA). 1.
- Spaces read "Risky route, space 1 of 5, Encounter, ahead"; spins are announced (`spinAnnouncement`). 1.5 (the
  hop-over and route-not-taken states are not announced).

### 12. Story delivery (weight 5)

**Method.** Rubric, 10 points:
- (2) The cold open hooks within 30 seconds with a concrete question and leads straight into play.
- (2) Story beats are placed on the map where they happen.
- (2) Who you fight and why is explained before every bout.
- (2) What you have learned is visible as you go (a case board, a record, the mystery advancing).
- (2) No repetition or dissonance (text repeated verbatim, a bout's setting at odds with the story).

**Baseline: 5.5.**
- The cold open is three pages: a title card, one Night Book line, "Earlier that day." It then drops you on a settings
  page with path and board-length radios rather than into the story (`x-d-cold-3.png`, `x-d-after-cold.png`). 1.
- Scenes are spaces (Tease, Opening scene, Chapter, Bridge, Ending), but as icons in a row, not places. 1.5.
- Chapter intros are eight pages of good, voiced script; Carbon encounters get one line and an invoice slip. 1.5.
- The Corkboard exists in a drawer (Torn Pages, clues); Claims Cleared is an abstract counter. 1.
- The first Torn Page repeats the cold open word for word (`p-dark-rm-after-spin.png`); the chapter set at Gramma's
  class is fought on a "Municipal Budget Hearing Mat" Location (`d-light-ch-02-mat.png`); every page title carries
  "TEXT ONLY". 0.5.

## Top 15 problems (most costly first)

1. **No auto-battle, no watch, no take-over.** Every chapter, Carbon and elite is a full hand-played match on the mat,
   about 7-10 a page and 24 pages on the Key path; the owner's headline feature is absent (measure 5).
2. **The map is not a map.** Each act is a text list in a sidebar plus a row of icons for one stretch of one page; no
   places, no journey, no stamps (measure 2).
3. **No pop-up card for spaces.** Battles, events and shops render in a panel below the board; the battle card has no
   opponent deck, no concrete reward, no Watch or Take over (measure 4).
4. **Offered cards cannot be inspected.** Thumbnails with clipped text, and one tap takes the card; the Deck drawer is
   names only (measure 6).
5. **Wins land flat.** Returning from a won chapter shows "Chapter · done. Spin to move on"; a won encounter jumps
   straight to the card pick with no result, HP change or stamp (measures 1, 9).
6. **Nothing to come back for.** No daily or seeded challenge, no streak, no meta progression, and progress is counters
   ("Pages filed 0 of 24" even after a chapter win) (measure 1).
7. **Too many empty taps.** 28 taps to the first card pick for 4 real decisions; Spin is a non-choice because forks and
   stops always stop the piece; 11 taps from "Play chapter" to the first move (measure 8).
8. **Phone: the board and the action never share a screen.** The space panel is 2.2 screens below the board, so the
   piece hops off screen; the board screen is 4.1-4.4 viewports long (measure 10).
9. **Phone: focus/scroll misses after a fork.** After "Take the safe route" the view stays on the testimony list and
   the Spin button is off screen (measure 3).
10. **Event spaces without choices.** Both event spaces dealt on the seeded page were one-button text ("Carry on");
    six Desk Items in total, all small stat nudges (measure 7).
11. **Two fighters, two HP pools, unexplained.** The run fighter fights encounters with the run's HP; chapters are
    played by the campaign's own fighter at full HP; the same person can be both, and the run fighter pick shows no
    HP, ability or deck (measures 3, 12).
12. **The cold open does not lead into play.** Three pages, one of them a title card, end on "Earlier that day." and
    return you to a page of settings radios and six act cards (measure 12).
13. **Story dissonance and repetition.** The first Torn Page repeats the cold open verbatim; a chapter at Gramma's
    falling class is fought in a "Municipal Budget Hearing" Location; "TEXT ONLY" leads every title (measure 12).
14. **Small, crowded type and overlaps on the phone.** 9-9.5 px space labels and lane tags (dark "Risky" 4.21:1), the
    floating Top button over the panel's action row, act tabs clipped sideways (measures 10, 11).
15. **The home reads like a form.** Story Mode opens on counters, duplicated "Read the cold open" buttons, Path and
    Board length radios and "Open the map" on locked acts, rather than the map and one big Continue (measures 1, 3).

## Re-measuring after v2

- Same build and serve commands on the v2 branch head; same four contexts plus reduced motion; the same seed-7 init
  script for the mid-run save (a v2 board plan will deal a different board, so re-create the save through the UI with
  the same steps: Act I, Auntie Parry, risky route, Chapter 1 won, first Encounter won).
- Score every rubric line with a screenshot or log line as evidence, as above. Measure 8 counts taps with the same
  script (read every scene, risky at forks, first offer) and states the per-page count of hand-played matches.
- Owner's bar: 64.6 (twice the baseline). Our aim: 80 or more, with no measure below 6.

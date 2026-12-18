# Design Study: is Dojo Deckbuilder a true mobile game?

> Design study run on main at 1371e41c (Dec 18, 2026) by the lead: 23 routes plus the battle mat, at 360/390/412 phone, phone landscape, tablet and desktop, in light and dark (276 route shots and the mat set). Screenshot file names are cited so lanes can re-capture with `npm run shots`; the shots themselves are not committed (126 MB). Wave-1 items name an owner lane; lanes pick up their own items and say which ID a PR closes.


For Tommy and for the engineering lanes. Written Dec 18, 2026.

**Where the screenshots are**
- Route shots: `scratchpad/design-study/veteran/` (named `<route>-veteran-<size>-<theme>.png`, for example `home-veteran-phone-360-dark.png`).
- Battle mat shots: `scratchpad/design-study/mat/` (for example `mat-start-phone-390-light.png`, `attack-burst/…`).
- The critics' extra captures sit next to them in the scratchpad: `shell-review/`, `slr/`, `learnaudit/`, `cm-review/`.
- The full scratchpad path is `(lead's session scratchpad, not in the repo) `.

**How this was made.** Six critics reviewed six screen groups at 360, 390 and 412 phone widths, phone landscape, tablet and desktop, in light and dark. A skeptic then checked every finding against the code and the screenshots. This report uses the skeptic's corrected severity and the skeptic's better fix wherever one was given.

**Two IDs appear in more than one group.** `SHELL-1` appears in four groups and `STORY-1` in two. Below, those IDs carry a group prefix, for example `play/SHELL-1` or `learn/STORY-1`.

---

## 1. The verdict in one paragraph

The game is about two-thirds of the way to a true mobile game. The skeleton is right:
- a thumb bar with a raised PLAY stamp;
- 44px touch targets almost everywhere;
- real bottom sheets;
- a Play "ticket" that gets you from Home to a live match in two taps;
- a Daily Bout VS poster and a Ladder run map that are worth putting in the store.

Light and dark are both clearly designed. But the moments that matter most still feel like a web page on a phone. **The three biggest gaps:**

1. **The fight itself is squeezed and soft.** On a phone, the arena gets about 15% of the screen. Two stat-sheet panels take the rest. A hit shows up as a notice box, not a strike. On the computer's turn, the one big orange button says "Take the hit", even when you are holding a Guard.
2. **First screens are pages, not game screens.**
   - A new install shows a blank screen for about 3.5 s.
   - Three orange buttons compete for the new player.
   - Veterans are told it is their first day.
   - Most routes spend the first phone screen on a banner that repeats the (cut-off) top-bar title.
   - Pinned buttons float mid-screen or bump into the PLAY tab.
3. **The reasons to come back are hidden.**
   - The streak reads "0-day".
   - 28 unopened packs show nowhere on the CARDS tab.
   - The Job Board bonus is in a closed drawer.
   - 11 Gold Stars sit at the very bottom of the Forge.
   - A Ladder auto-battle takes 25–35 s, and its bout card pushes players toward the lower-paying choice.

One theme note: in dark mode the brand ink-blue turns into a pale grey slab on active tabs. That needs a decision from you (see "Decisions for Tommy").

Average scores (out of 5) across 32 screens: **mobile truth 2.8**, theme parity 3.6, tablet/desktop 3.2, marketability 2.7.

---

## 2. Score table

Scores are 1–5. They are the critic's scores, adjusted where the skeptic showed a claim was overstated. A dash in the last column means no change.

| Group | Route | Mobile truth | Theme parity | Tablet / desktop | Marketability | Skeptic adjustment |
|---|---|---|---|---|---|---|
| Shell | home | 3 | 3 | 3 | 3 | – |
| Shell | today | 2 | 3 | 3 | 3 | Mkt 2→3: "0-day streak" comes from the test save, not from real veterans |
| Shell | search | 4 | 4 | 3 | 3 | Mobile 3→4: the hero is ~210 CSS px, not 420; the input is on screen 1 |
| Shell | settings | 3 | 4 | 3 | 2 | Mobile 2→3: theme is one tap away in the ID card; the hero is ~100px |
| Shell | bottom bar + Field Agent menu | 4 | 3 | 3 | 3 | Parity 2→3: the grey active tab is a brand gap, not breakage (decision pending) |
| Play | play | 4 | 4 | 3 | 3 | – |
| Play | duel (Fight a Friend) | 2 | 4 | 3 | 2 | – |
| Play | daily | 4 | 4 | 4 | 4 | – |
| Play | jobs | 3 | 4 | 3 | 3 | Mkt 2→3: rows already lead with non-Merit rewards; Swap already confirms |
| Play | review (Quarterly Review) | 3 | 3 | 3 | 3 | – |
| Modes | campaigns-story [story-rebuild-pending] | 2 | 3 | 3 | 2 | – |
| Modes | ladder (pre-run) | 3 | 4 | 3 | 3 | – (the pinned "Clock in" CTA already exists, so "no hook" is overstated) |
| Modes | ladder (active run + reel) | 4 | 4 | 3 | 4 | – |
| Modes | replay | 2 | 3 | 1 | 2 | Mkt 1→2: the empty archive comes from the test save |
| Learn | learn | 2 | 4 | 3 | 2 | – |
| Learn | kata | 3 | 4 | 4 | 3 | – |
| Learn | fundamentals | 3 | 3 | 4 | 4 | – |
| Learn | manual | 2 | 4 | 3 | 2 | – |
| Learn | rules | 2 | 4 | 3 | 3 | – |
| Learn | quickstart | 3 | 4 | 4 | 3 | – |
| Learn | story (backstory) | 2 | 4 | 4 | 3 | – |
| Meta | cards (Card Library) | 2 | 3 | 4 | 2 | – (the Library-to-pack link already exists; the list default is still a spreadsheet) |
| Meta | collection (Pack Counter) | 3 | 3 | 4 | 3 | – (dark graphite is system-wide; this score waits on the dark-stage decision) |
| Meta | pack ceremony | 3 | 3 | 3 | 3 | – |
| Meta | forge | 2 | 4 | 4 | 3 | – |
| Meta | personnel | 3 | 3 | 2 | 2 | Mobile 2→3: the count and the "closest to a seal" list already exist |
| Mat | mat-start | 2 | 4 | 3 | 2 | – |
| Mat | mat-selected | 3 | 4 | 3 | 3 | – |
| Mat | mat-attack | 2 | 4 | 3 | 2 | – (poses and the −N float exist, but the notice box hides them) |
| Mat | mat-opponent | 2 | 3 | 2 | 2 | – |
| Mat | mat-choice | 4 | 3* | 3 | 2 | *Dark was not captured, so parity is unverified |
| Mat | mat-result | 3 | 4 | 4 | 3 | – (the reward is above the fold at 390, but the folder tab hides the result sentence) |

**About the test save.** The "veteran" save (`scripts/probes/perf-veteran-save.mjs`) only seeds Merit. It has no Orientation record, no Daily results, no Story wins, no Ladder visit and no replay archive. So many "veteran" screens are really first-visit screens. Real veteran states of Story, Ladder, Replay and Personnel are still unreviewed. Fixing the save is part of W1-06.

---

## 3. Fix wave 1 (do first)

This wave holds every CONFIRMED or PARTLY finding at P1, plus cheap (S) P2s. Findings with one root cause are merged. Two items are larger than S but sit here on purpose: W1-16 (the top theme-parity gap, a mechanical token swap) and W1-23 (a token sweep).

Lanes: L7 screens/shell, L11 mobile per-screen layout, L16 accessibility, L2 speed, L8 Story, L9 Bosses, L5 Daily Bout, L3 economy, L4 Gold Stars, L15 consolidation.

### The battle mat (P1)

#### W1-01 · Give the fight the screen
- **Severity / effort / owner:** P1 · M · L11
- **Sources:** MAT-1 (CONFIRMED), MAT-14 (PARTLY), the skeptic's "dock height jump"
- **What's wrong:** On a phone, each player panel is about 145px of stats. The arena gets about 125px, so you see the fighters from the thighs down. A "Scene" card and a leftover "latest filing" box (`.pm-latest`, not a toast) cover what is left. When the dock changes height between turns, the hand moves about 50px under your thumb.
- **Fix:**
  1. Shrink each HUD to one 56–64px row: a 40px portrait, the name, an HP bar with the number inside, a Focus pip, and a slim Momentum tick or "COMBO READY" flag.
  2. Move ATK/DEF/SPD, Combos, the card count and Stats into a sheet that opens when you tap the HUD (reuse `phone-stat-glossary.tsx`).
  3. Only after the HUD shrinks, change the arena row in `phone-mat.css:22` to `minmax(220px,1fr)`. Doing it first overflows the 100dvh shell.
  4. After about 2 s, collapse the arena rail to small chips.
  5. Hide `.pm-latest` while the Scene card shows.
  6. Give `.pm-dock` a fixed min-height so the hand never jumps.
  7. Check both themes.
- **Screens:** `mat-start-phone-390-light.png`, `mat-start-phone-390-dark.png`, `mat-start-phone-360-dark.png`, `mat-attack-phone-390-dark.png`, `attack-burst/mat-attack-phone-390-light-try1.png`

#### W1-02 · On the computer's turn, guarding is the big button
- **Severity / effort / owner:** P1 · M · L11
- **Sources:** MAT-3 (CONFIRMED), plus three skeptic items: the table layout has the same problem, the ▲ glyph is wrong in every preview, and RUSH! hides the incoming card
- **What's wrong:** The only orange button says "TAKE THE HIT · 2 DAMAGE", even when a legal Guard is the front card in your hand. Defending needs a hidden tap on the hand. Four overlays stack on the arena, so the incoming card reads "ody Kick". HP loss is shown with ▲, an up arrow. Tablet and desktop do the same, and their guard chips are clipped ("Bloc…").
- **Fix:**
  1. Keep it presentation-side and deterministic. Do not pick a "best" card with bot logic.
  2. When `handChoice.kind === 'defense'` and any hand card is enabled, demote "Take the hit" to secondary.
  3. Make the primary "Guard with <front/lifted legal card>" through the existing commit path, or add a "Choose a guard ↓" cue on the fan.
  4. Apply this to the phone dock and to the table layout's action pill.
  5. Change `PREVIEW_ICON.hit` (`mat-parts.tsx:169`) to ▼ or "−" everywhere.
  6. Queue RUSH! after the incoming card settles, and hide the Scene card while an incoming card shows.
- **Screens:** `mat-opponent-phone-390-dark.png`, `mat-opponent-phone-360-light.png`, `mat-opponent-tablet-light.png`, `mat-opponent-desktop-light.png`, `mat-selected-phone-390-dark.png` (the ▲ glyph)

#### W1-03 · Make a hit land on the fighter
- **Severity / effort / owner:** P1 · M · improvement loop
- **Source:** MAT-2 (PARTLY)
- **What's wrong:** A hit is a centred "BOP! 1 DAMAGE CERTIFIED" box. It covers both fighters and the hit poses and "−1" float that already exist underneath. There is no lunge or knockback on phones.
- **Fix:**
  1. On phones, shrink `.playtest-vfx-cue` or move it onto the defender, without the box chrome.
  2. Add a transform-only lunge and knockback to `.pm-fighter.is-attack` / `.is-hit`, reusing the reel's `reel-recoil` keyframes.
  3. Gate it behind the existing is-still and reduced-motion rules.
  4. Optionally add an ember chunk on `.pm-hp-trail`, which already has a 0.6 s transition. Do not add a second float.
  5. Pair it with the existing Paper Foley cue and the guarded buzz.
- **Screens:** `mat-attack-phone-390-dark.png`, `mat-attack-phone-390-light.png`, `attack-burst/mat-attack-phone-390-dark-try1.png`

#### W1-04 · Tablet and desktop mat: tools pile onto the action bar
- **Severity / effort / owner:** P1 · S · L11
- **Sources:** MAT-4 (CONFIRMED), the utilities part of MAT-12, the skeptic's "stale IMPACT CERTIFIED strip"
- **What's wrong:**
  - On tablet, the Market, Leave, Look up, More, Auto and Sound pills spill out of their 284px column. They hide the phase word ("…TIATE") and the coach line on every turn.
  - On desktop they cover the Loadout and Combos panels.
  - Last turn's "IMPACT CERTIFIED" strip stays on screen during the opponent's turn.
- **Fix:**
  1. Fold Market, Leave, Look up and Sound into the DESK menu.
  2. Keep Auto and More, in `repeat(2, minmax(0,1fr))` with `overflow:hidden` and short labels.
  3. Clear the exchange strip when the phase changes.
  4. Add a test that the `.qd-mat-utilities` rect does not overlap `.qd-action-pill` at 820×1180.
- **Screens:** `mat-start-tablet-light.png`, `mat-selected-tablet-dark.png`, `mat-opponent-tablet-light.png`, `mat-attack-desktop-light.png`, `mat-opponent-desktop-light.png`

### First impression and shell (P1)

#### W1-05 · A splash screen instead of 3.5 s of blank
- **Severity / effort / owner:** P1 · S · L2
- **Sources:** shell/SHELL-1 (CONFIRMED), the skeptic's manifest item
- **What's wrong:** On a mid phone, a new install is blank for about 3.5 s (Settings: 4.4 s). `dist/index.html` ships an empty `#root`.
- **Fix:**
  1. Put a tiny inline splash inside `#root`: the brand mark SVG (under 2 KB), "DOJO DECKBUILDER", and a paper stamp "Opening the dojo…".
  2. Style it with inline CSS that reads the `data-theme` the pre-paint script already sets.
  3. Add `role="status"` and `aria-busy`.
  4. Use no animation under reduced motion.
  5. The manifest's `background_color` is light only (`#eee8dc`). Pick a neutral colour that hands off well to both themes.
- **Screens:** perf-audit numbers in `docs/performance-audit.md:122`

#### W1-06 · One clear first step for new players, and never "first day" for veterans
- **Severity / effort / owner:** P1 · M · L7
- **Sources:** HOME-1 (CONFIRMED P1), HOME-2 (PARTLY P2), the veteran part of LEARN-1, the Quick Start hero, the skeptic's test-save item
- **What's wrong:**
  - A new player's first screen has three orange buttons: "Start Orientation Day" (top quarter), an illustrated "START A RUN" for the 7-floor Ladder, and PLAY. All the art and size point at the wrong first fight.
  - A Level-30 player sees "FIRST DAY AT THE DEPARTMENT?" on Home, the Desk, Learn ("Your next lesson: Orientation Day") and Quick Start.
- **Fix:**
  1. Add `needsOrientation() = !orientationStatus().completed && !careerHasFiled()` in `app/learn/orientation-launch.ts`, and move `careerHasFiled` there.
  2. Use the helper at `companion-app.tsx:274` and `:319`, in Learn's `NextLesson`, and in the Quick Start hero CTA (`reference-pages.tsx:139`).
  3. A restored career marks Orientation complete on load.
  4. Add an "orientation" branch to `homeLead()`: "Orientation Day · One guided fight with the Crash Test Dummy · 2 min", CTA "Fight the Dummy" in the thumb slot, and a ghost "I know the drill" link.
  5. On phones, stop rendering the separate `.orientation-band`. Keep it on desktop.
  6. The Ladder stays reachable from "More ways to play".
  7. Fix the test save: add an Orientation record and Daily results.
- **Screens:** `shell-review/new/home-new-phone-360-light.png`, `shell-review/new/home-new-phone-360-dark.png`, `home-veteran-phone-360-light.png`, `home-veteran-phone-landscape-light.png`, `learn-veteran-phone-360-light.png`

#### W1-07 · Pinned buttons: one dock rule, no collisions with PLAY
- **Severity / effort / owner:** P1 · M · L7
- **Sources:** DUEL-1 (CONFIRMED), DUEL-2 (CONFIRMED P2), FUND-1 (CONFIRMED P1), the skeptic's "pinned CTAs collide on every route" and "dead offsets" items
- **What's wrong:**
  - Each pinned button picks its own distance from the bottom bar, and nothing knows the PLAY tab rises 12px.
  - The Play ticket button overlaps PLAY by 4px, and the ready bar and `.pf-pinned-cta` touch it.
  - On Fight a Friend, the sticky button floats over the form with no backing, wraps to two tilted lines at 360/390, and is not sticky in landscape.
  - The Duel first screen is all explanation; the first input sits at y≈632.
  - On Fundamentals, the pinned bar floats mid-card over the examiner's name, with a second orange "Start Exam 1" on the same screen.
  - Story's dock touches the raised PLAY tab.
- **Fix:**
  1. Add `--pf-fab-rise: 12px` in `shell.css` and use it in the PLAY tab transform.
  2. Every pinned CTA uses `bottom: calc(var(--pf-thumb-bar-space) + var(--pf-fab-rise) + 8px)` with a canvas-coloured backing (copy `.play-phone-launch`).
  3. Extend the Duel sticky rule to `(max-height:500px) and (orientation:landscape)`.
  4. Shorten the Duel label to "Start the match" and keep the tilt.
  5. Duel at ≤600px: collapse the hero to an eyebrow plus one line, drop the repeated panel header, put "How it works" in a disclosure, and default Player 1 to the Field Agent name.
  6. Fundamentals: delete `.exam-shortcut` and dock the "Take the exam" tray flush to the thumb bar.
  7. Delete the dead `bottom: 84px` (`play-stepper.css:88`) and the hardcoded `82px` in `.pf-pinned-cta` (`globals.css:298`).
- **Screens:** `duel-veteran-phone-360-light.png`, `duel-veteran-phone-390-light.png`, `duel-veteran-phone-landscape-light.png`, `play-veteran-tablet-dark.png`, `fundamentals-veteran-phone-360-light.png`, `campaigns-story-veteran-phone-360-light.png`

#### W1-08 · Desktop Play: the ready bar slides under the side rail
- **Severity / effort / owner:** P1 · S · L7
- **Sources:** PLAY-1 (CONFIRMED), the label part of PLAY-5 (CONFIRMED P2)
- **What's wrong:**
  - On desktop, the main mode's launch bar is centred on the window, not the column. The 236px rail covers its left edge ("Duel · Sensei Ducktape" is clipped).
  - One action has three names: "START DUEL", "Fight" and "Open the Quick Duel mat".
- **Fix:**
  1. `.play-ready { left: var(--pf-shell-rail); right: 0; margin-inline: auto; width: min(1100px, calc(100% - var(--pf-shell-rail) - 32px)); transform: none; }` (no 100vw maths).
  2. Use one `startLabel` for the long and short forms, and delete `launchLabel`.
- **Screens:** `play-veteran-desktop-light.png`, `play-veteran-desktop-dark.png`, `play-veteran-tablet-dark.png`

### Modes (P1)

#### W1-09 · Result screen: the folder tab covers the result sentence
- **Severity / effort / owner:** P1 · S · L15
- **Sources:** LADDER-4 (CONFIRMED), MAT-8 (CONFIRMED)
- **What's wrong:** After every match and every Ladder bout, the "INCIDENT REPORT" tab hides the line under the headline ("…knocked out Miss Direction in round 8"). Cause: a later `@layer components` rule (`match-result.css:237`) resets the margin that makes room for the tab.
- **Fix:** Add a `--mr-folder-tab-h: 24px` token used by the tab's `top` and the folder's `margin-top`. Merge the four stray `@layer components` blocks in that file.
- **Screens:** `mat-result-phone-390-dark.png`, `mat-result-phone-390-light.png`, `mat-result-desktop-light.png`, `slr/report.png`

#### W1-10 · Auto-battle reel: 8–12 s, remembers its speed, fits landscape
- **Severity / effort / owner:** P1 · M · L11 (L8 checks the Story watch)
- **Sources:** LADDER-2 (CONFIRMED), LADDER-3 (CONFIRMED)
- **What's wrong:**
  - A Floor 1 auto-battle reel runs 25–35 s, mostly repeated "X blocks it" lines. 2× resets every bout. That kills the "one more floor" rhythm.
  - In phone landscape, the reel's title, round badge and both HP bars scroll out of view.
  - The same dialog runs Story and Instant Replay.
- **Fix:**
  1. Merge runs of blocked strikes into one "blocks ×3" beat.
  2. Lower `MOST_STRIKES` for auto-battles to about 10, and cut attack beats to about 650 ms.
  3. Reuse the Ringside speed radiogroup on the Ladder reel, with a per-player pref that persists the way Story's `writeSagaPrefs` does. Do not add it to Settings.
  4. Default the Ladder to fast.
  5. Add a landscape rule in `bout-reel-dialog.css`: a two-column grid at 100dvh with no internal scroll.
  6. Leave the engine untouched, and re-measure the time once done.
- **Screens:** `slr/reel-p-light-2500.png`, `slr/reel-p-light-end.png`, `slr/reel-after.png`, `slr/reel-l-dark-2500.png`

#### W1-11 · Ladder bout card nudges players toward the lower-paying choice
- **Severity / effort / owner:** P1 · S · L3
- **Sources:** the skeptic's missed P1, LADDER-6 (PARTLY P2)
- **What's wrong:**
  - "Auto-battle" is the filled orange button and "Fight it yourself" is a ghost. Fighting by hand pays about 3×, stamps cards, avoids the Timesheet cap, and is the only way to unlock auto-continue.
  - The unlock rule reads as a scolding error: "can auto-continue on no floors yet: the floors reached…".
- **Fix:**
  1. Give the two buttons equal weight, or make "Fight it yourself" the primary on floors not yet unlocked for auto-continue.
  2. Rewrite `handFloorNote` as progress: "Auto-continue: 0 of 7 floors unlocked · fight a floor at least half by hand to unlock it."
  3. Show a lock glyph and the reason on the disabled button itself.
  4. Show the reel ticker line only on the finished frame, or when a floor unlocks.
- **Screens:** `slr/ladder-run-light.png`, `slr/reel-after.png`

#### W1-14 · Story screen: the brief for PR #111 [story-rebuild-pending]
- **Severity / effort / owner:** P1 · M · L8
- **Sources:** modes/STORY-1 (CONFIRMED P1), STORY-3 (CONFIRMED), three skeptic items: ★ means two things, the hero action is dropped, two orange Play targets
- **What's wrong:**
  - The first phone screen is navigation: an eyebrow, an Act select, two covers and six dashed "Act N · X ahead" drawers. The chapter path starts below the fold.
  - The intro card ignores the "Play chapter 1" button already in `content/hero-cards.json`. It offers only "Dismiss introduction", and it spans full width on tablet.
  - "0/4 ★" counts chapters, but ★ also means Gold Stars.
- **Fix (feed the #111 brief; do not patch the current screen):**
  1. Keep one act switcher (the native select is fine) and drop the duplicate Act I drawer.
  2. Put the chapter path straight after the arc banner.
  3. Reuse `<HeroCard>` with the existing "Play chapter 1" plus "Not now", inside the `.saga-arcs` column.
  4. Reserve ★ for Gold Stars and say "0 of 4 chapters".
  5. While a mode's dock shows, avoid two orange Play targets side by side (W1-07's rise token).
  6. Target: chapter 1 is visible above the dock at 360×800.
- **Screens:** `campaigns-story-veteran-phone-360-light.png`, `campaigns-story-veteran-phone-390-dark.png`, `campaigns-story-veteran-tablet-light.png`

### Learning (P1)

#### W1-12 · The Rules toolbar is broken on phones and tablet
- **Severity / effort / owner:** P1 · S · L11
- **Sources:** RULES-1 (CONFIRMED), the skeptic's "stale scroll margin" item
- **What's wrong:**
  - The sticky tool strip is 179px tall. The search box and the chapter picker are cut off ("Search all rul", "01 · Welcome t"), and a helper line renders as raw uppercase body text.
  - The header, the strip and the bottom bar leave about 500px for reading.
  - Chapter jumps land under the strip.
- **Fix:**
  1. Drop `<SearchAllReferences/>` from the strip.
  2. At ≤860px, use `grid-template-areas: "search picker"` in one 52px row.
  3. Hide the picker's `<small>` on phones.
  4. Compute `scroll-margin-top` from a `--rules-tools-h` property instead of the hard-coded 145px.
  5. Check whether ReturnToMatch already renders nothing before adding a guard.
- **Screens:** `rules-veteran-phone-360-light.png`, `rules-veteran-phone-390-dark.png`, `rules-veteran-tablet-dark.png`, `learnaudit/rules-scrolled.png`

#### W1-13 · The Learn hub as a training path
- **Severity / effort / owner:** P1 · M · L7
- **Source:** LEARN-1 (CONFIRMED). The veteran gating is in W1-06.
- **What's wrong:** Learn reads like a syllabus: about 2.4 phone screens of six equal text cards. Orientation is listed twice. Locked exams look the same as open ones. There is no progress and no examiner art.
- **Fix:**
  1. Build a vertical LearnPath: Orientation, Dummy, Alice, Bob, Formless, then the Certificate.
  2. Each node gets a mini examiner portrait (`examinerCharacter()`).
  3. Node states use tokens: passed = brass "Certified" stamp; open = ember ring plus an inline "Take the exam" (calls `launchExam`, and still deep-links to the exhibit in `#fundamentals`, per decision 228); sealed = dashed rail, lock glyph, muted text.
  4. Add a "1 of 5" meter, and remove the duplicate Orientation card.
- **Screens:** `learn-veteran-phone-360-light.png`, `learn-veteran-phone-360-dark.png`, `learn-veteran-desktop-dark.png`, `learnaudit/learn-full.png`

### Cheap P2s

#### W1-15 · Page titles fit on a 360 phone
- **Severity / effort / owner:** P2 · S · L11 (L7 owns the chip)
- **Sources:** play/SHELL-1, modes/SHELL-1, the skeptic's learn truncation item, SHELL-5, the cheap part of LIB-3
- **What's wrong:** At 360, the Field Agent chip ("L30 / SAVED HERE", about 120px) cuts every title: "FIGHT A F…", "QUARTERL…", "STORY M…", "KATA PRO…", "CARD LIBR…", "PERSONNE…".
- **Fix:**
  1. Below 430px, the chip becomes the avatar with a brass L30 badge.
  2. While the build is local-only, the second line becomes the ticket count. When sign-in is live, keep the account word.
  3. Below 380px, allow a 2-line title (`-webkit-line-clamp: 2`, about 17px).
  4. Keep the avatar at least 44px, and keep the save state in the ID card, the aria-label and a toast.
- **Screens:** `duel-veteran-phone-360-light.png`, `review-veteran-phone-360-dark.png`, `ladder-veteran-phone-360-light.png`, `kata-veteran-phone-360-light.png`, `cards-veteran-phone-360-light.png`, `personnel-veteran-phone-360-dark.png`

#### W1-16 · Dark mode: bring ink-blue back to active tabs and badges
- **Severity / effort / owner:** P2 · M · L7
- **Sources:** SHELL-2 (PARTLY), the nav part of STORY-5, the badge part of FUND-2, meta/SHELL-1
- **What's wrong:** In dark mode, `--pf-blue` is pale grey `#cfd3d8`. Every place that uses it as a fill (the active tab, the rail row, the agent-card band, the "EXAM 1 OF 4" badge, quick-phase and chapter-nav fills, the search filter) becomes a bright grey slab. Light reads "ink-blue structure". Dark reads "grey".
- **Fix:**
  1. Add a fill pair `--pf-blue-fill` / `--pf-on-blue-fill` (light `#183f62`/`#fffaf0`; dark a deep ink-blue / cream).
  2. Migrate every `background: var(--pf-blue)` + `color: var(--pf-on-blue)` pair to it.
  3. Keep `--pf-blue` (`#cfd3d8`) for lines and text on dark paper.
  4. Give the sub-route state (`aria-current="true"`) the brass tick and a firmer border.
  5. Add a contrast check in `tests/shell/theme-tokens.test.mjs`, and check that focus rings stay visible on the new fill.
- **Screens:** `home-veteran-phone-360-dark.png`, `home-veteran-desktop-dark.png`, `shell-review/agent-menu-360-dark.png`, `cards-veteran-phone-360-dark.png`, `fundamentals-veteran-phone-390-dark.png`

#### W1-17 · Level meters say the same thing as their bars
- **Severity / effort / owner:** P2 · S · L3
- **Sources:** the meter part of FIELD-1, three skeptic items (LevelMeter mismatch, rail "Level 31", two goals on one screen), TODAY-2 (CONFIRMED)
- **What's wrong:**
  - The meter label shows total Merit, but the bar fills by progress inside the level, so the words and the fill disagree at every level.
  - The desktop rail promises "Level 31", which does not exist.
  - A locked mode shows a wall of jargon ("eligible match pay", "level credit") and two different goals (900 to L4 and 0/150 to L2).
- **Fix:**
  1. In both branches of LevelMeter, label `${into} / ${span} Merit to ${shortGoal}`.
  2. When maxed, say "6,500 Merit to next bonus".
  3. In `app/play/mode-gate.tsx`, write three lines: "Opens at Level 4", a meter scoped to that level, and "Play Quick Duel →".
  4. Move the by-hand and 3-round rules into the Merit term slip.
- **Screens:** `shell-review/agent-menu-360-dark.png`, `today-veteran-desktop-light.png`, `shell-review/new/today-new-phone-360-light.png`

#### W1-18 · Streaks never say "0-day"
- **Severity / effort / owner:** P2 · S · L5
- **Sources:** DAILY-1 (CONFIRMED), RETAIN-1 parts a and d
- **What's wrong:** With no history, the Daily panel shouts "0-DAY STREAK" over three zeros. The fight button has urgency but no stake. On Today, the streak hides in a closed drawer.
- **Fix:**
  1. When `played === 0`, say "Start your streak today" and hide the zero tiles.
  2. Under the CTA, add "Day 1 of a streak · official result counts".
  3. When the streak is above 0, put a brass chip "Day 4 streak, keep it alive" beside the countdown.
  4. Show the streak openly on Today, and keep the attendance grid in the drawer.
- **Screens:** `daily-veteran-tablet-light.png`, `daily-veteran-phone-360-light.png`, `today-veteran-desktop-light.png`

#### W1-19 · Fight buttons press on touch
- **Severity / effort / owner:** P2 · S · L7
- **Source:** FEEL-1 (CONFIRMED)
- **What's wrong:** `.bout-fight`, the signature button on Daily, Duel and others, has a hover lift that sticks after a tap and no press state.
- **Fix:**
  1. Add `.bout-fight:hover` to the existing `(hover:none)` neutraliser.
  2. Add `.bout-fight:active { translate: 3px 4px; box-shadow: 1px 1px 0 var(--pf-stage-edge); transition-duration: 60ms }`. Use the `translate` property so it composes with any tilt.
  3. Under reduced motion, keep the shadow change and drop the translate.
- **Screens:** `daily-veteran-phone-360-light.png`, `duel-veteran-phone-360-light.png`

#### W1-20 · Pack opening: "Tear it open" under the thumb
- **Severity / effort / owner:** P2 · S · L7
- **Sources:** PACK-1 (PARTLY), three skeptic items: the hint arrow points the wrong way, the foil badge is hidden on phones, the bag art is clipped at 360
- **What's wrong:**
  - The only full-width button in the thumb zone is "Close · cards saved".
  - The hint "Tap to tear it open ↓" points at Close.
  - "Pack 1 · already filed" leaks into the suspense beat.
  - On phones, a foil pull shows only as a faint glow.
  - At 360 the bag logo reads "DOJ●" / "DECKBUIL ER".
- **Fix:**
  1. While sealed, show a primary "Tear it open" footer button wired to `flow.tear`.
  2. Close becomes a 44px × in the head (aria-label "Close, your cards are already in your collection").
  3. The eyebrow becomes `Iron Wall · ${owned}/${total}`, and "already filed" stays in the sr-only announcement.
  4. Point the arrow up, or drop it.
  5. Un-hide `.pack-card-foil-badge` on phones.
  6. Check PaperBag at 118px and 96px.
  7. Swipe-to-tear is optional.
- **Screens:** `cm-review/pack-light-700.png`, `cm-review/pack-dark-700.png`, `cm-review/pack-light-step1.png`, `collection-veteran-phone-360-light.png`

#### W1-21 · Forge: Gold Stars up top, and the stamp off the headline
- **Severity / effort / owner:** P2 · S · L4
- **Sources:** FORGE-1 (PARTLY), FORGE-2 (CONFIRMED)
- **What's wrong:**
  - 11 unspent Gold Stars sit at the bottom of a ~1,950px phone page.
  - The "After hours" stamp strikes through the eyebrow at 360 and 390.
  - The step "chips" look tappable but are not.
- **Fix:**
  1. When the balance is above 0 at ≤860px, render a small `ForgeGoldStarsBanner` under `.forge-hero`: "11 Gold Stars to spend", with Improve a card and Upgrade a fighter. Use a component, not grid reordering, so focus order matches.
  2. Add an informational brass count on the Cards hub. No red dot.
  3. Put the stamp in flow at ≤600px.
  4. Render the steps as plain wrapping text.
- **Screens:** `cm-review/forge-full-light.png`, `forge-veteran-phone-360-light.png`, `forge-veteran-phone-390-dark.png`

#### W1-22 · The Card Library opens on card faces
- **Severity / effort / owner:** P2 · S · L11 (L2 checks paint cost)
- **Source:** LIB-1 (CONFIRMED)
- **What's wrong:** Phones open the game's best asset as a text list. The first card sits at y≈505, under about eight rows of controls.
- **Fix:**
  1. Default to faces (`chosen ?? "cards"`), after checking first paint and INP with 24 faces on a mid phone.
  2. Fold both disclosures into one ⓘ sheet.
  3. Put List/Cards, Sort and Larger cards on one 44px row.
  4. Make search and Filters sticky.
  5. Target: the first face above y≈300 at 360×800.
- **Screens:** `cards-veteran-phone-360-light.png`, `cards-veteran-phone-412-dark.png`, `cm-review/cards-grid-light.png`

#### W1-23 · State colours drawn by tokens, the same in both themes
- **Severity / effort / owner:** P2 · S–M · L15
- **Sources:** REVIEW-1 (PARTLY), REPLAY-3 (PARTLY), MAT-10 (PARTLY), MAT-15 (PARTLY), the skeptic's Quick Start green item
- **What's wrong:**
  - The Review "damage" meter is a native progress bar that looks full at 0 in light and like a capsule in dark.
  - A disabled orange button is washed pink in light and muddy brown in dark.
  - HP has three colour systems: green on phone, hardcoded yellow-red hex with `!important` on tablet/desktop, ember on the result.
  - Dark mode dims unplayable hand cards nearly to black, while light shows blank art frames.
  - Tag Team uses guard green as a brand accent.
- **Fix:**
  1. Restyle the Review `<progress>` with `::-webkit-progress-*` / `::-moz-progress-bar`: track `var(--pf-surface)`, a `var(--pf-line-strong)` border, a `var(--pf-brass)` fill, and ticks at `REVIEW_MILESTONES`.
  2. Make one shared disabled-button treatment in `globals.css` and use it in both themes.
  3. Point `hp-bar.css` and the result bar at the existing `--pf-health-*` tokens, and delete the hex gradients and `!important`, including the status looks.
  4. Replace the per-theme brightness filters with one token veil, and outline the legal guards.
  5. Add an eager/priority prop to CardFace art for the hand and the stand card.
  6. Change the Tag Team accent from green to red/ink (`reference-pages.tsx:162`).
- **Screens:** `review-veteran-tablet-light.png`, `review-veteran-desktop-dark.png`, `replay-veteran-phone-360-dark.png`, `mat-start-tablet-light.png`, `mat-opponent-desktop-light.png`, `mat-opponent-desktop-dark.png`

#### W1-24 · The Replay page stretches on tablet and desktop
- **Severity / effort / owner:** P2 · S · L11
- **Source:** REPLAY-1 (CONFIRMED)
- **What's wrong:** The grid rows stretch to the page height. The hero is about 320px of whitespace, and on tablet the Watch button is a 140px pink slab.
- **Fix:**
  1. Add `align-content: start` on `.replay-page`.
  2. Give `.replay-paste` its paper box at all widths.
  3. Audit the sibling grid pages: friends, personnel, kata, daily, collection.
- **Screens:** `replay-veteran-tablet-light.png`, `replay-veteran-desktop-light.png`, `replay-veteran-desktop-dark.png`

#### W1-25 · Field Manual: hide the draft workflow from players
- **Severity / effort / owner:** P2 · S · L7 (needs Tommy's choice, see Decisions)
- **Sources:** MANUAL-1 (PARTLY), the skeptic's "Tempo DRAFT overlap" item
- **What's wrong:** Players see "Dashed — new entries waiting for approval", DRAFT stamps and "waiting for the owner's approval". The stamp also overlaps the term text.
- **Fix:**
  1. In production builds, hold back `draft: true` entries: filter them out of `tabTopics` and search.
  2. Drop the legend, the Modes "Draft" stamp and the approval title.
  3. Keep the dashed stamps under `import.meta.env.DEV`.
  4. Do NOT render drafts as normal chips; that ships unapproved copy.
  5. Fix the chip overlap.
- **Screens:** `manual-veteran-desktop-dark.png`, `manual-veteran-phone-360-light.png`, `learnaudit/manual-scrolled.png`

#### W1-26 · Task dots: one per tab, on the icon, and a pack count on CARDS
- **Severity / effort / owner:** P2 · S · L7
- **Sources:** SHELL-3 (CONFIRMED), RETAIN-1 part c (as corrected by the skeptic)
- **What's wrong:**
  - A veteran Home shows 5–6 orange dots.
  - Dots drift about 40px from the icon on wide tabs and sit on labels ("DAIL●").
  - Settings uses the same orange dot for a calm "Saved".
  - 28 unopened packs show nowhere on CARDS.
- **Fix:**
  1. In ShellBar, wrap the icon in `.shell-tab-icon` (`position:relative`) and render TaskDot inside it.
  2. PageTabs use the existing `.task-dot--inline`.
  3. One dot per destination, and none on tiles whose caption already says the state.
  4. Settings' "saved" becomes a brass check.
  5. CARDS gets one count dot when tickets are waiting.
- **Screens:** `home-veteran-phone-landscape-light.png`, `today-veteran-desktop-light.png`, `settings-veteran-phone-360-light.png`

#### W1-27 · Play's daily-mode chips show live status
- **Severity / effort / owner:** P2 · S · L5
- **Sources:** PLAY-2 (PARTLY, cheap step), the skeptic's "Daily chip skips the VS poster" item
- **What's wrong:**
  - The Daily, Jobs and Review chips say only their names, and "The Job Board" is cut off at 360.
  - The live status already exists (`special.kicker`) but is thrown away.
  - The Daily chip drops the player straight onto the mat as the official bout. That skips the poster and gives no warning.
- **Fix:**
  1. Pass `special.kicker` as a small second line on each chip.
  2. Use clipped corners (`--pf-shell-clip`) and an ink offset shadow `3px 4px 0 var(--pf-shadow-ink-color)`.
  3. Scope the selector to remove `!important`.
  4. Route the Daily chip to the VS poster (`#today/daily`), or show a one-line "Official bout · counts for your streak" confirm. See Decisions.
- **Screens:** `play-veteran-phone-360-light.png`, `play-veteran-phone-390-dark.png`

#### W1-28 · The mat dock uses the same phase words as the tabs
- **Severity / effort / owner:** P2 · S · L11
- **Sources:** MAT-13 (PARTLY), the skeptic's phase-chip recheck
- **What's wrong:** The tabs say Prep / Attack / Upgrade, but the buttons say "Proceed to Yell", "Skip · Ascend" and "Finish turn → Hide".
- **Fix:**
  1. Dock labels: "Start attacking →", "Done · Upgrade →", "End turn".
  2. Keep the rules terms in PHASE_HELP.
  3. Do not auto-advance. Use the existing idle signal to switch the coach line to "Nothing to equip · Start attacking →".
  4. Recheck why the top chip says "YOUR REACTION" during your own Wild Swing choice.
- **Screens:** `mat-start-phone-390-light.png`, `mat-choice-phone-390-light.png`

#### W1-29 · One word for "owned" across the Library and the Collection
- **Severity / effort / owner:** P2 · S · L7
- **Sources:** COLL-4 (CONFIRMED), the skeptic's hover-only tooltip items
- **What's wrong:**
  - Ownership has five names: collected, Uncollected, FILED, UNFILED, "Collection 265".
  - The Library says 100 collected while every series says 0 filed.
  - "Reprinted cards" jumps from 54 to 59 with no explanation.
  - The score and the series name on tiles are explained only by hover tooltips, which do nothing on touch.
- **Fix:**
  1. Use "Collected" everywhere.
  2. Rename the score to "Collector score", with a tappable Term explainer.
  3. Add one inline line explaining why starter cards count as collected but not filed.
  4. Explain or move the Reprinted counter.
  5. Copy only; no data contracts change.
- **Screens:** `cards-veteran-phone-360-light.png`, `collection-veteran-phone-360-light.png`, `cards-veteran-tablet-light.png`, `cm-review/pack-light-step2.png`

---

## 4. Fix wave 2 (next)

| ID | What | Sources | Owner | Effort |
|---|---|---|---|---|
| W2-01 | **Short-landscape pass.** The top and bottom bars leave about 290px. Every route opens on a header. Fix the existing mat landscape grid first (the HUD as corner chips, the dock inside 100dvh, the pager below the top bar). Then choose: a slim left rail, or hide the thumb bar on scroll. Pin CTAs for `.daily-hero-actions` and `.qr-actions`. Hide in-page heroes in landscape. The PWA is already portrait-locked, so this is for browser players. | SHELL-4, PLAY-4, COLL-2, MAT-5, STORY-2, HERO-1 (landscape), learn landscape item | L11 | L |
| W2-02 | **Compact phone page heroes.** Kata, Rules, Manual, Backstory, Fundamentals, Ladder pre-run, Settings and the Search hero. Hide the visual H1 (the shell title carries it), show one line of lede, and put the tally as a chip. Drop the Card Library's third title. | HERO-1, LADDER-1 (titles), SETTINGS-1, SEARCH-1 (hero), LIB-3 | L11 | M |
| W2-03 | **Home as a lobby.** A resource strip (L30 seal, Merit, tickets, streak), the hero with one CTA, and a single rail of four state medallions. A brass "28 packs to open" chip, not an orange ribbon. Show "Back tomorrow · Bout #21" after filing. Move only the Bulletin behind the Desk. A "Today's work" chain (Daily filed → 2 jobs left → Review). | HOME-3, RETAIN-1 a/b/c, play loop-chaining item | L7 | L |
| W2-04 | **Home: one lead at every width.** Feed desktop from `homeLead()`. Add a paper silhouette placeholder for slow art. Cap the tablet width at about 680px or use two columns. | HOME-4 | L7 | M |
| W2-05 | **Today leads with the fight.** Drop the chip list, keeping one "N things open" line. Put the contract card first. Move "Rule of the day" under it, with a text-link builder. | TODAY-1 | L5 | M |
| W2-06 | **Field Agent ID card as a bottom sheet.** Drag handle with a button equivalent; Escape, focus trap and restore kept. Compact identity row, then Packs / Settings / Saves, then the meter. | FIELD-1 | L7 (L16 review) | M |
| W2-07 | **One shared fighter-picker chip** (FighterFace portrait that opens the existing picker dialog or PhoneSheet) for Fundamentals, Jobs, Review and Duel. Replace the native selects; keep a listbox fallback. | FUND-1 (picker), JOBS-3, REVIEW-2 item 2 | L11 | M |
| W2-08 | **Quarterly Review hierarchy.** The equipment as a dossier chip that stays a button. The CTA uses `.bout-fight`. "Next: 20 damage → 40 Merit" under the CTA. The eyebrow copy is your call. | REVIEW-2 items 1, 3, 4 | L9 | M |
| W2-09 | **Job Board shows what it pays.** The hero tally plus "full board: a Ticket Stub". An always-visible 10-hole punch strip. Rows fill the panel, with a framed "Taking jobs as" at every width. Optional: a bigger gap before Swap, and a paper toast in place of `window.confirm`. | JOBS-1, JOBS-3 (layout), JOBS-2 polish | L5 | M |
| W2-10 | **Navigation ownership.** Daily/Jobs/Review and the learning routes light different tabs than their breadcrumbs. Do the unified route→section map and one exam name ("Fundamentals") now. Moving the Today hub under PLAY, or merging Quick Start into Learn, waits for Tommy. | IA-1, LEARN-2 | L7 | S after the decision |
| W2-11 | **Play ticket rows.** Collection as a fourth row labelled "Cards · My Collection (earns Merit)", opening a sheet or labelled "Settings ›". "Change" everywhere. Tablets get the ticket in a centred ~560px column. | PLAY-3, PLAY-5 (tablet) | L11 | S |
| W2-12 | **Ladder pre-run and run view.** A one-line record strip (best floor · runs · Timesheet) instead of the closed fold. Pay chips under each button. The HP and difficulty under the opponent portrait. A "+N Merit" stamp on the reel's finished frame, using the filed amount. A 44px "(i) Key" corner chip. A full-width 7-segment floor strip. The coach note above the VS card. | LADDER-1, LADDER-5, LADDER-7 | L11 (L3 for pay chips) | M |
| W2-13 | **Replay empty state.** Jargon-free copy, an orange "Play a Quick Duel", and an optional canonical featured-bout code. Keep "Watch a shared replay" visible. | REPLAY-2 | L7 | M |
| W2-14 | **Mat stand card.** Anchor it lower. Keep the 44px pager arrows at its lower edge. Show the damage preview as a ghost chunk on the opponent's HP bar. Put Read and To hand in the dock row. | MAT-6 | L11 | M |
| W2-15 | **Mat result payoff.** Animate a brass +55 segment on the step bar with a "next reward" marker (static under reduced motion). On phones, make the Incident Report a one-line chip so Payroll sits higher. | MAT-9 | L3 | M |
| W2-16 | **Mat choice sheet as glyph tiles.** A label like "+1 Focus" with a result line. No Back button (the engine allows no cancel). Capture dark and the zone variant. | MAT-16 | L11 | S |
| W2-17 | **Performance.** A real-GPU trace of one strike at 1440×900 and of the reel's 450–700 ms opening task (also seen on phone). Try running the reel opening in the existing `bout.worker.ts`. Then fix the top two costs. | MAT-11 | L2 | L |
| W2-18 | **Desktop mat clean-up.** A commentary lane under the rail. Fighter names as HUD headlines. Auto-raise the hand only when a card is playable. | MAT-12 (rest) | L11 | M |
| W2-19 | **Tablet hand "Inspect" tab at 44px**, or long-press plus Read on coarse pointers. | MAT-17 | L16 | S |
| W2-20 | **Pack Counter as a game screen.** Full-bleed ceremony on stage tokens at ≤700px. A centred 3+2 deal. The bag sized `min(70vw, …)`. A swipeable series bag that keeps the radio-group semantics and arrow keys, with "2 / 9". Wallet chips. Art-crop thumbs in the reveal row, with FOIL stamps. | PACK-2, COLL-1, PACK-3 | L7 | M–L |
| W2-21 | **Personnel.** Show a "1/3" chapter pip on phone tiles. Link the Seals tab's "closest to a seal". Personnel-scoped wrap grid from 700px, and remove the tablet hero and tab stretch. | PERS-1, PERS-3 | L11 | M |
| W2-22 | **Learning pages.** Quick Start mini-mat drill (keep the ‹ › pager; drop the inner "1 OF 3"). Kata "Next unlock" in the tally, row position glyphs, kicker "Practice forms", and the counter placed between the arrows. Manual as a vertical accordion with one search, the TOP button hidden. Backstory opens on the current chapter, with a Chapters sheet, a 2-line headline and no Golden Rule card (drop the `goldenRule` prop). | QS-1, KATA-1, MANUAL-2, learn/STORY-1 | L7 | M each |
| W2-23 | **Story rewards and landscape** [story-rebuild-pending]. Brass reward chips at full contrast on locked rows. "0 of 4 chapters" plus "Arc pays 6 ★, once". Night Shift and Arc Ledger as paper cards. In landscape, a one-line intro and the dock in flow. | STORY-4, STORY-2 | L8 | M |
| W2-24 | **Dark stage decision, then apply it system-wide.** If Tommy wants "night ink", retint dark `--pf-stage`, `--pf-stage-glow` and `--pf-ink-panel` and review the Home hero, the reel, Story, the Ladder VS and the Pack Counter together. Fix the Story locked silhouette locally with `--pf-line-strong`. Retune dark `--pf-manila*` only as a checked token change. No pack-only tokens. | STORY-5 (stage), COLL-3, FUND-2 (manila), PERS-2 (manila) | L15 | M |
| W2-25 | **Collection tabs hide Wardrobe and Series** behind arrows at 360. Show them as scrollable chips or regroup. | meta missed item | L11 | S |
| W2-26 | **Section-header consolidation.** Put the tape on `.section-header-art::before`. Move the six overlapping rule blocks into one file. Replace raw hex with the existing on-ink tokens. | DECO-1 | L15 | M |

## 5. Fix wave 3 (polish, later)

- **SEARCH-1:** placeholder in sans at 400 weight; clipped "All" chip; ink Cards outline; hide the duplicate search buttons on #search. (L7, S)
- **PACK-4:** "Open 5" when tickets ≥ 5; "57 to go · 12 packs" (exact). (L3, M)
- **LIB-2 (corrected):** series name on the not-collected tab; stronger art-only desaturation; surface the Unfiled chip on phones. (L7, S)
- **PERS-2:** colour portraits for unplayed fighters; a next-goal line after #111. [story-rebuild-pending] (L7, S)
- **FORGE-3:** recipe badges on one line with a type-colour edge; tappable open slots only as real buttons. (L4, S)
- **MAT-7:** move the swipe tip and the Hand list button into the piles row. Leave the approved spine design alone. (L11, S)
- **LEARN-3:** fold the three Settings ghost buttons into one quiet link. (L7, S)
- **Fundamentals counts disagree:** "four encounters" vs "1 OF 5". (L7, S)
- **Reel status chips crowd the opponent:** cap visible chips per side at "+2". (L11, S)
- **Personnel "41 FILES"** overflows its row at 360. (L11, S)
- **Stale comment** in `pack-counter.css:1` ("ink-blue in both themes"). (L15, XS)
- **PLAY-2 full "Today's work" stubs** (after W1-27 and W2-03). (L7, M)

---

## 6. Refuted, so nobody re-raises them

Only one finding was refuted outright (JOBS-2). The other lines are specific claims that a skeptic disproved inside a PARTLY verdict.

- **JOBS-2:** "Swap has no confirm and can burn the day's swap." False. `window.confirm` guards it, and Swap hides once used. What is left is cosmetic (W2-09).
- **IA-1:** "The Daily chip jumps the tab to DESK; 3 taps." False for Daily. The chip launches the bout directly (2 taps). It is true for Jobs and Review.
- **TODAY-1 as P1:** Home's Daily tile links straight to #daily, so Today is not the main path.
- **RETAIN-1 / DAILY "veterans see 0-day":** a test-save artifact. Active players see their real streak.
- **HOME-2 as P1:** a worst-case test save, and one tap on "I know the drill" dismisses it for good. It is still worth fixing (W1-06).
- **HOME-3 step 4** (move "More ways to play" into Play): it conflicts with HOME-1, which relies on it.
- **HOME-4 "lazy art leaves blank tiles":** a capture-timing artifact. `loading="eager"` would not help.
- **SHELL-2 "louder than PLAY":** arguable. PLAY keeps its saturation and its raised stamp.
- **SHELL-5 "Saved here is storage jargon":** it is the account word once sign-in is live.
- **SETTINGS-1 "theme is buried":** Lighting is one tap away in the ID card.
- **SEARCH-1 "420px hero":** that is device px. It is about 210 CSS px, and the input is on screen 1.
- **FIELD-1 "mismatch only when maxed":** wrong. It happens at every level (W1-17).
- **TODAY-2 "edit today-page":** the copy lives in `mode-gate.tsx`.
- **PLAY-2 "use `--pf-shadow-paper`":** that is a blur shadow, not the offset paper shadow.
- **PLAY-3 "CollectionMode chooses your cards":** it is an earning rule, and its link leaves the page.
- **PLAY-5 "stretch the phone ticket to tablet":** it needs a capped column.
- **JOBS-1 "lead rows with non-Merit rewards":** already done (`feeLabel`).
- **REVIEW-1 `--pf-surface-sunken`:** that token does not exist.
- **REVIEW-2 item 5** ("Weekly" vs "Quarterly"): it is the game's satire voice, not a defect.
- **FEEL-1 "hardcode `rotate(-1.5deg)` in :active":** it would re-tilt the Daily button. Use `translate`.
- **play/SHELL-1 "trimming the badge is enough":** it is not enough at 360.
- **STORY-1 (modes) "build a custom act sheet":** unnecessary. One native select is fine.
- **STORY-2 "fold the Play CTA into the nav row":** no. That makes two orange Play targets side by side.
- **STORY-4 "0/4 ★ is stars" and "dead space":** it counts chapters, and the bottom padding clears the dock.
- **STORY-5 "retint global `--pf-stage` as a Story fix":** that is a theme-wide decision (W2-24).
- **LADDER-1 "no hook":** the pinned "Clock in as <fighter>" CTA already exists.
- **LADDER-2 "exactly 37 s":** the harness skipped to the end. Re-measure; it is likely 25–35 s.
- **LADDER-6 "repeats under every beat":** it is one persistent ticker line.
- **REPLAY-2 "empty even for L30":** a test-save artifact. Replay is also not part of the first session.
- **REPLAY-3 "the placeholder is the only label":** a visible label exists. A clipboard button is optional.
- **MANUAL-1 "render drafts as normal chips in production":** forbidden. That ships unapproved copy.
- **QS-1, KATA-1, learn/STORY-1 "drop the ‹ › pager":** it contradicts owner decisions 200 and 233. Keep it.
- **HERO-1 "no learning route shows an action in landscape":** Quick Start and Learn do.
- **FUND-2 "remap `--pf-blue` sitewide / new folder tokens":** scope it to the badge and reuse `--pf-manila*`.
- **LEARN-3 "Settings links break the AGENTS rule":** the rule covers shell buttons, not in-content deep links.
- **PACK-1 "the natural tap closes it" and "reads as duplicates":** the bag is large and in reach, and packs only hold unowned cards.
- **PACK-3 "add NEW stamps":** every pack card is new.
- **COLL-3 "the dark Pack Counter is an afterthought":** dark graphite is system-wide. No pack-only token.
- **COLL-2 "195px left" and "cap the top bar at 52px":** about 290 CSS px is left, and the bar is already under 52px.
- **LIB-2 "the Library-to-pack loop isn't wired":** it is (the dossier's "View <series> packs"). A "Missing" chip would duplicate Unfiled. Fading the whole face breaks the ownership rule.
- **FORGE-1 "nothing on Cards signals Gold Stars":** dossiers and binders link to the Forge.
- **FORGE-3 "restore phone recipe thumbnails":** they were hidden on purpose to keep the hub short.
- **PERS-1 "no count; 20 blind swipes":** "41 FILES" is shown, and the Seals tab lists the closest seals.
- **PERS-2 "pin the last fighter" and "label on `--pf-surface-raised`":** both already exist.
- **meta/SHELL-1 "the outlined sub-route tab is a bug":** it is intentional (`aria-current` page vs true).
- **MAT-2 "no flinch, no −1":** both exist. The box hides them.
- **MAT-5 "add a landscape grid / portrait manifest":** both already exist. The grid overflows.
- **MAT-6 "drop the pager arrows":** keep them (WCAG 2.5.1, the keyboard path).
- **MAT-7 "cards rotated 80°; cap at 12°":** the vertical name spine is the approved Spotlight design.
- **MAT-9 "reward below the fold at 390", "scale the bar to the step", "`.mr-sheet-body` padding":** all wrong.
- **MAT-10 "new `--pf-hp-*` tokens" and "hex in `phone-mat.css`":** the `--pf-health-*` tokens already exist.
- **MAT-11 fps figures:** they come from headless software rendering and are relative only.
- **MAT-12 "the tucked hand is a bug":** it is a deliberate hover pattern.
- **MAT-13 "auto-advance Initiate":** risky. Initiate can hold abilities and combos.
- **MAT-14 "it's a toast":** it is the static `.pm-latest` box.
- **MAT-15 `lazy={false}`:** CardFace ignores that prop.
- **MAT-16 "add a Back button":** the choice cannot be dismissed. The engine has no cancel.

---

## 7. Missed by critics (skeptic finds), triaged

| Group | Item | Severity | Triage |
|---|---|---|---|
| Shell | Desktop rail promises "Level 31" | P2 | W1-17 |
| Shell | LevelMeter label and fill disagree at every level | P2 | W1-17 |
| Shell | Locked-mode gate shows two conflicting goals | P2 | W1-17 |
| Shell | Manifest `background_color` is light only | P3 | W1-05 |
| Shell | Test save lacks Orientation, Daily, Story, Ladder and archive data | process | W1-06. Fix before the next study |
| Play | Pinned CTAs collide with the raised PLAY tab on every route | P1 | W1-07 |
| Play | Dead and conflicting bottom offsets (`play-stepper.css:88`, `globals.css:298`) | P3 | W1-07 / W1-08 |
| Play | Daily chip skips the VS poster and the streak framing | P2 | W1-27 (Decision 4) |
| Play | Nothing chains the daily loops after the first fight | P2 | W2-03 |
| Modes | Auto-battle is primary; fighting by hand is a ghost | P1 | W1-11 |
| Modes | ★ means both chapters and Gold Stars | P2 | W1-14 |
| Modes | Story hero card drops the "Play chapter 1" already in the content | P2 | W1-14 |
| Modes | Two orange Play targets touch at the bottom of Story | P2 | W1-14 + W1-07 |
| Modes | Reel status chips cover the opponent | P3 | Wave 3 |
| Modes | A Floor 1 auto-battle leaves 3/28 HP; no risk shown | gameplay | Gameplay backlog (engine, not Phase 1). Flag to L3 |
| Learn | Shell titles truncate on learning routes | P2 | W1-15 |
| Learn | Tag Team uses guard green | P3 | W1-23 |
| Learn | Rule-section jump offsets are stale (145 vs 179px) | P2 | W1-12 |
| Learn | Fundamentals says four exams and five pages | P3 | Wave 3 |
| Learn | DRAFT stamp overlaps the term text | P3 | W1-25 |
| Learn | No "test out" or skip for experienced players | P2 | W1-06 / W1-13 |
| Learn | Landscape thumb bar cuts tabs and tallies | P3 | W2-01 |
| Meta | Pack hint arrow points down at Close | P2 | W1-20 |
| Meta | Foil badge hidden on phones | P2 | W1-20 |
| Meta | Hover-only `title` tooltips (score, series name) | P2 | W1-29 |
| Meta | Collection tabs hide Wardrobe and Series at 360 | P2 | W2-25 |
| Meta | Pack bag logo clipped at 360 | P2 | W1-20 |
| Meta | Personnel "41 FILES" overflows | P3 | Wave 3 |
| Mat | Dock height change moves the hand under the thumb | P2 | W1-01 |
| Mat | Tablet and desktop "Take the hit" is also the only primary | P1 | W1-02 |
| Mat | Stale IMPACT CERTIFIED strip on tablet too | P2 | W1-04 |
| Mat | ▲ used for HP loss in every preview | P2 | W1-02 |
| Mat | "YOUR REACTION" chip during your own choice | P3 | W1-28 (recheck) |

---

## 8. Decisions for Tommy

1. **Dark mode feel.** Should dark stages and fills read as "night ink-blue" or stay graphite grey? W1-16 brings ink-blue back to active tabs either way. W2-24 waits for this answer.
2. **Field Manual drafts.** Hide the 26 draft entries in the live game until you approve them, or approve them as a batch now?
3. **Where the daily fights live.** Keep Daily, Jobs and Review under DESK, or move the whole Today hub under PLAY? Also: should Quick Start fold into Learn?
4. **The Daily chip on Play.** Should it open the VS poster first, or start the official bout right away with a one-line warning?
5. **Job Board pay.** Job fees of 35–110 Merit look tiny to a Level-30 player. Should fees scale with level? This is an economy question for L3, not a design fix.

**Housekeeping before the next study:** fix the veteran test save (W1-06). Confirm the Field Agent name is not regenerated on load; the name changed in every shot, likely a harness artifact (task #113).

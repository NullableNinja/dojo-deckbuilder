# Accessibility audit, December 2026

The owner's Phase 3 ask: "run an accessibility review on the main screens and fix what it finds". Target: WCAG 2.2 AA,
plus the house rules in AGENTS.md (44px touch targets, both themes co-equal, reduced motion honoured).

## How it was checked

- **axe-core 4.10.3** (`npm run a11y:check`, `scripts/probes/a11y-axe.mjs`): WCAG 2.0/2.1/2.2 A and AA rules over
  Home, Play setup, Story board, Ladder, Today, Collection, Cards, Forge, Learn, Rules, Quick Start, Field Manual and
  Settings, plus the Quick Duel mat at its three steps (face-off, opening scene card, the mat itself with hand, HUD and
  Market) and the Field Agent menu. Each in light and dark, at 390 x 844 (phone, touch) and 1360 x 900 (desktop), with a
  veteran career so every mode is open and reduced motion on. A notice that opens on arrival (for example "Your cards
  were reprinted") is audited, then closed with Escape and the page under it audited too. The run fails on any serious
  or critical violation.
- **By hand, scripted** (`npm run a11y:manual`, `scripts/probes/a11y-manual.mjs`, report only): Tab 40 times through
  every route on desktop and flag any control that looks the same focused and unfocused (outline, ring, border, fill,
  text, pseudo-elements and a ring-carrying wrapper are compared, so a permanent paper shadow does not count as focus); count visible h1s and main landmarks;
  list targets under 44px on a phone; reflow at 320px wide (WCAG 1.4.10); and on Home, open the Field Agent menu with
  Enter, Tab 25 times, Escape, and check focus went in, stayed in, and came back to the trigger.
- **By hand**: keyboard-only Quick Duel on desktop and phone (Start, FIGHT!, the scene card, the hand, the dock);
  200% text (every computed font size doubled at 1280 wide); live regions in the mat source; reduced-motion handling in
  the mat CSS; colour-only signals.

## Result

After the fixes below, axe reports **no violations of any impact** on every route and state, in both themes and both
sizes, except two serious items in the mobile lane's file `app/mat/phone-mat.css` (S-1, S-2), which are handed to the lead. The mat deals a random fighter, scene and hand each run, so it was swept several times; S-2 and A11Y-6/7 only show in some deals. The scripted manual checks
find no invisible focus, no phone target under 44px on the routes, no sideways scroll at 320px, exactly one h1 per
route, and a correct Field Agent menu (focus in, trapped, Escape closes, focus restored). Story is the one route
without a `main` landmark (M-1, Story lane).

## Findings by severity

### Serious

| ID | Where | Finding | Status |
|---|---|---|---|
| A11Y-1 | Home, Bulletin tab (dark) | "Weekly Incident · 1 of 6" pager label was page ink on the manila folder: #f3f1ec on #a68d5a, 2.8:1 (2.1:1 for the count). | **Fixed**: manila ink (`--pf-manila-ink`) on manila, 7.7:1 light, 5.5:1 dark. `app/home/home-folder.css`. |
| A11Y-2 | Rules, chapter index (desktop, light) | The open chapter's number was `--pf-action` on `--pf-surface-dim`, 3.7:1 at 10px. An older, dead rule in the same layer set it to `--pf-brass` (2.0:1). | **Fixed**: `--pf-action-text` (the token made for ember text); the dead rule removed. `app/ui/globals.css`. |
| A11Y-3 | Mat, "Latest filing" label (desktop, light) | `--pf-brass` text on paper, 2.4:1. Set in three places, the winning one `!important`. | **Fixed**: `--pf-brass-text` in all three (6.7:1 light after A11Y-6, 7.0:1 dark). `app/mat/mat.css`. |
| A11Y-4 | Mat, combat cue word (ATTACK, CERTIFIED, damage) | The big cue word used its frame colour as text: brass on paper, 2.6:1 at 22px. | **Fixed**: a `--vfx-text` shade per cue (`--pf-brass-text` for attack, certified, promotion and boost; `--pf-action-text` for damage); a cue with no text shade (block, debuff, the arena-effect accents) prints its word in `--pf-ink`. The frame keeps the bright colour. `app/mat/mat.css`, `app/mat/arena-card-fx.css`. |
| A11Y-5 | Forge home (phone) | The five step chips are one sideways-scrolling row with a hidden scrollbar, and nothing in it can take focus, so a keyboard user cannot scroll it (axe `scrollable-region-focusable`). | **Fixed**: the list takes focus (`tabIndex={0}`, it already has an accessible name) and shows the focus ring. `app/forge/forge-home.tsx`, `card-forge.css`. |
| A11Y-6 | Mat, lane toggle label (desktop, light) | `--pf-brass` on the board recess, 1.8:1 at 7px. Moving it to `--pf-brass-text` left 4.497:1. | **Fixed**: `--pf-brass-text` in both copies of the rule, and the light `--pf-brass-text` token darkened one step, #7a5610 to #76530f (4.7:1 on the recess, 5.1:1 on the dimmest paper; every other use only gains). `app/mat/mat.css`, `app/ui/globals.css`. |
| A11Y-7 | Mat, lane toggle count (desktop, light) | `--pf-board-ink-soft` (#5b6163) on the board recess, 4.3:1 (3.8:1 on the board canvas). | **Fixed**: the light token darkened to #4d5355 (5.3:1 recess, 4.7:1 canvas). Dark unchanged. `app/ui/globals.css`. |
| S-1 | Phone mat HUD (dark) | The HP label "25/25 HP" is `--pf-ink` (#f3f1ec) over `--pf-health-high` (#6db393): 2.2:1 without its halo, 4.4:1 with it (axe counts the text-shadow); needs 4.5:1 at 12px. Right-aligned, so it sits on the green fill at high HP and on the dark track at low HP, and one colour cannot serve both. | **Reported to the lead** (mobile lane owns `app/mat/phone-mat.css`). Fix note: give `.phone-mat .pm-hp strong` its own chip, e.g. `padding: 0 4px; background: var(--pf-surface-raised); border-radius: 2px;`, so the label is ink on surface in both themes whatever the fill. |
| S-2 | Phone mat dock (light) | The damage preview under "Proceed" (`.pm-dock-buttons > button small`, `opacity: .92`) fades on-ember text to #faece1 on #bf4630: 4.4:1 at 12px (4.9:1 without the fade). | **Reported to the lead** (mobile lane, `app/mat/phone-mat.css:299`). Fix note: drop the `opacity: .92`. |

### Moderate

| ID | Where | Finding | Status |
|---|---|---|---|
| M-1 | Story board (`#campaigns/story`) | No `main` landmark: `app/story/story-home.tsx` renders `<main>` only on its receipt branch; the board itself has none, so "skip to main" and landmark navigation miss it. | **Reported to the lead** (Story lane is rebuilding it). Fix note: the board's outer element becomes `<main>`. |
| M-2 | Desktop mat | Several labels are 5-6px (`.impact-readout > span`, `> small`, `> div small` in `app/mat/mat.css`). Not a WCAG failure on its own (zoom scales them), but hard to read at 100%. | Open. Left for the game-mat phase (AGENTS.md); resizing them reflows the impact readout. |
| M-3 | Card faces at 200% text | A card's summary and tagline are clamped to the printed card, so doubled text is clipped on the face. The full text is in the card inspector one press away. | Accepted: the face is a fixed print layout; the inspector carries the text. |

### Minor

| ID | Where | Finding | Status |
|---|---|---|---|
| m-1 | Rules, chapter index | "Shred the record" button (shown once a chapter is certified) is 32px tall (WCAG 2.5.8 needs 24px; the house rule is 44px for touch). Desktop only. | Open, minor. |
| m-2 | Desktop mat | Fighter name buttons (`.fighter-dossier-name`) are 24px tall: meets WCAG 2.5.8, under the 44px house rule, desktop pointer only. | Open, minor. |
| m-3 | Desktop shell at 200% text | The sidebar wordmark "DECKBUILDER" is cut at the sidebar edge. | Reported to the lead (screens lane owns the sidebar). |

### Checked and passing

- **Keyboard play**: Start → FIGHT! → the scene card → the mat is reachable with Enter and Tab alone; each step moves
  focus to its main button; the hand cards, Proceed, the menu, Auto, the log and both HUDs are in the Tab order with
  visible focus. Decision sheets trap focus.
- **Modals**: the Field Agent menu, the Play sheets, the first-match offer and the reprint notice open as modal
  `<dialog>`s; the Field Agent menu traps Tab, closes on Escape and restores focus to its trigger.
- **Semantics**: the shell search is a combobox with a listbox and `aria-activedescendant`; navigation marks the
  current page with `aria-current`; the mat announces through polite live regions (the stage line, the turn, decisions,
  the combat announcer, Auto's announcements, the boss telegraph).
- **Reduced motion**: the mat's animations sit under `@media (prefers-reduced-motion: no-preference)` and the
  in-game Motion setting; card motion checks both. (The mat's `motion-full` class reflects the in-game setting only;
  the system preference is honoured separately in CSS and in `cardMotionDisabled`.)
- **Colour is not the only signal**: health bars carry numbers, card types carry a printed type word and a badge
  shape, the active tab and page carry `aria-current` / `aria-selected` and a shape change.
- **Reflow**: no route scrolls sideways at 320px.

### Card badges and axe

The fighter card's HP badge (`.cf-badge .cf-num`) and the standard face's cost badge (`.sf-badge .sf-num`) are
painted by a CSS mask, which axe cannot see through. They used to be excluded here as measured by hand. Since
A11Y-D30 each number carries the badge's own fill (`background: var(--fill)`) under it: the same pixels, and axe
measures the painted pair, `--pf-type-*-on` on `--pf-type-*` (6.8:1 character dark, 9.4:1 light). Nothing is
excluded from the run.

## Automated guard

- `npm run a11y:check` (after `npm run build`): the axe run above; exits 1 on serious or critical.
- The same run also audits the screens only play reaches (`scripts/probes/a11y-states.mjs`, A11Y-D18): a Story
  case's receipt (won and lost), the arc-complete screen, a finished match's result and the pack ceremony's summary.
  Each opens from a save built with the engine's own seeded players. `--only story-receipt,match-result` picks some.
- `npm run a11y:manual`: the scripted manual checks, report only.
- `tests/ui/a11y-contrast.test.mjs` (fast tier): each fixed pair is re-measured from the token values in
  `app/ui/globals.css` in light and dark, so a later token change that breaks one fails `npm test`.

## Sweep 2: what merged on Dec 18, 04:00–08:00 UTC

This covers #141, #143, #145, #146, #152, #153, #154, #156, #157, #159, #160, #161, #165 and #170, on main at 5ef850ae. #147 and #179–#185 weren't merged yet; they get the same sweep when they land.

- **axe at 360×800 and 1440×900, light and dark:** every route, the three mat states and the Field Agent menu. **No findings of any impact** (`node scripts/probes/a11y-axe.mjs --sizes phone-360,desktop-1440`).
- **Keyboard only, Play → mat → result (360 and 1440, both themes):**
  - Tab reaches Start duel, and Enter starts the match.
  - At each step, focus moves to that step's main control: Fight!, then the scene card's "Got it", then the first decision or the mat.
  - Auto opens and starts from the keyboard, and focus moves into its sheet.
  - On the result, focus lands on its heading ("Auto won it."). It has no ring, as expected for a heading focused by script rather than by Tab.
  - Every Tab stop on the result shows a ring.
- **Reduced motion:** under `prefers-reduced-motion: reduce`, `document.getAnimations()` lists **nothing running**, on the mat (including the HP shine from #146) or on the result.
  - #146's shine is gated by `@media (prefers-reduced-motion: no-preference)` and the in-game Motion setting.
  - #157 (guard first) and #170 (choice glyph tiles) add no animation.

## Sweep 3: #179, #180, #181, #182, #184, #185 (main 6aa77c5d)

- **axe at 360 and 1440, light and dark:** every route, the mat states and the Field Agent menu. No findings (68 audits).
- **Keyboard only, Play → mat → result:** every step reachable, Auto starts from the keyboard, and every result Tab stop shows a ring.
- **Reduced motion:** nothing running on the mat or the result.
- One phone run read focus as the page body just after the scene card closed. Six re-runs always found it on the scene chip (`.pm-location`) or the pending decision, so the reading was mid-transition and isn't a defect.

## Sweep 4: #147, #164, #186 (main b6decd17)

- The probe now also audits the **Pack Counter** (`#collection/packs`, redesigned in #186). It's part of every CI run from here on.
- **axe at 360 and 1440, light and dark:** every route including the Pack Counter and the Story board. No findings (72 audits).
- **Story (#147, #164):** opening an arc ("Auntie Parry · Open") and then "Open the first case", at 360 and 1440 in both themes: axe clean.
  - Every target is 44px or more, except two 44×44 buttons on the phone case screen that measure a fraction under 44 before rounding. That's a hairline, not a finding.
- #183 (fighter ranks) and #194 (Pack Counter part B) weren't merged yet; they get the same sweep when they land.

## Sweep 5: #183 (fighter ranks), main b6decd17+

- The probe now also audits Personnel (`#personnel`), a fighter's Personnel track (`#personnel/<fighter>`) and the Forge fighter workshop (`#forge/fighter`), in PR #211.
- That found an older fault: Personnel folder name tabs were 3.7:1 in dark (manila ink on `--pf-manila-deep`). They now sit on `--pf-manila`: 5.5:1 dark, 7.7:1 light (A11Y-D10).
- #183's face-off and mat changes are covered by the mat states: clean.

## Sweep 6: #194 (the pack opening)

The pack opening was run from the keyboard at 360 and 1440, in both themes:
- axe is clean before and after the card flips, and targets are 44px.
- Focus goes to "Tear open" (a 4px ring on the bag), then to each face-down card in turn.
- Escape closes it and restores focus to "Open for 1 ticket".
- Nothing animates under reduced motion.

## Sweep 7: #196, plus a keyboard-only pass of Learn and Collection (main 2e3e7961)

- **axe at 360 and 1440, both themes:** every route. No findings.
- **Keyboard only, Tab until focus wraps**, on Learn, the Fundamentals, Kata practice, Quick Start, Rules, the Field Manual and every Collection tab (Packs, Supply, Record, Unlocks, Cards, Wardrobe), at 360 and 1440 in both themes. That's 48 page passes, checking for a visible focus change, focus on hidden or off-screen elements, and focus traps.
  - 44 passes were clean.
  - The other 4 were the same fault: in Collection → Cards, the binder's uncollected cards showed no focus ring, because the dashed "not collected" outline replaced it. Fixed (A11Y-D15); the re-run is clean.
- **#162 (the Ladder pre-run and run view):** axe at 360 and 1440 in both themes is clean. A keyboard-only Tab pass of `#ladder` (60–62 stops) shows a visible focus change at every stop, with nothing hidden or off-screen.
- **#207 (the result's step bar and next reward):** a keyboard-only match played to its end with Auto, at 360 and 1440 in both themes. axe is clean on the finished result, every Tab stop shows a ring, and nothing animates under reduced motion. The new "+N" tag animation sits inside `@media (prefers-reduced-motion: no-preference)` and the Motion setting.

## Sweep 8: the screens only play reaches (main 29f35441)

**The gap.** #236 shipped Story's docked "Back to the chapters" as ink on the ink dock in light mode (1.03:1). The
probe walked only routes and a few mat states, and the case receipt is a state reached by finishing a chapter, so CI
passed. #257 fixed the button.

**The fix.** The probe now opens five played states, each from a seeded save:
- `story-receipt`, `story-receipt-lost`: a one-chapter arc (arc-006) played to a win or a loss by the engine's own
  autoplayer, stored unfiled, so the Story page files it and shows the receipt.
- `story-arc-complete`: the won receipt's "Arc complete".
- `match-result`: a Quick Duel won by the engine's bot, queued as a finished save.
- `pack-summary`: a pack opened and revealed at the Pack Counter.

**The proof.**
- On the build just before #257 (59565d59), the probe fails 4 times: `story-receipt` and `story-receipt-lost`, light
  mode, at 360 and at 1440, each on `.saga-ghost` at 1.03:1. Dark passes, as it did in the incident.
- On main (29f35441), all 20 audits of the five states are clean (360 and 1440, light and dark).
- CI now runs the probe at 360×800 and 1440×900 (was 390×844 and 1360×900): the smallest and widest definition-of-done
  sizes, with the same number of audits. On main, all 104 audits (every route, the mat's three steps, the Field Agent
  menu and the five played states, in both themes) are clean.

## Sweep 9: #239, the shared fighter picker (main b54421d4)

The chip and its sheet on Fundamentals, the Job Board, the Quarterly Review and the friend Duel, at 360 and 1440, light
and dark. Scripted keyboard pass, plus axe with the sheet closed and open.
- **Passed on all four pages (16 runs):**
  - axe is clean with the sheet open; the chip is 58px tall with a 3px ring.
  - Enter opens the sheet on the chosen fighter (`aria-selected`).
  - Left and Right step through the tiles, Up and Down move by a row, Home and End jump, and typing "sa" goes to Sensei Ducktape.
  - Tab stays inside the sheet (option, Done, ✕, search).
  - A search with no match says "No fighters match that search." once; a hit says "22 fighters shown."
  - Down from the search box goes into the list, and Escape returns focus to the chip.
  - Enter picks and closes, and the chip shows the new name with focus back on it. No target is under 44px.
- **Found on the way (not #239's):**
  - The Fundamentals folder tabs' hint was `--pf-muted` on manila at widths over 600px: 3.9:1 in light, 1.4:1 in dark. Fixed (A11Y-D19).
  - Fixed (A11Y-K1): at 390×844 the Duel's "Player 2" name field rested under the sticky Start dock, which axe counted as an obscured target. The cause was a painted collar that let taps through to it; the dock now pads its collar, and every pinned dock's collar takes taps (scripts/check/pinned-docks.mjs).


## Sweep 10: more played states (Story mid-board, Ladder run end)

The probe's played states (A11Y-D18) gain three more, from the lead's list:
- `story-board`: the probe's Story chapter cut to half its actions, so the run is still on the board.
- `ladder-run-passed`, `ladder-run-out`: a Corporate Ladder run played on the engine's default standing orders
  (`engine/ladder/orders.mjs`) to a pass, or lost at its first bout until no Spare Uniform is left, so `#ladder` opens
  on the run's report.

**Found:** at 1440, both themes and both Ladder ends, the Petty Cash chip was a plain span with an `aria-label` over
`aria-hidden` parts, so a screen reader announced nothing for it (axe aria-prohibited-attr, serious). Fixed (A11Y-D20).
After the fix, all eight played states are clean at 360 and 1440 in light and dark.

## Sweep 11: names screen readers drop (app-wide)

A label on an element whose role cannot carry one is dropped: an `aria-label` on a plain span, div, p, b or i with no
role. The Ladder's Petty Cash chip (A11Y-D20) was one; the lead asked for the rest. A TypeScript AST scan of every
`app/**/*.tsx` found 30 more in 13 files. All are fixed (A11Y-D21), and `tests/ui/aria-label-roles.test.mjs` runs the
same scan and fails on a new one.
- Silent before: a locked Ladder Pay Grade ("Grade 3, …: Locked until Grade 2 is cleared."), and the Story strip's
  loaned fighter ("Story loan: Coupon Carl").
- Read wrongly before: the personnel ●● intensity and the kata ★ difficulty were read as glyphs; "×2" stake, the
  Incident Report's "R3", the Gold Star compare and the run HP lost their words.
- Containers named for their contents (active filters, the wallets, the mat's action extras, stats and combat zones)
  now carry `role="group"`, so their names are read.
- Labels that only repeated visible text are dropped. The mat's HP bar (a progressbar with no name) gets the fighter's name.

## Sweep 12: mid-flow states (Daily Bout result, Quarterly Review coaching call)

Two more played states, from the lead's list:
- `daily-result`: today's Daily Bout (`app/today/daily-launch.ts`: its challenge seed, table and starting position),
  played to its end by the engine's bot and queued as a finished save, so `#play` opens on the Daily Bout result.
  Building it showed why #300 was needed: before #300 the launch guard expected another seed and dropped the event,
  so the bout opened as a plain Quick Duel. The played-states test now checks the saved bout is still a daily one.
- `review-coaching-call`: "Start the review" on `#review`, stopping at the first coaching call in the bout reel (keep
  the plan, change it, or take over). Taking over can also raise the browser's own `window.confirm` when another
  match is saved; that native dialog is outside the page, so axe cannot audit it.

Both are clean at 360 and 1440 in light and dark. Still to come, once their PRs land: the Field Manual entries (#313)
and the kept-aside save notice (#301).

## Sweep 13: the integrated main, keyboard and label in name (main 9d1643ed, after the December batches)

A keyboard pass over every route in `A11Y_ROUTES` at 390x844 and 1440x900, in light and dark (84 views). It records
each Tab stop, whether it shows a focus ring, and whether its accessible name holds its visible label. A live-mat pass
plays seeded bouts on the phone and desk mats and checks the same for the hand, the Location, the clash and the combo
chip. Fixed here:
- The Field Agent badge (every page) said "Your Field Agent ID card. Rolling Copier, Clearance Level 30…" for a badge
  that shows "ROLLING COPIER CL 30 SAVED HERE". It now leads with what it shows, and its three lines are separate
  words in its text (axe read "TortoiseCL 30Saved"): axe is clean on it at 390 and 1440 (A11Y-D35).
- A locked Story cover said "locked" before the title it shows. The title comes first now (A11Y-D35).
- On the mat, focus fell to `<body>` whenever its control left: a card played, a decision sheet answered, "Put these
  in order" done. It now goes back to the control a sheet opened over; after a play on your turn, to the next card in
  the hand; otherwise to the mat's turn heading (A11Y-D36).
- Earlier in this PR: Tab stays inside the mat's Auto sheets, the desk mat opens with a "Skip to mat menu" link (A11Y-D32),
  and Boss Blitz's Cases and Preview tabs have a main landmark on a phone (A11Y-D33).

Checked and passing, not changed:
- Hand cards, the Location, clash cards, the clash result and the combo chip: each name holds the card or place name
  it shows. axe's experimental `label-content-name-mismatch` compares all of a composite control's text (type ribbon,
  Focus chip, rule text), which WCAG 2.5.3 does not ask for.
- The three search boxes the pass flagged with no ring (Personnel, the Field Manual, the rules) draw it on the
  wrapping `.search-box:focus-within`, 3px in `--pf-focus`.
- The Card Library's and Collection's card tiles (`.sp-tile`, "Open Priority Stamp…") and the Ladder's field picks
  ("Auntie Parry: 2 ATK…") hold the card or fighter name they show; the mismatch is axe's whole-text comparison. The
  phone Play page's Cards row ("Cards: My Collection (earns Merit). Change in Settings") holds its label too: axe reads
  its two spans run together ("CardsMy Collection"), as it read the badge's before the spaces this PR put between them.

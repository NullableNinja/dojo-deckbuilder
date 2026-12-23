# The live mat with the phone held sideways: hand and sheets, two options

Design note for audit findings #4 (cramped sideways hand, Hand list out of thumb reach) and #5 (sideways sheets and
the mat menu hide options below the fold). It is not a PR. Nothing here changes app code. The options are CSS
prototypes, injected at capture time over a build of `origin/main` @ 6d5aeeb84.

## How the shots were taken

- Built `main` with `npx vite build --outDir <scratch>` and served it on a random port (`serveDist`). Each shot is a
  Playwright context set up as `npm run shots` sets one up (`shotContext`: seeded randomness, frozen clock, reduced
  motion, Level 30 save, touch, scale 2).
- Each state is a seeded Quick Duel position (`engine/positions.mjs`, launched like `tests/fixtures/mat-lock-positions.mjs`),
  moved on to Yell (the attack window). The hand of 5 is Basic Jab, Wild Swing, Breathing Drill, Footwork Drill and Cover Up.
  The hand of 8 adds Basic Shin Kick, Basic Body Kick and High Guard.
- States: `hand-5`, `hand-8` (idle), `stand-8` (Wild Swing standing), `choice-8` (Wild Swing's "Declare the zone"
  sheet, after its +1 Focus / +1 Power choice), `menu-5` (the mat menu) and `read-5` (the card detail sheet, opened
  from Read). Sizes 844x390 and 915x412, light and dark: 24 shots in each of `before/`, `option-a/` and `option-b/`.
- `measurements.json` beside each set has every hand card's box and its tap area. Tap area is the area where
  `elementFromPoint` lands on that card, counted every 2px, as `scripts/check/idle-hand.mjs` counts it.
  `measurements-667-740-932.json` has the same data for hands of 5 and 8 at 667x375, 740x360 and 932x430 (numbers only).
- `script/`: `mat-states.mjs` (opens each state), `capture.mjs` (`node capture.mjs <before|option-a|option-b> OUT`),
  `option-a.css` and `option-b.css` (the prototypes). The prototypes use the lead's query,
  `(max-width: 1099px) and (max-height: 500px) and (orientation: landscape)`. They never touch `tablet-mat.css` or
  any layout at 1000px or wider (Mat-2's lane). Note: main's sideways mat rules use
  `(orientation: landscape) and (max-height: 520px)`. The real change should add `max-width: 1099px` to the new rules
  so they cannot reach the tablet.

## What main does today (before/)

| | 844x390 | 915x412 | 740x360 | 667x375 |
| --- | --- | --- | --- | --- |
| 5 cards: upright width, smallest tap area behind | 110px, 2560px² | 120px, 3252px² | 95px, 2032px² | 72px, **1680px²** |
| 8 cards | 72px (50x71 behind), **1752px²** | 72px, 2000px² | 72px, **1360px²** | 72px, **820px²** |
| 8 cards, one standing | 82px, **1784px²** | 92px, 2236px² | | |

Bold is under the 1936px² (44px square) bar. In the 8-card hand, the cards behind are 50x71px.

- The hand gets a 246px column between the field (405px) and the action column (193px). The cards fit that column's
  width, so with 8 cards they fall to the 72px floor (LIH-B2).
- Hand list sits at the top of the hand column (y 46–92), the hardest place for a thumb to reach sideways.
- Mat menu: **Back to the fight starts at y 373 of 390** (y 387 of 375 at 667), and Leave the mat is fully off
  screen. The player has to scroll the sheet to get back to the fight.
- Card detail sheet: Close and Previous / Next sit at the top (Close at y 31; at 667, y 9). The Rules panel starts
  at y 339 of 390, and at y 629 at 667x375, two screens down.
- Zone sheet: it fits, at 84% of the height. Let Auto play is bottom-left. Card-pick sheets (`has-cards`, 4:3 art)
  and long ability prompts are taller and scroll inside the same box.

## Option A: a wider side hand, with side sheets

**Layout.** The three columns stay, but the widths change. The field goes from 48% to 40%, the action column slims
from 193px to 164px, and the hand column takes the rest: 246 → 342px at 844, 385px at 915. `fitHand` is unchanged.
It re-measures the wider fan and fits bigger cards. Hand list leaves the hand's top row for the action column's foot,
just above the answers. The hand then drops its 76px Hand list row (`padding-top` 76 → 34).
Every sheet becomes a right-hand panel, the full height of the screen and 60vw wide (max 560px). Its body scrolls,
and its answers sit in a foot that never scrolls away. The field stays visible at the left under a lighter scrim, so
the player can see who stands where while choosing a zone. The card detail sheet keeps the card in a full-height
left column. Previous, Next and Close become the foot of its details column.

**Thumb reach and targets.** Answers, Hand list, Back to the fight, Close and Next are all in the bottom-right
quadrant, under the right thumb. Zone rows are full-width and 64px tall. Measured:

| | 844x390 | 915x412 | 740x360 | 667x375 |
| --- | --- | --- | --- | --- |
| 5 cards | 128px, 5796px² | 128px, 5796px² | 126px, 3416px² | 105px, 2544px² |
| 8 cards | **122px** (85x120 behind), 3320px² | 128px, 4240px² | 98px, 2088px² | 72px, **1624px²** |
| 8 cards, one standing | 112px, 4116px² | 122px, 5360px² | | |

Sheets at 844: Back to the fight is at 558,332–380 and Leave at 358,332–380. Close is at 785,333. Let Auto play is
pinned at y 336. Nothing needs a scroll to reach an answer.

**What moves.** Column widths. Hand list moves into the action column's foot. While a card stands, the pager and
Read / To hand rows already fill that foot, so Hand list hides (the pager covers browsing). Sheet placement and the
foot bars move too.
**What doesn't move.** The field's contents, the top bar, the action column's order, the spotlight's geometry and
`hand-fit.ts`, the stand branch (LIH-7), every dialog's DOM, focus trap and Escape. All engine and play-setup
contracts stay as they are.

**Files.** `app/mat/phone-mat.css` (the sideways block: `.phone-mat` and `.pm-side` columns, hand `padding-top`,
the menu's landscape rules). `app/mat/phone-mat.tsx` (render Hand list in the dock's foot sideways: a DOM move, so
tab order follows what the player sees). `app/mat/choice-dialog.css`, with `combo-offer-sheet.css` following it.
`app/cards/card-inspector.css` (its existing landscape block). It is shared with the Card Library, so either scope
the change to the mat or shoot `cards` too. `phone-stand.css` needs no change. Checks: `scripts/check/idle-hand.mjs`
passes as written (`underDock` still measures `.pm-dock`). `idle-hand-floors.json`'s 740x360 floors can be raised (the
8-card hand there goes from 1360 to 2088px² here), never lowered. Then update LIH-B1/B2 in `docs/decisions/landscape-idle-hand.md`.

**Risks.**
- Field width 405 → 338px (267px at 667). Long fighter names truncate ("Sentry …"), and the sprites and arena get
  narrower. HUD strips need a check with long names and with Free-for-All seats.
- At 667x375, 8 cards stay at 72px / 1624px². That is better than today's 820px², but still under the bar. The
  field share there might need to drop to ~36%.
- battle-perf: the card width changes only when the column changes (rotation or resize), never on a tap. The
  sideways stand still refits by height (existing behaviour), now 122 → 112px at 844 (today 72 → 82). Run
  `battle-perf-compare` on the phone profile held sideways.
- The lighter scrim must keep the panel's edge and focus ring clear in both themes. The panel's entrance must be
  static under reduced motion.

**Size.** About 2 days: ~120 lines of CSS, one small TSX move, floors, and shots of `play` and `cards` at all six
sizes in both themes.

## Option B: the hand over a thumb bar, with bottom two-column sheets

**Layout.** The field column stays exactly as it is. The action column folds away. Its coach line becomes a slim
strip across the top of the side, and its answers become a 60px bar along the side's foot, with the primary at the
right end and Hand list at the left. The hand takes the side's full width between them: 246 → 439px at 844, 476px at
915. While a card stands, the stood card sits at the hand's left end, beside the fan instead of above it. Sheets rise
from the bottom and stop under the top bar, in two columns: what is asked on the left, the answers on the right.
A pinned bar along the foot holds the quiet answers (Leave / Back to the fight, Let Auto play). In the card detail
sheet, Previous / Next / Close become a full-width bottom bar.

**Thumb reach and targets.** The primary answer is bottom-right, Hand list and Leave bottom-left: one per thumb.
The zone tiles are 3 × ~210x142px. Measured:

| | 844x390 | 915x412 | 740x360 | 667x375 |
| --- | --- | --- | --- | --- |
| 5 cards | 117px, 4788px² | 133px, 6240px² | 96px, 3196px² | 107px, 3744px² |
| 8 cards | **117px** (82x115 behind), 5188px² | 133px, 6424px² | 96px, 3808px² | 107px, 3272px² |
| 8 cards, one standing | 72px, **1828px²** | 72 or 117px (varies run to run) | | |

Idle, B is the strongest everywhere, including 8 cards at 667. Standing, it fails as prototyped.

**What moves.** The action column (its coach strip, its answer bar and its contents: chips, lineup, Auto's Take over
bar), the stand's position, and every sheet.
**What doesn't move.** The field column, the top bar, the spotlight geometry, the dialogs' DOM and focus behaviour.

**Files.** `phone-mat.css` and `phone-mat.tsx`: split the dock into a strip and a bar in the DOM. The prototype's
`display: contents` on the `<footer>` drops its landmark role and lets `order` part visual order from tab order.
`phone-stand.css` for the stand beside the fan. Also `app/mat/hand-fit.ts` and `phone-hand-fan.tsx`: sideways, the
stand must keep the idle width. Today it refits by height from a measurement taken mid-render, which gave 72px in one
run and 117px in another at 915. That changes the stand branch pinned by LIH-7's digest, so it needs the lead's
sign-off. Then the auto-battle sideways rules in `phone-mat.css`, plus `choice-dialog.css`, `card-inspector.css` (its
two columns must hold at 667 too: the prototype's Rules panel still starts at y 567 there) and the menu rules.
Checks: `idle-hand.mjs`'s `underDock` has to measure the answer bar, and `mat-stand.mjs` must pass with the new stand.

**Risks.**
- The stand interaction is the main one. Above the fan, the stood card squeezed the fan to 72px with cards at
  516px². Beside the fan, it holds the bar only once `hand-fit` stops refitting while a card stands, and that is a
  battle-perf-sensitive path (LIH-13, `speed-battle.md`).
- The coach line drops to one line (M1 had given it the whole column). Team-mode lineups and Equipment chips lose
  their column and need a home in the strip or bar.
- More moving parts in DOM order and landmarks. Accessibility needs re-verifying (landmarks, tab order, the tour's
  `dock-*` hooks).

**Size.** About 4–6 days: the DOM split, a stand redesign with a `hand-fit` change, the Auto bar, lineup and chips,
check updates, battle-perf runs and shots.

## Recommendation

**Take Option A.** It solves #4 and #5 together with CSS and one small DOM move. It leaves `hand-fit.ts` and the
pinned stand branch alone, and at 844 and 915 it clears the 44px-square bar with room to spare in every state
measured, standing included. At 844x390 an 8-card hand goes from 72px cards (50x71 behind, 1752px²) to 122px
(85x120 behind, 3320px²). No sheet needs a scroll to reach its answers.

Its weak spot is 667x375 with 8 cards (72px / 1624px²). Handle that inside A with a narrower field share at that
width, rather than switching to B.

Keep B's idea in reserve. A hand that spans the side above a thumb bar gives the most even hand at every size. It
is worth revisiting if the stand gets its own redesign later (the "Note for the stand branch" in
`landscape-idle-hand.md`).

The two sheet treatments can be separated from the two layouts. If the lead prefers B's bigger side-by-side zone
tiles, they can go with A's layout.

Light and dark were shot together for every state. Both prototypes use only tokens from `app/ui/globals.css`
(ember for actions, ink panels, the danger red for Leave). Neither uses green.

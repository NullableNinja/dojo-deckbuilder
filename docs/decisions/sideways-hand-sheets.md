# The live mat with the phone held sideways: a wider hand, Hand list under the thumb, side sheets

The lead approved Option A of the design note on audit findings #4 and #5 (the cramped sideways hand, Hand list out of
thumb reach; sideways sheets and the mat menu that hide their answers below the fold), with two tweaks. This records
what shipped and what it measured. Shots, diffs and the measurements are on the `shots/l15-missing` branch, under
`mat-feel/sideways-hand-sheets/`.

## The problem, as main measured it

Seeded Quick Duel positions on the phone mat, in Yell (`tests/fixtures/sideways-hands.mjs`). Tap area is the area where
`elementFromPoint` lands on a card, counted every 2px, as `scripts/check/idle-hand.mjs` counts it. The bar is 1936px²
(a 44px square). Main at 53fb4e9e5:

| | 667x375 | 844x390 | 915x412 | 932x430 |
| --- | --- | --- | --- | --- |
| 5 cards: card width, smallest tap area | 72px, **1680px²** | 110px, 2560px² | 120px, 3252px² | 124px, 3124px² |
| 8 cards | 72px, **820px²** | 72px, **1752px²** | 72px, 2000px² | 96px, 2220px² |
| 8 cards, one standing | 72px, **768px²** | **1784**–2012px² | 2236–2484px² | 2524–2736px² |

- The hand had a 246px column at 844 between the field (48%) and a 193px action column, so 8 cards fell to the 72px floor.
- Hand list sat at the top of the hand column (y 46–92), the hardest place for a thumb to reach sideways.
- Mat menu: Back to the fight started at y 373 of 390 (y 387 of 375 at 667), and Leave the mat was wholly off the screen.
- Card detail: Previous, Next and Close sat at the top (y 29–77 at 844; y 9–53 at 667).
- At 667 both fighter names were cut with an ellipsis.

## Decisions

| ID | Decision | Why |
| --- | --- | --- |
| SHS-1 | Scope: phones held sideways only, `(orientation: landscape) and (max-height: 520px) and (max-width: 1099px)`, written once in `app/mat/sideways-phone.ts` and in the three stylesheets. The width cap keeps every tablet out, either way up. | Main's sideways mat rules have no width cap. Mat-2 owns the tablet layout (`tablet-mat.css`), and this PR does not touch it. |
| SHS-2 | Three columns stay. The field goes from 48% to 40% of the width, the action column slims to 164px, and the hand column takes the rest (246 → 342px at 844, 385px at 915). `fitHand` is unchanged: it re-measures the wider fan and fits bigger cards. | Option A as approved. It leaves `app/mat/hand-fit.ts` and the stand branch pinned by LIH-7 alone. |
| SHS-3 | Tweak 1: up to 699px wide (667x375), the field gets 34% (`minmax(300px, 66%)` for the side). | At 40%, 8 cards at 667 kept 1624px²; at 36%, 1876px². At 34% the smallest is 2084px². |
| SHS-4 | Hand list moves to the foot of the action column, just above the answers, under the right thumb. It is a DOM move (`PhoneDock` renders it, `PhoneHandFan` does not), so tab order follows what the player sees. While a card stands it hides: the stood card's pager browses the hand. While Auto plays, the dock is Auto's bar, so Hand list stays in the hand's top row. | Thumb reach. The hand keeps a top row only while something lives in it (the lock tab, or Hand list under Auto): otherwise its `padding-top` drops from 76px to the piles' 34px. |
| SHS-5 | Tweak 2, as the UX desk ruled on the PR: a fighter's name has the strip's whole first row, in both strips. Its effect chips (Tempo and the rest) wrap to a line of their own under it, and Focus moves down beside HP, showing its glyph and number only (the rule upright phones under 400px already use). The name takes as many lines as it needs, up to three (`max-height: 3lh`), with no ellipsis and no word broken inside its letters; a line may end after a printed hyphen. The full name stays the line's title and the strip's label. | The first build gave the name two lines beside the Tempo chip: about 49px at 667, so "Coupon Carl, Black Belt in Fine Print" read "Coupon / Carl," and even "Sensei Ducktape" was cut. `line-clamp` draws an ellipsis, and a tap-to-card affordance was dropped in favour of showing the whole name. |
| SHS-6 | Every sheet of the mat is a right-hand panel, the full height of the screen, 60vw wide (max 560px): the choice and zone sheets (and the Combo offer, which shares them) and the mat menu. The field stays in view at the left under a lighter scrim (`--pf-scrim` at 70%). The panel scrolls if it must; its answers sit in a sticky foot. Zones are full-width rows, 64px tall. The menu's grid is two columns; Back to the fight is the right of the foot, Leave the mat beside it. | Nothing needs a scroll to reach an answer, and the field (who stands where, HP) stays visible while choosing. |
| SHS-7 | The card detail opened from the mat (`host="mat"`, `data-host` on its backdrop) takes the whole screen: the card in a full-height left column, the details scrolling on the right, and Previous, Next and Close in a foot bar under them. The Card Library and every other host keep their layout. | The design note's prototype. Library shots, full page and first screen, are 0 different. The card's height cap (`94vh − 150px`) is lifted there: capped, the face ran about 23px past its box at 844 and wider, and the star row (Use the star…) grazed its foot. Now the row sits the stage's 11px below the card at every size, in both themes. |
| SHS-8 | `scripts/check/sideways-mat.mjs`, run by `npm run shell:check` (mat part), at 667x375, 844x390 and 915x412. The layout is measured in light only: every card of hands of 5 and 8 keeps 1936px², with each card brought upright in turn and with the first card and the zone card standing (by idle-hand's and mat-stand's own in-page measures), and Hand list sits in the dock, above the primary, in the lower right quarter. In light and dark: the mat menu and the zone sheet open as full-height right-hand panels, Back to the fight and Leave the mat are wholly on screen, no zone answer is below its fold, the card detail's Previous, Next and Close are on screen in the lower half with its star row at least 8px clear of the card, and every Character's name, longest first (found from the card data), shows whole in both strips, breaks no word inside its letters, meets neither portrait, HP, Focus nor Stats, and leaves the strip fitting. It runs in about 145s (it was about 290s in both themes, with a 10s wait per page for an intro these positions never show). `tests/mat/sideways-hand-sheets.test.mjs` pins the query (no tablet), that the new rules live only inside it, the card detail's mat scope and the name rules. | On main the probe fails at every size; on the PR's first head it failed on the names at 667 and the star row at 844 and 915. |

## Measured on the branch

| | 667x375 | 844x390 | 915x412 | 932x430 |
| --- | --- | --- | --- | --- |
| 5 cards | 124px, 3368px² | 128px, 5796px² | 128px, 5796px² | 140px, 6900px² |
| 8 cards | 97px, 2084px² | 122px, 3320px² | 128px, 4240px² | 140px, 4364px² |
| 8 cards, one standing | 2556–2684px² | 4116px² | 5360–5500px² | 5632px² |
| Back to the fight / Leave the mat (y) | 317–365 / 317–365 | 332–380 / 332–380 | 354–402 / 354–402 | 372–420 / 372–420 |
| Card detail foot: Close (y) | 319–367 | 333–381 | 355–403 | 373–421 |
| Zone sheet | 400x375 at x 267, no scroll | 506x390 at x 338 | 549x412 at x 366 | 559x430 at x 373 |

- A standing hand's width differs a little from run to run (the stand branch refits by height mid-render, LIH-7, left
  alone here), so standing rows give the range over two runs; every run measured is over the bar on the branch.
- Every name of the 41 Characters shows whole in both strips at 667, 844 and 915: within three lines at 667 (the longest,
  "Coupon Carl, Black Belt in Fine Print", takes three), on one or two lines wider. Boss names run longer (up to 50
  characters) and stop at three lines; the full name stays in the strip's title and label.
- The card detail's star row sits 11px below the card at 667, 844, 915 and 932, light and dark (main: it overlapped the
  card's foot by 12–13px from 844 up).
- Tablets (1180x820, 820x1180, hands of 5 and 8, light and dark) and the standard routes (`play`, `home`, `cards`,
  `#ladder`, both saves, six sizes, full page) are 0 different.

## Kept in reserve: Option B

Option B put the hand across the whole side above a thumb bar (the action column folded into a coach strip and a 60px
answer bar) with two-column bottom sheets. Idle, it measured the most even hand at every size, including 8 cards at 667.
Standing, it broke: the stood card had to sit beside the fan, and the sideways stand refits the cards by height from a
measurement taken mid-render (72px in one run and 117px in the next at 915), so 8 cards with one standing kept 1828px².
Fixing that means changing `app/mat/hand-fit.ts` and the stand branch pinned by LIH-7, which this work was not to touch.
It is worth revisiting if the stand gets its own redesign ("Note for the stand branch" in `landscape-idle-hand.md`).

## Not changed

The engine, canonical JSON and the `app/play/play-setup.tsx` contracts; `hand-fit.ts` and the LIH-7 stand branch;
`tablet-mat.css`; every dialog's focus trap and Escape. Other mat sheets (Hand list's own sheet, Stats, the loadout,
the fight log) keep their bottom-sheet layout.
# Sideways hand and sheets (Option A): proof shots

Proof for #589 on `improve/sideways-hand-sheets` (decision: `docs/decisions/sideways-hand-sheets.md`). Each side was
built with `npx vite build --outDir <scratch>`.

- `before/sideways/`, `after/sideways/`, `diff/` and `after/library-detail/` were re-shot for the follow-up (the UX
  desk's ruling: whole fighter names, the star row clear of the card): main at 37b4d7dd3 against the branch at
  dc543aa72.
- `after/play/` and `after/tablets/` are from the first round: main at 53fb4e9e5 against the branch at e9805864a.
  The follow-up changes only rules inside the sideways phone query, which no tablet and no upright phone takes
  (`tests/mat/sideways-hand-sheets.test.mjs`).

## What is here

- `after/sideways/` and `before/sideways/`: the live mat held sideways in six states, at 667x375, 844x390, 915x412
  and 932x430, light and dark (48 each). States: `hand-5` and `hand-8` (idle, in Yell), `stand-8` (Wild Swing
  standing), `choice-8` (Wild Swing's zone sheet), `menu-5` (the mat menu) and `read-5` (the card detail, opened by
  Read). `measurements.json` beside each set has every hand card's box and tap area, the sheet, the menu's two ways
  out, the card detail's foot and each fighter name's lines.
- `diff/`: the 48 sideways diff images (changed pixels in red). All differ, as intended.
- `after/play/`: the standard `play` route at all six sizes, both saves, both themes, full page (0 different from main).
- `after/tablets/`: the mat at 1180x820 and 820x1180, hands of 5 and 8, light and dark, full page (0 different).
- `after/library-detail/`: the Card Library with a card opened, all six sizes, both themes, first screen
  (0 different, re-shot on the follow-up; the first round's full-page run was 0 different too).
- `compare.txt`: every `npm run shots:compare` result. `battle-perf-ab.txt`: the interleaved battle-perf A/B.
- `script/`: `capture.mjs` and `mat-states.mjs` (the design note's capture, with the prototype injection removed),
  `tablets.mjs` (the tablet shots through the harness's own `shoot()`), `names.mjs` (every Character name in the
  sideways strip), `star-gap.mjs` (the card detail's card-to-star gap) and `summary.mjs` (the table below from
  `measurements.json`).

How the sideways shots were taken: `SIDEWAYS_DIST=<built site> node script/capture.mjs <out>`. Each is a Playwright
context set up as `npm run shots` sets one up (seeded randomness, frozen clock, reduced motion, Level 30 save, touch,
scale 2), on the seeded positions of `tests/fixtures/sideways-hands.mjs`.

## Measured (light; dark is the same layout)

Smallest tap area of any hand card (counted every 2px, as `scripts/check/idle-hand.mjs` counts it), and the card width:

| | 667x375 | 844x390 | 915x412 | 932x430 |
| --- | --- | --- | --- | --- |
| 5 cards, main → branch | 72px 1680 → 124px 3368px² | 110px 2560 → 128px 5796px² | 120px 3252 → 128px 5796px² | 124px 3124 → 140px 6900px² |
| 8 cards | 72px 820 → 97px 2084px² | 72px 1752 → 122px 3320px² | 72px 2000 → 128px 4240px² | 96px 2220 → 140px 4364px² |
| 8 cards, one standing | 768 → 2684px² | 1784 → 4116px² | 2236 → 5500px² | 2736 → 5632px² |

Sheets (y ranges, CSS px):

| | 667x375 | 844x390 | 915x412 | 932x430 |
| --- | --- | --- | --- | --- |
| Menu: Back to the fight, main → branch | 387–435 → 317–365 | 373–421 → 332–380 | 375–423 → 354–402 | 376–424 → 372–420 |
| Menu: Leave the mat | 443–491 → 317–365 | 429–477 → 332–380 | 431–479 → 354–402 | 432–480 → 372–420 |
| Card detail: Close | 9–53 → 319–367 | 31–75 → 333–381 | 31–75 → 355–403 | 31–75 → 373–421 |
| Zone sheet | centred, fits → right panel, fits | same | same | same |

A standing hand's width can differ a little from run to run (the stand branch refits by height mid-render, LIH-7, left
alone here), so its numbers move between runs; every run measured is over the bar.

Fighter names (both strips; `scripts/check/sideways-mat.mjs` puts every Character's name, longest first, in each):
the name has the strip's whole first row and its effect chips (Tempo) wrap under it. Every name shows whole, within
three lines at 667 (the longest, "Coupon Carl, Black Belt in Fine Print", takes three) and one or two wider, with no
word broken inside its letters and nothing met in the strip. `names.txt` has the line counts per size.

Card detail: the star row (Use the star…) sits 11px below the card at 667, 844, 915 and 932, light and dark
(`script/star-gap.mjs`); on main it overlapped the card's foot by 12–13px from 844 up.

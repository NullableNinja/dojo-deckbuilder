# Quarterly Review coaching fan (lane L15, proposal 12)

Branch `improve/quarterly-coaching-fan`. Built site, seeded (20261218), clock frozen 2026-12-14T15:00:00Z, reduced
motion, Level 30 save unless noted; six sizes, light and dark.

- `after/page/`: `npm run shots -- --routes review --save both --full-page` (the review page and its notched meter).
- `after/pause/`: `npm run shots -- --routes review --click .qr-start --click .bout-reel__skip --wait-for .qr-call`
  (the fan open at round 3, first screen).
- `after/probe/`: `probe/qr-coaching-probe.mjs`: `qr-call-r3` the first break; `qr-call-last` the last break reached
  keeping the plan (round 7, 20 damage: the 20 notch reached); `qr-filed` the page full-page after that attempt is filed
  (best 25: 20 reached, 40 next).
- `diff/`: shots:compare diff images (changed pixels in red) for the same-size shots.
- `compare.txt`: `npm run -s shots:compare` output for page, pause and probe.
- `row-diff.txt`: for full-page shots whose height changed (+20 CSS px, the meter's notch labels), the rows that match
  from the top and from the bottom: one changed band at the scorecard, identical above and below.

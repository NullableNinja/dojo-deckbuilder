# Acquisition Desk: Escape in a card's inspector, and the Market tile's foot

Branch `improve/desk-inspector-foot` @ 54ed3e801, on top of #563 (`fix/desk-names-magnifier` @ 26757226e). Base for
every comparison: a build of 26757226e, so the diffs show only this feature. Decision note:
`docs/decisions/desk-inspector-foot.md`.

## 1. Escape in a Market card's inspector (accessibility bug, on main)

Before: on the table desk, Escape in the card inspector (opened from a Market card's magnifier) closed the whole
Acquisition Desk too, and focus landed on "Got it. Back to the mat". Cause: the desk and the inspector each had their own
`window` keydown listener and both closed on any Escape. The phone desk (a native `<dialog>`) never had the bug.

After: `app/shell/escape-layers.ts`. A dialog opens an escape layer when it opens; one listener hands each Escape to the
layer opened last, and to it alone. Escape closes the inspector, the desk stays open, and focus is back on that card's
Inspect button. The next Escape closes the desk as before.

`script/nested-probe.mjs` (table desk 1180x820, phone desk 390x844):

```
base   table {"first":{"inspector":false,"desk":false,"focused":"Got it. Back to the mat →"}, ...}
base   phone {"first":{"inspector":false,"desk":true,"focused":"Read Form 27-B"},"second":{"desk":false}}
branch table {"first":{"inspector":false,"desk":true,"focused":"Inspect Form 27-B"},"second":{"desk":false}}
branch phone {"first":{"inspector":false,"desk":true,"focused":"Read Form 27-B"},"second":{"desk":false}}
```

## 2. The tile's foot

Before (#563): a digital face (5:7) took the top 246 to 267px of the 350px tile; the Buy chip and lens sat in bare
paper under it. After: the face spans the whole tile and stretches to its height. The art takes the room (226 instead
of 169px tall at 1440x900) and the price keeps its corner. The face keeps its foot free (`--face-foot-room: 44px`, one
touch target) for the Buy chip and the 44px lens, which sit level with its Focus pill. This works in every face and
print.

The tallest band of bare paper across a tile, measured by `scripts/check/desk-market.mjs` on all 70 tiles (7 cards,
5 sizes, 2 themes):

| | 768x1024, 820x1180, 1024x768, 1180x820 | 1440x900 |
|---|---|---|
| before (26757226e) | 67px | 46px |
| after | 15px | 15px |

The 15px left is the tile's frame under the lens. The new check allows at most 22px, the Buy chip's own height.

## Files

- `after/`: all 32 desk shots (the six standard sizes plus 1180x820 and 915x412, light and dark, veteran and new save).
- `before/`: the 12 before shots that differ (tablet 820x1180, tablet 1180x820, desktop 1440x900). The other 20
  (phones and sideways phones, which show the phone desk) are byte-for-byte the same.
- `diff/`: changed pixels in red. `compare.txt`: **20 identical, 12 different**. Every difference is inside the Market
  card row: the art growing, the foot, the Buy chip moving beside the lens, and the spine word re-centred on the
  taller spine (intended).
- `compare-routes.txt`: `npm run shots -- --routes home,cards,play,#ladder --save both --full-page`, all six sizes,
  both themes, before and after: **96 identical, 0 different**. With no foot room set, no face moves.
- `desk-market-check-base.txt` / `desk-market-check-branch.txt`: the branch's `desk-market.mjs` against each build.
  Base: 72 problems (a bare band on all 70 tiles, and Escape closing the whole desk in both themes). Branch: 0.
- `battle-perf-ab.txt`: `node scripts/measure/battle-perf.mjs --ab base,head --profile phone`.
- `script/`: `shoot-desk.mjs` and `make-launch.mjs` (from desk-names-magnifier, unchanged), `desk-check.mjs` (serves a
  build and runs the check), `nested-probe.mjs`. `launch/desk.json`: the seeded launch used by both sides.

Shots by `script/shoot-desk.mjs`, which calls the shots harness's own `shoot()`: seed 20261218, clock
2026-12-14T15:00:00Z, reduced motion, scale 2, full page.

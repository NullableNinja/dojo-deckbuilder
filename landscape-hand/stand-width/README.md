# Upright hand: the fitted width holds while a card stands (LIH-13)

Before: main @ 742d07fb. After: `fix/upright-hand-width-on-stand` (6a1d0e3b). Both built with `npx vite build`.
Shots by `stand-shots.mjs` (this folder; it reuses `scripts/probes/shots.mjs`'s `shotContext`: seed 20261218, clock
2026-12-14T15:00:00Z, reduced motion, veteran save, scale 2): a Quick Duel moved to Yell as `scripts/check/idle-hand.mjs`
does, the hand played down to 7 and then 6 cards, the upright card tapped so it stands. 360x800, 390x844 and 412x915,
light and dark. `measure.json` holds each hand's `--pm-card-w` and fan height idle and standing.

- `before/`, `after/`: `stand-<cards>-<size>-<theme>.png`.
- `diff/`: changed pixels in red; `compare.txt`: `npm run shots:compare` output.
- `compare-play-route.txt`: `npm run shots -- --routes play --save both --full-page`, all six sizes, both themes:
  24 identical (those shots show no standing card).

| Hand | Idle width | Standing, main | Standing, this PR |
| --- | --- | --- | --- |
| 360, 7 cards | 128px (loose) | 128px | 128px (identical) |
| 360, 6 cards | 117px | 128px (fan 184 → 199px tall) | 117px |
| 390, 7 cards | 117px | 140px (fan 184 → 216px) | 117px |
| 390, 6 cards | 136px | 140px (fan 210 → 216px) | 136px |
| 412, 7 cards | 131px | 140px (fan 203 → 216px) | 131px |
| 412, 6 cards | 140px | 140px | 140px (identical) |

Intended changes: while a card stands, the cards behind keep the width they had idle, so the fan is shorter and the
arena above it taller, exactly as before the tap; at 390 and 412 the outer cards that ran off the screen's edge are
back on it. The standing card itself is unchanged. 360 with 7 cards (a loose hand) and 412 with 6 cards: 0 different.

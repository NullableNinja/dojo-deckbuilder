# Landscape idle hand (improve/landscape-idle-hand, stacked on #385)

Built from `mobile/mat-clunky-stand` @ 43217310 (before) and `improve/landscape-idle-hand` (after), served with
`vite preview`, shot with `npm run shots -- --full-page` at all six sizes, light and dark, seed 20261218.

- `after-duel/`: veteran Quick Duel, idle hand (clicks: Start duel, face-off, scene reveal).
- `after-orientation/`: new save, Orientation's "Your hand" step.
- `before-landscape/`: the 844x390 before shots, for side by side.
- `diff-*/`: changed pixels in red. `compare-*.txt`: `npm run shots:compare` output.

Intended: phone-landscape (the hand is refitted to its column); phone 360/390/412 only where an outer card used to
leave the screen (duel: Footwork Drill reached x=381/414/436; Orientation: both Bad Habits reached x=-9..-11 and
377/409/431), and the cards between it and the upright card that close up. Tablet: the same build gives different pixels from run to run
(duel tablet dark or light, 17.5k px in the ability and filing text; Orientation tablet light, 2.2k px in the scene
label). A re-run of before vs after gave duel tablet light only and Orientation 0 different, so it is the harness, not
this change. Desktop: 0 different.

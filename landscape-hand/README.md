# Landscape idle hand (improve/landscape-idle-hand, stacked on #385)

Built from `mobile/mat-clunky-stand` @ 11b4211e (before) and `improve/landscape-idle-hand` (after), served with
`vite preview`, shot with `npm run shots -- --full-page` at all six sizes, light and dark, seed 20261218.

- `after-duel/`: veteran Quick Duel, idle hand (clicks: Start duel, face-off, scene reveal).
- `after-orientation/`: new save, Orientation's "Your hand" step.
- `before-landscape/`: the 844x390 before shots, for side by side.
- `diff-*/`: changed pixels in red. `compare-*.txt`: `npm run shots:compare` output.

Intended: phone-landscape (the hand is refitted to its column); phone 360/390/412 only where an outer card used to
leave the screen (duel: Footwork Drill reached x=381/414/436; Orientation: both Bad Habits reached x=-9..-11 and
377/409/431), and the cards between it and the upright card that close up. Tablet: the duel's tablet shot differs (17.5k px in the ability and filing text, dark or light from run to run);
two runs of the same after build differ by exactly that, and Orientation's tablet shot flipped the same way (2.2k px,
scene label), so it is the harness, not this change (reported to the test-integrity lane). Orientation tablet: 0 different here. Desktop: 0 different.

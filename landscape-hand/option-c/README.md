# Option (C): the upright idle hand fits its fan (#438)

Before: main @ 44fd7784. After: `improve/landscape-idle-hand` (main merged in). `npm run shots -- --full-page`, seed
20261218, light and dark.

- `duel-7/`: veteran Quick Duel, the dealt 7-card hand, all six sizes.
- `duel-6/`: the same duel in Yell after "Discard a Bad Habit", a 6-card hand, at 360, 390 and 412.
- `orientation/`: new save, Orientation's "Your hand" step, all six sizes.
- `diff/`: changed pixels in red; `compare-*.txt`: `npm run shots:compare` output.

Intended changes:
- 390 and 412, 7 cards, and 360 and 390, 6 cards: the cards are fitted narrower (7 cards: 117px at 390, 131px at 412;
  6 cards: 117px at 360, 136px at 390), so the hand is shorter and the arena above it taller; every step between cards
  behind is at least 26px and every corner is on screen.
- 412, 6 cards: same width (140px); only the outer cards that ran off the screen move in.
- 360, 7 cards: identical to main (a loose hand keeps main's layout until the rail, LIH-B1).
- 844x390: the sideways refit (82px for 7 cards) as before.
- Tablet and desktop: 0 different.

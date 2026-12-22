# Card names: no nine-letter break on faces 101 to 139 px wide

Branch `improve/nine-letter-soft-hyphens` (decision note: docs/decisions/card-name-nine-letter-breaks.md). Built with
`npx vite build` for main (a3657496) and `npm run build` for the branch; harness defaults (seed 20261218, clock
2026-12-14T15:00:00Z, reduced motion), `--save both --full-page`, all six sizes, light and dark.

## routes/ (home, cards, play, #ladder)

`npm run shots -- --routes home,cards,play,#ladder --save both --full-page`, before (main) against after:

```
96 identical, 0 different
```

No face on these first pages shows a name whose layout the rule changes (the Library's phone tiles carry the new copy,
but its names there lay out the same), so nothing moves. Every name with differing copies now prints three whole
copies; this run shows that changes no pixel.

## play-hand/ (the change itself, in the real #play hand)

`npm run shots -- --routes play --launch launch.json --save both --full-page`. The launch deals Raised-Exception Elbow,
Breathing Drill, Thumbtack Dispenser, Cardboard Chestplate, Emergency Clipboard and one more card.

```
✗ play-veteran-phone-360-dark.png: 3522 of 1152000 pixels differ, in 366x229 at 68,1048
✗ play-veteran-phone-360-light.png: 3452 of 1152000 pixels differ, in 366x229 at 68,1048
✗ play-veteran-phone-390-dark.png: 3924 of 1316640 pixels differ, in 336x215 at 316,1084
✗ play-veteran-phone-390-light.png: 3873 of 1316640 pixels differ, in 336x215 at 316,1084
✗ play-veteran-tablet-dark.png: 1367 of 3870400 pixels differ, in 87x42 at 275,1867
✗ play-veteran-tablet-light.png: 1367 of 3870400 pixels differ, in 87x42 at 275,1867
18 identical, 6 different; diff images in diff/
```

All six differences are intended name re-breaks on 101 to 139 px faces (crops/ shows before, after and the diff for each):
- phone 360 (hand card 128 px): "Thumb- / tack Dispenser" -> "Thumbtack / Dispenser"; the fanned Raised-Exception Elbow.
- phone 390 (117 px): "Thumb- / tack Dispenser" -> "Thumbtack / Dispenser"; "Card- / board Chestplate" -> "Cardboard /
  Chestplate"; Emergency Clipboard.
- tablet (101.67 px): "Raised- / Excep- / tion Elbow" -> "Raised- / Exception / Elbow".
The new-save runs (18 shots) are identical, as are phone-412, landscape (82 px, under the band) and desktop (168 px).

## grids/

Main against the rule on a cloned standard face at 106.7, 117 and 128 px, seven names, light and dark.

## proof/

`proof.mjs` and its output: on the built branch, for all 119 names with a nine-letter word, both face types, both
themes, the shipped three-copy markup lays out identically to the measured rule at all 18 surface widths and across
the 50 to 372 px sweep (0 differences of 21,896 layouts per face and theme). `hyphens: none` instead differs in
112 to 114 layouts across 4 names (it also drops ten-letter breaks, e.g. "Department" broken mid-word at 101 px).

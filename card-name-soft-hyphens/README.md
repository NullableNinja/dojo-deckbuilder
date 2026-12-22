# Card name soft hyphens: proof

Branch `improve/card-name-soft-hyphens`, based on main at 7b18e065. Built with `npm run build`; harness defaults
(seed 20261218, clock 2026-12-14T15:00:00Z, reduced motion), `--save both --full-page`, all six sizes, light and dark.

## library-ladder/ (Card Library and Ladder after the change)

`npm run shots -- --routes cards,#ladder --save both --full-page`, before (main) against after:

```
48 identical, 0 different
```

## play-hand/ (the #play hand after the change)

`npm run shots -- --routes play --launch launch.json --save both --full-page`. The launch file deals Footwork Drill,
Overtime Espresso, Doorstop Front Kick, Last-Bus Sidestep, Sparring Headgear and Lunchbox Breathing into the hand.

```
✗ play-new-desktop-dark.png: 4277726 of 9653760 pixels differ, in 2832x1516 at 24,36
✗ play-new-desktop-light.png: 4255676 of 9653760 pixels differ, in 2832x1516 at 24,36
✗ play-new-tablet-dark.png: 2270 of 5605520 pixels differ, in 159x51 at 530,1456
✗ play-veteran-desktop-dark.png: 4828820 of 10212480 pixels differ, in 2832x1710 at 24,36
✗ play-veteran-tablet-dark.png: 1843020 of 5844960 pixels differ, in 1592x1168 at 24,36
✗ play-veteran-tablet-light.png: 1834796 of 5844960 pixels differ, in 1592x1168 at 24,36
18 identical, 6 different; diff images in after-play-diff
```

None of these six differences comes from this change. A second run of main itself differs from the first run of main
in five of them (the desktop and tablet shots are taken while the VS intro is still up on one run and after it on
the other). Against that second main run, the after shots are pixel-identical in all eight tablet and desktop shots
except play-new-tablet-dark ("Current scene / No Location", 159x51 px). That one shot also differs between two runs
of main, and a rerun of the branch matched a main run byte for byte. Phones: 16 of 16 identical. This is a harness
bug for the test-integrity lane.

## narrow-face/ (the change itself)

In the shots above every face is 90 px or wider, so nothing moves there. These show the narrow face (a standard face
cloned at 82, 90 and 127 px on the built site, phone-landscape window, light and dark). main/ is main, branch/ is this
branch, diff/ marks the changed pixels in red.

```
✗ narrow-face-dark.png: 2466 of 438880 pixels differ, in 667x399 at 50,18
✗ narrow-face-light.png: 2468 of 438880 pixels differ, in 667x399 at 50,18
0 identical, 2 different; diff images in nf-after-diff
```

At 82 px, main prints "Footwo / rk Drill", "Doorsto / p Front Kick" and "Discou / nt Dim Mak". The branch prints
"Foot- / work / Drill", "Door- / stop / Front Kick", "Dis- / count / Dim Mak", "Spar- / ring / Head-..." and
"Weigh- / ted / Vest". At 90 and 127 px nothing changes.

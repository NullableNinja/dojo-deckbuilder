# Fighter sprites

One folder per fighter, named after the fighter (lowercase, dashes), with up to 25 pose images:

```
app/assets/sprites/sensei-ducktape/ready-stance.png
app/assets/sprites/sensei-ducktape/strike-high.png
...
```

PNG or WebP with a transparent background. Every pose should use the same canvas size, with the feet on the same
baseline, facing right (the game mirrors the opponent).

File names are matched loosely by `app/fighter-sprites.ts`: `ready-stance.png`, `01 Ready Stance.png` and
`sensei-ducktape_strike-high.png` all work. A bare number (`07.png`) means the pose's place in this list:

1 Ready Stance · 2 Strike High · 3 Strike Mid · 4 Strike Low · 5 Guard High · 6 Guard Low · 7 Hit Reel ·
8 Heavy Hit · 9 Reversal · 10 K.O. Flat · 11 Yell / Kiai · 12 Kata Flow · 13 Focus Meditate · 14 Combo Flourish ·
15 Shopping / Haggle · 16 Gearing Up · 17 Winded · 18 Status Afflicted · 19 Recovering · 20 Tag Out / Tag In ·
21 Roster Portrait · 22 Unmasked Reveal · 23 Victory · 24 Defeat / Dejected · 25 Belt Up Bow

Missing poses are fine: each falls back to the closest pose the fighter has, and a fighter with no sprites keeps
its current portrait. Check them all in the Test Arena (`#arena`) under "Sprites".

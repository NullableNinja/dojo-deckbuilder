# hp-full: a full HP bar reads as full (mat-clunky PR 4)

- `before/`: origin/main at 9cb889f8 (after W2-24, night ink-blue). `after/`: improve/hp-full-bar merged with that main.
- `after-diff/`: changed pixels in red. `compare.txt`: `npm run shots:compare` output. `ratios.txt`: token contrast.
- `probe-hp-states.mjs`: the probe. It uses the shots harness's context (seeded, frozen clock, reduced motion, veteran
  save, scale 2), the same harness for both builds, so the framing matches.
- File names: `<state>-<size>-<theme>.png`. Sizes: phone-390 (390x844), phone-landscape (844x390), tablet (820x1180),
  desktop (1440x900). Light and dark.
- States, all from a launch position (engine/positions.mjs, both seats max 25 HP), never faked classes:
  - `hp-25`: both seats at 25.
  - `hp-16`: both at 16. The opponent shows 17: it moves first and its opening Kata heals 1.
  - `hp-8`: both at 8. The opponent shows 9, for the same reason.
  - `lethal`: you at 25, the opponent at 1. On the phone mat the probe plays real turns: it takes the opening hit
    (you go to 24), presses Start attacking and stands Basic Shin Kick, so the bar shows a real `1 → K.O.` ghost. The
    table (tablet and desktop) draws no ghost, so its lethal shot is the 1 HP position alone.

Compare: 16 identical, 16 different. Every difference is intended: the phone HUD label at 390 and landscape, both
themes, all four states. Tablet and desktop are identical, because W2-24 already landed the desktop track token on main.

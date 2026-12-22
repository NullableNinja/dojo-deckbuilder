# Ladder: Ask me on boons (L15, x-factor proposal 8)

Seeded probe: `probe/ladder-boons-probe.mjs` (the repo's shots harness `shoot`: seed 20261218, clock 2026-12-14T15:00Z,
reduced motion, full page, Level 30 save plus a seeded Ladder run, seed 7, Auntie Parry). Six sizes, light and dark.

- `after/ladder-orders-*`: Standing Orders, scrolled to its handoffs: the new "Ask me on boons" switch (Off, the default).
- `after/ladder-boon-stop-*`: auto-continue resumed from the save with the switch On, hands the first boon back
  ("Your call: a boon"); on phones and the landscape phone the three offers fan up as cards; tablet and desktop keep the row.
- `after/ladder-after-pick-*`: the first offer tapped; auto-continue carried on (bouts in its log) to its next handoff,
  the next boon (Floor 2, stop 3).
- `before/ladder-orders-*`: main's sheet (no switch). `before/ladder-boon-stop-*`: main from the same save: nothing hands
  the boon back, the chain plays the whole run (the shot shows the Run Report; the probe's wait for a stop card timed out,
  as expected).
- `diff/`: changed pixels in red for the orders sheet (the only state with the same layout on both sides).
- `compare.txt`: `npm run -s shots:compare` output. `measure.txt`: `scripts/measure/ladder-ask-on-boons.mjs --runs=40`.

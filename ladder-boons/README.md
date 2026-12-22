# Ladder: Ask me on boons (L15, x-factor proposal 8), after lead review of #381

Seeded probes in `probe/`: `ladder-boons-probe.mjs` drives the repo's shots harness (`shoot`: seed 20261218, clock
2026-12-14T15:00Z, reduced motion), `ladder-boons-saves.mjs` holds the save they share (Level 30 plus a seed-7 Ladder run,
Auntie Parry), and `ladder-boons-onscreen.mjs` checks the cards are on screen. Six sizes, light and dark.

- `after/ladder-orders-*`: Standing Orders scrolled to its last rows. The new "Ask me on boons" switch is Off by default
  and drawn as a switch track.
- `after/ladder-boon-stop-*`: auto-continue resumes from the save with the switch On and hands the first boon back. The
  three offers are the stop card's choice, right under "Your call: a boon". On phones they fan up as cards; tablet and
  desktop keep the row.
- `after-first-screen/ladder-boon-stop-*`: the phone screens as the stop opens, not full page. All three cards are on
  screen with no scroll.
- `after/ladder-after-pick-*`: the first offer is tapped and auto-continue carries on to its next handoff.
- `before/`: main at dc8c5d48 from the same saves. Main has no switch, so nothing hands the boon back and the chain plays
  the whole run. The probe's wait for a stop card times out there, as expected.
- `diff/`: changed pixels in red. `compare.txt`: `npm run -s shots:compare` output. `onscreen.txt`: card positions at
  360x780, 360x800, 390x844, 412x915 and 844x390.
- `measure.txt`: `scripts/measure/ladder-ask-on-boons.mjs --runs=40`.

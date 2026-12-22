# Match result on a phone held sideways (915x412)

Bug: at 915x412 the result's mode line, headline and the start of the Incident Report sat above the scroll origin
(unreachable), and Back to setup / New bout sat below the fold, not pinned. 844x390 was fine. Cause: from 900px wide
the result became the centred desktop sheet (`place-items: center`), taller than a sideways phone. Fix
(`fix/result-short-landscape`): a phone held sideways keeps the phone layout and pinned dock (the repo's
landscape-phone query); the wide sheet centres only while it fits (`place-items: safe center`).

Before: origin/main @ 947d51900. After: `fix/result-short-landscape`. Both built with `npx vite build`.

Shots by `script/shoot-result.mjs` (this folder): it calls `scripts/probes/shots.mjs`'s own `shoot()` (seed 20261218,
clock 2026-12-14T15:00:00Z, reduced motion, scale 2, `--full-page` capture) with the launch request in `launch/`
queued, so `#play` opens straight onto a finished Quick Duel's result (`script/make-launch.mjs` builds it with the
engine's own Auto). Sizes: the six standard ones plus `phone-landscape-915` (915x412) and `tablet-landscape`
(1180x820). Light and dark, veteran and new save. `loss` and `auto` are two launches of the same seed; both read
"Auto lost it." (the seat was played by Auto).

- `after/`: all 64 after shots (8 sizes x 2 themes x 2 saves x 2 launches).
- `before/`: the 8 before shots that differ (915x412). The other 56 are byte-for-byte the same as `after/`.
- `diff/`: changed pixels in red. `compare.txt`: `npm run shots:compare -- before after` for the result:
  **56 identical, 8 different**, every difference at 915x412 (intended).
- `compare-routes.txt`: `npm run shots -- --routes home,cards,play,#ladder --save both --full-page`, all six sizes,
  both themes, before and after: **96 identical, 0 different**.

Intended: at 915x412 the result is now the phone layout, as at 844x390: the mode line at the top (y 0, headline y 48),
the Incident Report as the one-line chip, and Back to setup / New bout pinned at the foot (y 344-400). Unchanged:
360, 390, 412, 844x390, 820x1180, 1180x820 and 1440x900 in both themes.

Other sizes with the same cause, measured on main: 932x430 (headline at -79px), 900x500 (-47px) and 1024x600 (a laptop
window: `scripts/probes/measure-result.mjs` found the sheet 69px above the origin, the mode line lost). 932 and 900x500
now get the phone layout; 1024x600 keeps the wide sheet, now starting at its 28px margin and scrolling to its dock.
1180x820 and 1440x900 fit their sheet and never overflowed.

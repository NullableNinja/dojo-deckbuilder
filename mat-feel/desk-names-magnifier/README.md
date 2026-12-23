# Acquisition Desk: Market names over rules text, and the inspect magnifier

Bug (audit of the live mat on main): on a tablet the Market cards' names ran over their rules text, and the inspect
magnifier was a 28x28 target in a green fill (`rgba(25, 55, 44, .94)`).

Cause: a card with a digital face prints its own name, effect line and price. `PlayCard` also rendered the raster
tile's type strip, name and rules strip under the face and relied on `match-hand.css` to hide them, but the Market
polish in `mat.css` forced them visible with `display: ... !important`. So the name and rules were drawn twice, once
over the other, at every size that shows the desk (768x1024 to 1440x900), not only tablets. CardNameHeading's
wide/narrow/middle copies were not the cause: only one copy shows at every size (checked at 1180x820).

Fix (`fix/desk-names-magnifier`): `PlayCard` draws the face or a `RasterTile`, never both. The magnifier is one
rule with no `!important`: a clear 44x44 button holding a 28px lens in `--pf-ink-panel`. On a digital tile it moved
to the tile's free foot, because at the top right it covered the face's price tag. A card the player can buy says
"Buy" in words on its tile again (an ember chip in the same foot, level with the lens; it used to be the raster type
strip drawn over the face), so a card in reach is never told by the top border's colour alone. Decision note:
`docs/decisions/desk-names-magnifier.md`.

Desk shots (this round): before = origin/main @ 4d55580e8, after = `fix/desk-names-magnifier` @ 239bffad0 (main
merged in, Buy chip added). Both built with `npx vite build`. The standard-routes compare below is from the first
round (base 2358bbff3 vs 6b15b8f8d).

Shots by `script/shoot-desk.mjs` (this folder). It calls `scripts/probes/shots.mjs`'s own `shoot()` (seed 20261218,
clock 2026-12-14T15:00:00Z, reduced motion, scale 2, `--full-page` capture) with `launch/desk.json` queued, so `#play`
opens a seeded Quick Duel at the player's own Ascend and the mat opens the Upgrade desk on its Market.
`script/make-launch.mjs` builds that launch: the engine's own Auto plays the seat to round 2's Ascend, then hands the
seat back. Sizes: the six standard ones plus `tablet-landscape` (1180x820) and `phone-landscape-915` (915x412).
Light and dark, veteran and new save. Phones and sideways phones show the phone desk (`.pm-desk`), which this PR does
not touch.

- `after/`: all 32 after shots (8 sizes x 2 themes x 2 saves).
- `before/`: the 12 before shots that differ (tablet 820x1180, tablet 1180x820, desktop 1440x900). The other 20 are
  byte-for-byte the same as `after/`.
- `diff/`: changed pixels in red. `compare.txt`: `npm run shots:compare -- before after` for the desk:
  **20 identical, 12 different**. Every difference is inside the Market card row (intended).
- `compare-routes.txt`: `npm run shots -- --routes home,cards,play,#ladder --save both --full-page`, all six sizes,
  both themes, before and after: **96 identical, 0 different**.
- `desk-market-check-main.txt` / `desk-market-check-branch.txt`: `node scripts/check/desk-market.mjs` (new, in
  `shell:check`) at 768x1024, 820x1180, 1024x768, 1180x820 and 1440x900 in both themes, 70 Market cards. Main: 266
  problems (126 text blocks running into each other, 70 targets at 28x28, 70 lenses not the ink panel). Branch: none.
  The check also fails a buyable card whose tile shows no word saying so: the first-round branch (no Buy chip) had
  40 such problems; this round has none.
- `battle-perf-ab.txt`: the interleaved tap check, phone profile, main vs the branch (first round; the Buy chip adds
  one span per buyable Market card, so it was not rerun).

Intended differences: the raster name and rules strip and its type pill are gone from over each face (so the face's
own name, effect line and Focus pill read cleanly); the face's brass price tag is no longer hidden under the
magnifier; the magnifier is a 28px ink-blue lens at the tile's bottom right, inside a 44x44 hit area; a buyable
card shows a "BUY" ember chip at the tile's bottom left (light and dark); and the
catalog number line under the face is gone with the strip. Unchanged: every phone size and every other route.

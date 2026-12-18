# Bug hunt, December 2026

The owner's Phase 3 bug lane: play every mode on Auto and by hand at phone size, read the error logs, check edge cases.
Every fix comes with a test that failed before it. This file is the running list: found, fixed, and not fixed with the
reason. Saves used were disposable local profiles only (a fresh guest and the Level 30 veteran from
`scripts/probes/perf-veteran-save.mjs`); no cloud account was touched.

## How it was hunted

- **Route sweep:** every public address (36 hashes, including old aliases, bad codes and a nonsense route) on a fresh
  and a Level 30 save, light and dark, at 390x844 and 1280x800: 288 loads. Result: no page errors, no console errors,
  no sideways scroll.
- **Engine sims:** `scripts/measure/simulate-modes.mjs 1500` across Standard Clash 2/3/4/6p, Tag Team 2p/3p and Dojo War
  (10,500 games), plus `simulate-modes.mjs 500 dojo-drama` (solo and co-op, 1,000 games): every game finished, no
  invariant failures, no exceptions. The few "simultaneous-knockout" endings were checked: both fighters reach 0 HP
  and the tiebreakers name the winner, as engine/game-base.mjs `checkWinner` documents. Balance note for G3, not a
  defect: in Tag Team 2p the first seat wins 805 of 1,500 (53.7%); every other setup is even.
- **Checks:** `ladder:check`, `story:check`, `content:check` pass; `shell:check` failed on the starting main (bug 1 below).
- **Offline:** a first visit with the service worker on (Home, Play, Cards, Rules, Today online), then offline
  reloads: only Home opened (bug 6). Unvisited pages say plainly that they are not available offline yet.
- **Probes:** `scripts/probes/route-smoke.mjs` failed on Home and Cards (bug 3); `play-phone-check.mjs` clean.
- **By hand at 390x844:** Quick Duel by hand, then Auto, reload mid-Auto (it resumed), Take over, back to Auto, Skip
  to result; reload on the result screen (paid once: one receipt, Merit unchanged). Fight a Friend pass and play.
  Pack Counter: open a pack and reload during the reveal (one ticket spent, five cards filed, once). Bad codes:
  `#duel/…`, `#replay/…`, `#save/…` each explain themselves and leave progress alone. Kata: open a problem.
  From a result: Watch it back, Back to the result, then Redo from round 5 on Auto to the end: no Merit, receipt or
  record change (a redo is practice). A rebuild under an open tab (a deploy mid-visit) lost the old page files; the
  lazy loader reloaded once and landed on the asked-for replay.

## Fixed

| # | Where | What was wrong | Fix | Test that failed first |
|---|---|---|---|---|
| 1 | `npm run shell:check` | Failed at every width: it expected Learn's tab to be `aria-current="page"` on `#fundamentals`. At Level 1 Learn stands in for the closed Cards tab, and The Fundamentals is a page inside it, so `"true"` is right (`barCurrent`, app/shell/site-navigation.ts). The check was stale, not the shell. | Found here; fixed on main first by #76 (same expectation, plus an at-most-one-current check), so this lane took main's version. | `npm run shell:check` (8 failures before, all clear after) |
| 2 | `npm run budget` | `#manual` was never measured on a phone: the Field Manual swaps its tab bar for a "Reference folder" select there, so clicking a hidden tab timed out. | Press a hidden tab the way the select turns the folder. | `npm run budget -- --routes manual` (timed out before; six tabs measured after) |
| 3 | `scripts/probes/route-smoke.mjs` | Home and Cards timed out on a phone in both themes: the compact Home's board is "Around the dojo" (no "Department Bulletin"), and the phone opens the Card Library in List view (rows, no tiles). | Found here; fixed on main first by e7eae04, which walks Home and Cards the way a phone shows them (and proves a no-results search fails), so this lane took main's version. | the probe itself (4 failures before, 0 after) |
| 4 | Collection › Unlocks | At Level 30 the tab said "Next at Level 30" and the panel "Next up: The Crash Test Dummy, Examiner at Level 30", forever: the four Examiners reserved at Level 30 have no card yet, so no level can clear them. | A fighter still being written is never "next"; the tab reads "More coming soon" and the panel says how many are being written (app/collection/next-unlock.ts). | tests/collection/next-unlock.test.mjs |
| 5 | Kata Problems mat (phone) | The player's strip read "Sensei Ducktape · You · You": Kata seats the player as "You", and the strip appended the seat name after "You". | The strip's line is one tested rule (app/mat/seat-label.ts) that never names "You" twice. | tests/mat/seat-label.test.mjs |
| 6 | Offline after a first visit | Go offline right after a first visit and reload a page you already opened (Play, Cards, Rules): "This file couldn't be loaded". Home and its shared modules load before the service worker controls the page, so they never pass through it, and later pages reuse them from memory, so nothing ever kept them. A second online visit hid the bug. | Once the worker is active, the page names the build files it already loaded and the worker keeps those on its own build list (public/sw.js `KEEP_LOADED`, app/shell/loaded-assets.ts). No reload, no `controllerchange` listener (an open game is never reloaded). | tests/shell/offline-first-visit.test.mjs runs the real worker in a sandbox; end to end, first visit then offline: Play, Cards and Rules failed before and open after |

## Fixed elsewhere

- `#case-files` opened Home instead of Boss Blitz's Cases tab: fixed on main by #79.

## Not fixed

| Where | What | Why not here |
|---|---|---|
| Home, Card of the Day | The stride shows only 87 distinct cards (and lets Boss pieces in). | The Daily Bout lane owns that file (lane brief). |
| Field Manual › Terms, 360px | 2.63 screens against a 2.5 budget (visible only now that bug 2 lets `#manual` be measured). | Mobile layout lane; sent to the lead. |
| Kata mat, phones | The problem banner's "Problems" button is clipped at the right edge at 390px, and the "You go first" card covers the commentary line ("The mat is re…"). | Mobile layout lane; sent to the lead. |
| Home, Orientation band | A Level 30 save with no Orientation record (a synthetic save, or a career-only transfer code on a new device) is still offered "First day at the Department?". | Low impact: it can be dismissed with "I know the drill", and saves may break during the push. |

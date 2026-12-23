# Probes

One-off measurement and browser-check scripts. No CI step or test runs them (the two `a11y:` npm scripts are shortcuts); run them by hand when the
area they probe changes. Each file's header says how to run it.

- `difficulty-benchmark.mjs`: pits the engine difficulty policies against each other and prints win rates.
- `kata-forge.mjs`: searches the real engine for new Kata Problem positions.
- `measure-result.mjs`: screenshots and measures the match result page in a browser.
- `play-phone-check.mjs`: browser walk of `#play` on phones (targets, overflow), light and dark.
- `play-phone-shots.mjs`: screenshots of `#play` on phones, light and dark, new and veteran save.
- `shots.mjs` (`npm run shots`): the shared PR screenshot harness. Every route you name at the six definition-of-done
  sizes, light and dark, from the built site (AGENTS.md, Verification).
  A plain local build has sign-in off, so it never shows the sign-in surfaces; AGENTS.md, Verification, says how to build with them.
- `shots-compare.mjs` (`npm run shots:compare -- <before> <after>`): pixel-for-pixel comparison of two shots folders, with
  diff images. A refactor must report 0 different (AGENTS.md, How to prove a UI change).
- `shots-notes-check.mjs`: browser check that the harness closes stacked passing notes (two, and `--notes N`).
- `route-smoke.mjs`: every main route of a built site on a phone, light and dark, with a veteran save (Home also wide).
  Home dismisses the reprint notice and needs a tappable Department Bulletin; Cards checks List view, an empty search,
  then Cards tiles. `--only home,cards` runs a subset.
- `desktop-mat-check.mjs`: the desktop mat's fighter panels from 1024x768 to 1920x1080 with a mouse, veteran and new save: the Loadout button and the Combos chip never overlap and both end inside the fighter's column; exits 1 on any.
- `tablet-mat-check.mjs`: the touch tablet mat held sideways (900x680 to 1180x820, veteran and new save): one screen tall, the action button on screen and tappable, each fighter's name clear of its standee and its eyebrow inside the rail; exits 1 on any.
- `action-groups-check.mjs`: browser check that action groups pair or stack deliberately (no straggler, 44px, no split labels) from 320 to 1440, light and dark.
- `a11y-axe.mjs` (`npm run a11y:check`): axe-core WCAG 2.2 AA over every main route, the mat and the Field Agent menu, light and dark, phone and desktop; exits 1 on serious or critical. See `docs/qa/accessibility-2026-12.md`.
- `a11y-manual.mjs` (`npm run a11y:manual`): the checks axe cannot make (visible focus on Tab, h1 and landmarks, 44px targets, 320px reflow, the Field Agent menu by keyboard). Report only.
- `pack-counter-first-screen.mjs`: the Pack Counter's button and bag share the first screen (G1) at 360, 390 and 412, light and dark, veteran and fresh Level 2 saves; prints the button's top and the bag's bottom and exits 1 when the button covers the bag.

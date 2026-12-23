# Dojo Deckbuilder / Paper-Fu project guidance

## Non-negotiable design rule

Light mode and dark mode are co-equal deliverables. Every route, component, token, state, modal, toast, navigation pattern, animation, and responsive layout must be deliberately designed and verified in both themes. Do not build light mode first and patch dark mode later.

## Phase boundaries

- Phase 1 is a presentation and interaction redesign. Preserve canonical card IDs, structured effects, rules data, engine behavior, and gameplay mechanics.
- Do not bulk rewrite card content. Card copy and flavor are redesigned one card at a time only after Phase 1 is approved.
- Treat `app/play/play-setup.tsx`, engine modules, generated data, and canonical JSON as behavior-sensitive. Presentation-only changes must not change their contracts.
- `#lab` is the local Design Lab for evaluating interaction primitives. Keep its five-way choices and notes presentation-only until the user approves a direction for the full game mat.
- The Design Lab is an internal route for project iteration only. Do not expose it in player-facing navigation, footers, Settings, search, or onboarding. Preserve direct `#lab` access in local development for internal review; production builds must not render it.
- Personal Settings belong behind the Field Agent menu. Do not add a second standalone Settings button to the public shell.
- When the full game-mat / gameplay UI phase begins, revisit the Design Lab hand treatment: one selected card standing upright with the remaining hand fanned behind it. Treat it as a candidate interaction pattern, not a decorative flourish, and test it for touch, keyboard, focus, and reduced-motion behavior.

## Architecture direction: one engine

- `engine/` is becoming the single rules runtime for the browser, the simulator and online play. See `docs/one-engine-plan.md` for the phases.
- New rules go into canonical JSON plus a generic engine resolver. Do not add rules to `app/play/play-setup.tsx` or the `app/*` runtime modules, and never branch on a card ID or name.
- The repository is meant to be open and forkable. Keep the engine framework-free, deterministic (seeded RNG only) and readable.
- Use the `martin-clean-code` skill (`.claude/skills/clean-code-skill/`) when refactoring or reviewing code.

## How to prove a UI change

A UI PR shows what changed and that nothing else moved. In order:

1. **Before.** On the base branch (`git stash` or a worktree of `origin/main`): `npm run build && npm run shots -- --routes <every route you touch> --save both --full-page --out shots/before`.
2. **After.** On your branch: `npm run build && npm run shots -- --routes <the same routes> --save both --full-page --out shots/after`.
3. **Compare.** `npm run shots:compare -- shots/before shots/after`. Each changed shot is listed with how many pixels moved and where, and a diff image (changed pixels in red) goes to `shots/after-diff/`.
   - A refactor or clean-up must report **0 different**. Any difference is a regression until you can explain it.
   - A visual change must differ only in the shots and places you meant to change. Look at every diff image.
4. **Attach.** Put the after shots (both themes, all six sizes) and the diff images that show the intended change in the PR, plus the compare output. Say which differences are intended.
5. **Both themes, every size.** Light and dark are co-equal: never attach one theme alone. Don't trim the size set to the ones that look good.

Use `--full-page` for the comparison: a first-screen shot can't see a change below the fold (a 4px gap on the desktop Card Library sits under it). Full-page runs are slower, so narrow `--sizes` while you iterate and run all six before you ask for review. One known exception: the Ladder's Building Notice is rotated, and Chromium draws its text one of two ways a fraction of a pixel apart, at random, on full-page shots. A 996x45-ish difference over that notice's line, and nothing else, is that, not your change; rerun if in doubt. Run both sides with the same options (seed, clock, saves). A comparison across different options proves nothing. If two runs of the *same* build differ, that's a harness bug: report it to the test-integrity lane; don't paper over it with `--tolerance`.

## Paper-Fu visual language

- Use the authoritative token system in `app/ui/globals.css`.
- Paper surfaces, ink-blue structure, ember action, brass certification, crisp lines, clipped corners, tape, stamps, and offset paper shadows are intentional primitives.
- Green is a narrow guard/safety semantic. It is not the brand, default surface, or default action color.
- Decorative layers must be owned by and move with their component. Avoid arbitrary noise and one-off CSS overrides.
- Prefer semantic tokens and reusable components over hardcoded colors.

## Interaction and accessibility

- Keep keyboard focus visible and meaningful. Preserve modal focus trapping/restoration, Escape handling, combobox/listbox semantics, and `aria-current` navigation state.
- Honor `prefers-reduced-motion`; remove bobbing, shake, confetti, and smooth-scroll theatrics when requested.
- Keep touch targets at least 44px and verify desktop, tablet, and mobile layouts in both themes.
- Use haptic feedback only as a guarded enhancement and never as the only feedback channel.

## Clean code

Use the `martin-clean-code` skill (`.claude/skills/clean-code-skill/`) when you write, refactor or review code.

1. Names say what a thing is or does; no abbreviations a newcomer has to decode.
2. A function does one thing at one level of abstraction; split it when it passes 60 lines.
3. A module stays under 500 lines and owns one responsibility.
4. Every module opens with a short header note saying what it does.
5. Comments explain why, never what; delete a comment the code can say itself.
6. No duplication: extract the shared rule or data once, then reuse it.
7. No dead code: remove unused exports, files and commented-out code (git remembers).
8. No silent catches: name the failure (`softFailure`) or let it throw.
9. Rules live in canonical JSON plus generic engine resolvers; never branch on a card or fighter ID or name.
10. Refactors preserve behaviour: equivalence digests stay byte-identical and tests stay green.
11. Leave each file cleaner than you found it, and keep `npm run health` from rising (re-record it only downward).

## Verification

- Run `npm run build` and `npm test` after presentation changes.
- `npm run verify` is what CI runs (its `verify` job runs `verify:fast`, the two `test-slow` parts the slow tier). It includes `npm run health`, the code-health ratchet: numbers may fall, never rise. Don't run `npm run health -- --update` to get a pass.
- Check light and dark modes separately, plus desktop and mobile widths.
- Screenshots for a PR: `npm run build`, then `npm run shots -- --routes home,cards,#ladder --out shots/<lane>`. One command shoots every route you name at the definition-of-done sizes (360x800, 390x844, 412x915, 844x390 landscape phone, 820x1180 tablet, 1440x900 desktop) in light and dark, from the built site, with a Level 30 save (`--save new` or `--save both` for a fresh player), and writes `index.md` beside the PNGs. It fails when a page does not load, a theme does not apply or a page throws. Options are listed at the top of `scripts/probes/shots.mjs`; `shots/` is ignored by git.
- A plain local `npm run build` has no Supabase settings, so the account reads "Saved here", sign-in is off and the sign-in surfaces (the sign-in memo, "Keep my progress everywhere") never render. A shot or smoke of those surfaces on such a build proves nothing. To check them, build with the deploy's two public values: `VITE_SUPABASE_URL=… VITE_SUPABASE_ANON_KEY=… npm run build`. They are the repository's Actions variables (docs/supabase-setup.md, step 8), public by design and also in the live page's bundle. Never commit them to a file.
- The harness is steady by default: random values are seeded, the clock is frozen on a Monday, motion is reduced and animations are stopped for the capture, so the same build gives the same pixels every run. `--motion`, `--seed`, `--date` and `--live` change that.
- Before handoff, check for accidental green styling, theme drift, dead selectors, overlapping cascade layers, and regressions in search, navigation, modals, toasts, and the live field test.

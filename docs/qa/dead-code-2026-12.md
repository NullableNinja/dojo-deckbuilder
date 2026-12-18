# Dead code scan, December 2026

Clean-code lane, at the lead's request: what in `engine/` and `app/` is unused. This file is the list; removals follow
in small PRs per area, skipping files with open PRs. Main at the time of the scan: `a69c4130`.

## How it was scanned

- **Unused locals (TypeScript):** `tsc --noEmit --noUnusedLocals` on the app's own tsconfig (`app/**/*.ts(x)`, `src/`).
- **Unused locals (engine `.mjs`):** the same flag through a temporary `allowJs` + `checkJs` config over `engine/**/*.mjs`.
  This also catches a function whose only caller is itself (as `flagsRead` was).
- **Unused exports:** every top-level `export` in `app/` and `engine/` looked up as a word in every tracked
  `.ts/.tsx/.mjs/.js/.html/.json` file (generated `app/data/` and `docs/` excluded). Uses inside the same file are
  counted separately, so an export used only at home is listed as "could be unexported", not dead.
- **Unused CSS classes:** every class selector in `app/**/*.css` looked up in `app/`, `src/`, `engine/` and
  `index.html`. A class whose prefix is built at runtime (`` `pm-dock-${kind}` ``, `prefix + "-secondary"`) cannot be
  proven unused statically and is only counted.

## Dead: remove

| Where | What | Evidence | Removal |
|---|---|---|---|
| `engine/story/conditions.mjs` | `flagsRead` | Only called by itself; nothing imports it. | **#201** |
| `engine/economy/migrations.mjs` | the `ownedFoils` import | `tsc --noUnusedLocals`: imported, never read. | Later: the economy files have an open PR. |
| `engine/economy/packs.mjs` (`manifest`) | `cards` in the destructuring | `tsc --noUnusedLocals`: never read. | Later, same reason. |
| `app/ladder/ladder-pitch.ts` | `export const fieldTestSummary` | No use anywhere, in or out of the file. | Small PR (Ladder). |
| `engine/ladder/ghost-staffing.mjs` (+ `.d.mts`) | `export const staffAt` | Declared and typed, used nowhere. | Small PR (Ladder). |
| `engine/run/draft.mjs` | `export` on `DEFAULT_DRAFT_RULES` | Used inside the file only; nothing imports it. | Drop `export` (Ladder PR). |
| `app/play/experiment-settings.ts` | `export function saveExperimentSettings` | No caller. The v1.7 modules are standard features now, and no screen offers the one remaining visual switch (fighter sprites, on by default), so nothing writes the record. | Small PR (Play). |

### CSS rules no code uses (static class names, so the check is reliable)

| Stylesheet | Unused classes |
|---|---|
| `app/forge/card-forge.css` | `forge-more-link` |
| `app/home/office-pool.css` | `bulletin-loading` |
| `app/mat/durability.css` | `match-report` |
| `app/mat/face-off.css` | `victory-retort` |
| `app/mat/mat.css` | `ascend-featured-combo`, `fighter-combo-rack`, `fighter-equipment-tabs`, `playtest-house-rules` |
| `app/mat/tablet-mat.css` | `fighter-combo-rack` |
| `app/mat/phone-mat.css` | `pm-coach` |
| `app/play/friends.css` | `friend-replace` |
| `app/play/play-setup.css` | `play-fighter__stats`, `play-stats` |
| `app/today/daily-bout.css` | `daily-warning` |
| `app/today/job-board.css` | `job-reroll` |
| `app/today/today-page.css` | `today-filed` |
| `app/home/home-folder.css` (open PR) | `cotd-type` |
| `app/shell/mobile-pages.css` (open PR) | `settings-avatar-picker` |
| `app/ui/globals.css` (open PR) | `modal-design-note`, `modal-rule`, `result-pages-panel`, `rules-reader-header` |

A rule is removed whole only when every selector in it is unused; a selector list loses just the dead selector. The
three stylesheets with open PRs wait.

## Not dead: keep

- **Built, waiting on MF-03** (`tests/shell/app-module-reach.test.mjs` tracks it): `GhostReportButton`
  (`app/platform/cloud-ghost-report.tsx`) and `communityCloud` (`app/platform/cloud-runtime.ts`).
- **The documented debug read-out:** `softFailureCounts` (`app/platform/soft-failure.ts`).
- **Classes the scan flagged but code builds or tests pin:** `qd-pill-cancel` and `qd-pill-secondary` (built from a
  prefix in `mat-parts.tsx`), `pm-dock-secondary`, `pm-dock-status`, `quickstart-hero-more` and `saga-autopilot-note`
  (named by source-text tests).

## Could be unexported (used only in their own file)

94 exports in `app/` and `engine/` are used only inside the module that declares them. They are not dead, and
`engine/` exports stay public on purpose (the engine is a forkable library), so these are a later narrowing pass, by
area, with the lane that owns each area: engine/economy 29, engine/bosses 11, app/today 10, engine/table-rules 5, app/ladder 4, engine/bout 4, engine/run 4, app/mat 3, engine/content 3, engine/daily 3, engine/ladder 3, engine/story 3, app/forge 2, app/shell 2, engine/bots 2, engine/scoring.mjs 2, app/cards 1, app/career 1, app/ui 1, engine/seat-upgrades.mjs 1.

## Not provable statically

435 CSS classes match a prefix that code builds at runtime (for example `is-${state}`, `pm-dock--${kind}`), so a
static scan cannot tell whether they are used. Settling those needs runtime CSS coverage: the `npm run shots` harness
could record Chrome's CSS coverage per route. That is a separate, larger job.

## Clean

- `tsc --noUnusedLocals` over the app's TypeScript: **0** unused locals or imports.
- No unexported, uncalled function anywhere in `app/` or `engine/` besides the ones above.

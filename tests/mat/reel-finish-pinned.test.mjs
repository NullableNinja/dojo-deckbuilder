// The bout reel's finish row stays in view (the UX desk, Dec 22): on a short screen the pop-up reel scrolled its row
// (Carry on, See the report) below the fold, and focus landed on Carry on out of sight. The pop-up's footer is pinned;
// the browser check (scripts/check/reel-finish-check.mjs, in the shell check) measures it at every size and theme.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REEL_FINISH_SIZES } from "../../scripts/check/reel-finish-check.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the pop-up reel's controls (not an inline reel's) are its pinned footer, opaque, above the stage", () => {
  const css = read("app/mat/bout-reel-dialog.css");
  assert.match(css, /\.bout-reel:not\(\.bout-reel--inline\) \.bout-reel__controls \{ position: sticky; bottom: 0; z-index: 2; background: var\(--pf-surface-raised\); border-top: 1px solid var\(--pf-line\); \}/);
  assert.match(css, /\.bout-reel \{[^}]*max-height: calc\(100dvh - 24px\); padding: 0; overflow: auto;/, "the dialog is the box that scrolls, so its footer pins to it");
});

// Mobile-2 (Dec 23): on a short screen the status strip (Round, HP, Belt, Momentum, Location) scrolled under the pinned
// controls. It pins just above them, at their measured height.
test("the pop-up reel's status strip pins just above its controls, at their measured height", () => {
  const css = read("app/mat/bout-reel-dialog.css");
  assert.match(css, /\.bout-reel:not\(\.bout-reel--inline\) \.reel-status \{ position: sticky; bottom: var\(--reel-controls-height, 0px\); z-index: 1; \}/);
  const reel = read("app/mat/bout-reel-dialog.tsx");
  assert.match(reel, /usePinnedControlsHeight\(dialogRef\);/);
  assert.match(reel, /new ResizeObserver\(\(\) => reel\.style\.setProperty\("--reel-controls-height", `\$\{controls\.offsetHeight\}px`\)\)/);
  assert.match(read("scripts/check/reel-finish-check.mjs"), /the status strip .* is not clear above the pinned controls/, "the browser check measures it while the reel plays");
});

test("the shell check measures the finish row at the six house sizes, 1180x820 and the two shortest phones", () => {
  assert.deepEqual(REEL_FINISH_SIZES.map((size) => size.name), ["320x568", "360x640", "360x800", "390x844", "412x915", "844x390", "820x1180", "1180x820", "1440x900"]);
  const shell = read("scripts/check/shell-check.mjs");
  assert.match(shell, /reelFinishes = \(await timed\("reel finish", \(\) => checkReelFinish\(browser, server\.base, failures\)\)\)\.length;/);
  const check = read("scripts/check/reel-finish-check.mjs");
  for (const theme of ['"light"', '"dark"']) assert.ok(check.includes(theme), `both themes: ${theme}`);
  assert.match(check, /focus landed on/, "the focused button must be in view too");
});

test("a sideways phone: rows sized to their text, the column scrolls, the stage stays at the reel's height (Story caps it too)", () => {
  const css = read("app/mat/bout-reel-dialog.css");
  const landscape = css.slice(css.indexOf("@media (orientation: landscape) and (max-height: 500px) {"));
  assert.match(landscape, /\.bout-reel__caption \{ min-height: auto;/, "the K.O. line's row is never squeezed below its text");
  assert.doesNotMatch(landscape, /\.bout-reel__caption \{ min-height: 0;/);
  assert.match(landscape, /overflow: hidden auto; --reel-box-height: calc\(100dvh - 20px\); \}/, "the right column scrolls by touch, not only by focus");
  assert.match(landscape, /\.bout-reel > \.bout-reel__stage \{ grid-column: 1; grid-row: 1 \/ -1; align-self: start; position: sticky; top: 0; height: var\(--reel-box-height\);/);
  assert.match(read("app/story/story.css"), /dialog\.bout-reel:has\(> \.saga-stopbar\) \{[^}]*max-height: calc\(100dvh - var\(--pf-mobile-header-space, 0px\) - 87px\); --reel-box-height: calc\(100dvh - var\(--pf-mobile-header-space, 0px\) - 91px\); \}/, "Story's cap, less the reel's 2px borders");
  assert.match(read("scripts/check/reel-finish-check.mjs"), /the reel's rows draw over each other/, "the browser check reads every row's text at the top and scrolled");
});

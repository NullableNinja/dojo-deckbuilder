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

test("the shell check measures the finish row at the six house sizes and 1180x820", () => {
  assert.deepEqual(REEL_FINISH_SIZES.map((size) => size.name), ["360x800", "390x844", "412x915", "844x390", "820x1180", "1180x820", "1440x900"]);
  const shell = read("scripts/check/shell-check.mjs");
  assert.match(shell, /reelFinishes = \(await timed\("reel finish", \(\) => checkReelFinish\(browser, server\.base, failures\)\)\)\.length;/);
  const check = read("scripts/check/reel-finish-check.mjs");
  for (const theme of ['"light"', '"dark"']) assert.ok(check.includes(theme), `both themes: ${theme}`);
  assert.match(check, /focus landed on/, "the focused button must be in view too");
});

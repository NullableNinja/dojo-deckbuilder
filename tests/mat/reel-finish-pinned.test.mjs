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

// Mobile-2 (Dec 23): on a short phone the status strip sat under the pinned controls. On a short screen the heading, both
// fighters, the strip and the controls now fit at once: the strip's facts flow in a row, the standees scale with the
// height, and the browser check fails if any of them covers another or the page scrolls behind the reel.
test("a short screen fits the heading, both fighters, the status strip and the controls at once", () => {
  const css = read("app/mat/bout-reel-dialog.css");
  const short = css.slice(css.indexOf("@media (orientation: portrait) and (max-height: 720px), (orientation: landscape) and (max-height: 420px) {"));
  assert.match(short, /\.reel-status \{ display: flex; flex-wrap: wrap;/, "the strip's facts flow in a row");
  assert.match(short, /\.reel-status > div \{ display: flex; flex: 0 1 auto; align-items: baseline;/, "each label beside its value");
  assert.match(short, /\.reel-standee img \{ height: clamp\(64px, calc\(100dvh - 518px\), 170px\); \}/, "the standees scale with the height, never cut");
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ""), /\.reel-status dt \{[^}]*font-size: (?:[0-9]|1[01])px/, "no strip label under 12px is added here");
  const check = read("scripts/check/reel-finish-check.mjs");
  assert.match(check, /function watchedParts\(\)/);
  assert.match(check, /covers the \$\{parts\[first\]\[0\]\}/, "the check fails on any overlap between heading, plates, fighters, strip and controls");
  assert.match(check, /the page scrolls \$\{playing\.pageScroll\}px behind the reel/);
  assert.match(check, /\["heading", [^\]]+\], \["HP plate 1", plates\[0\]\], \["HP plate 2", plates\[1\]\], \["fighter 1", fighters\[0\]\], \["fighter 2", fighters\[1\]\],/, "all seven parts are expected by name");
  assert.match(check, /the \$\{name\} is missing or has no box/, "a missing part fails the size, never passes as clear");
  assert.match(check, /image\.complete && image\.naturalHeight > 0/, "the fighters are measured once their images are decoded");
  assert.deepEqual(REEL_FINISH_SIZES.filter((size) => size.short).map((size) => size.name), ["320x568", "360x640", "844x390"], "page scroll is 0 at the three short sizes");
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

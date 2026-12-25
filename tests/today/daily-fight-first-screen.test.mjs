// The Daily Bout's two-column poster (861px and up): Fight lands on the first screen at 1180x820 and 1280x800 (lead's
// call, Mobile-124). What a win pays sits just under the bar there, the challenge column is tightened by spacing
// and the heading is sized to one line from its own column; the challenge card face keeps its size. Phones are unchanged.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../app/today/daily-bout.css", import.meta.url), "utf8");
// Last in the layer, so it outranks the poster's own spacing declared above it.
const twoColumns = css.slice(css.indexOf("@media (min-width: 861px) {\n    /* Fight clear of the Thumb Tabs bar"));

test("beside the ring, the pay line comes after Fight", () => {
  assert.match(css, /grid-template-areas: "heading ring" "challenge ring" "fight ring" "pay ring" "actions ring";/);
  assert.match(css, /grid-template-areas: "heading" "pay" "ring" "challenge" "fight" "actions";/, "one column: still under the heading");
});

test("two columns tighten the challenge column by spacing only, scoped to the Daily poster", () => {
  assert.ok(twoColumns.length > 0, "the two-column block exists");
  assert.equal(twoColumns.indexOf("\n  }\n"), twoColumns.lastIndexOf("\n  }\n"), "it is the layer's last rule");
  const block = twoColumns.slice(twoColumns.indexOf("{") + 1, twoColumns.indexOf("\n  }\n"));
  assert.match(block, /\.daily-hero \{ row-gap: 8px; padding-top: 20px; \}/);
  assert.match(block, /\.daily-hero-challenge \{ column-gap: 16px; \}/);
  assert.match(block, /\.daily-hero \.daily-challenge \{ gap: 4px; \}/);
  assert.match(block, /\.daily-hero \.daily-challenge-reward \{ padding-block: 6px; \}/);
  assert.match(block, /\.daily-win-pay \{ margin-top: var\(--pf-pinned-collar\); \}/, "the pay line clears the bar's collar, never drawn under it");
  assert.doesNotMatch(block, /daily-win-pay \{ margin-top: -/, "no negative pull under the bar's backing");
  assert.doesNotMatch(block, /daily-hero-card|cotd-print|[;{]\s*width:/, "no card-face size changes");
});

test("two columns size the heading from its own column, so THE DAILY BOUT sits on one line and Fight clears the tab bar", () => {
  const block = twoColumns.slice(0, twoColumns.indexOf("\n  }\n"));
  assert.match(block, /\.daily-hero-heading \{ container-type: inline-size; \}/);
  assert.match(block, /\.daily-hero h1 \{ font-size: clamp\(38px, 13\.5cqi, 76px\); \}/, "fluid, from the heading's own width; 76px stays the cap");
  const check = readFileSync(new URL("../../scripts/check/daily-fight-reach.mjs", import.meta.url), "utf8");
  assert.match(check, /DAILY_FIGHT_SIZES = \[\[1180, 820\], \[1280, 800\], \[1440, 900\]\]/);
  assert.match(check, /for \(const theme of \["light", "dark"\]\)/);
  assert.match(check, /fight > room/, "Fight's bottom at or above the Thumb Tabs bar");
  assert.match(check, /the pay line is drawn over by/, "the pay line is unobstructed at its centre points");
  assert.match(readFileSync(new URL("../../scripts/check/shell-check.mjs", import.meta.url), "utf8"), /if \(runs\("reach"\)\) dailyFights = await timed\("daily fight", \(\) => checkDailyFightReach\(browser, server\.base, failures\)\);/);
});

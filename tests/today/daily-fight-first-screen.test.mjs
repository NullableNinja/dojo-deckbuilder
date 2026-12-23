// The Daily Bout's two-column poster (861px and up): Fight lands on the first screen at 1180x820 and 1280x800 (lead's
// call, Mobile-124). What a win pays sits just under the bar there, and the challenge column is tightened by spacing
// alone; the challenge card face keeps its size. Phones are unchanged.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../app/today/daily-bout.css", import.meta.url), "utf8");
// Last in the layer, so it outranks the poster's own spacing declared above it.
const twoColumns = css.slice(css.indexOf("@media (min-width: 861px) {\n    /* Fight on the first screen"));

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
  assert.match(block, /\.daily-win-pay \{ margin-top: -10px; \}/, "the pay line sits close under the button");
  assert.doesNotMatch(block, /font-size|daily-hero-card|cotd-print|width:/, "no type or card-face size changes");
});

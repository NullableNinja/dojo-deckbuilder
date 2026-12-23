// One-line heads on a phone held sideways (the follow-up to PfScreen in landscape, #542): at 844x390 the Collection's
// score row and folder tabs, and the Ladder's record strip and ways to play, each took two lines above their screen,
// which fell back to the page flow. Each now shares one line, so the screen fits; scripts/check/phone-screens.mjs
// holds both to a fixed screen on their side (fitsSideways). Static checks of the rules that make the room.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const sideways = (css) => css.slice(css.lastIndexOf("@media (orientation: landscape) and (max-height: 500px)"));

test("the Collection's head is one line on its side, on every tab: the folder tabs, then the score and Merit", () => {
  const css = sideways(strip(read("app/collection/collection-page.css")));
  assert.match(css, /\.collection-page:has\(> \.collection-folder\) \{ grid-template-columns: minmax\(0, 1fr\) auto;/);
  assert.match(css, /> \.collection-folder \{ display: contents; \}/, "the folder's tab row and panel join the page's grid");
  assert.match(css, /> \.collection-folder > \.page-tabs-bar \{ grid-row: 1; grid-column: 1;/);
  assert.match(css, /> \.collection-heading \{ grid-row: 1; grid-column: 2;/);
  assert.match(css, /> \.collection-folder > \.page-tabpanel \{ grid-row: 2; grid-column: 1 \/ -1; \}/);
  assert.match(css, /> \.collection-folder\) \.collection-earn-long \{ position: absolute;/, "Merit takes its short label");
  assert.match(css, /> \.collection-folder\) \.collection-level \{ font-size: 0; \}/, "the Clearance Level's words are read, not drawn");
  assert.doesNotMatch(css, /\.collection-level[^{]*\{[^}]*clip-path/, "its ⓘ is never clipped: a clipped label kept the button focusable but unseen");
});

test("the Ladder's record strip and its three ways to play share the row above the pick", () => {
  const css = sideways(strip(read("app/ladder/ladder.css")));
  assert.match(css, /\.field-page:has\(> \.field-pick \.pf-screen\[data-screen\]\) \{ display: grid; grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\);[^}]*padding-bottom: 0;/);
  assert.match(css, /> \.field-record-strip \{ grid-row: 1; grid-column: 1;/);
  assert.match(css, /> \.field-variants \{ grid-row: 1; grid-column: 2; \}/);
  assert.match(css, /\.pf-screen-head h2 \{ position: absolute;[^}]*clip-path: inset\(50%\)/, "the heading is still read");
});

test("a screen measures its room past a display: contents box, from the last box that has one", () => {
  const tsx = read("app/ui/pf-screen.tsx");
  assert.match(tsx, /if \(getComputedStyle\(box\)\.display === "contents"\) continue;/);
  assert.match(tsx, /trailing \+= Math\.max\(0, box\.getBoundingClientRect\(\)\.bottom - inner\.getBoundingClientRect\(\)\.bottom\);\n\s*inner = box;/);
});

test("the page's gaps around a screen on its side tighten", () => {
  const css = strip(read("app/ui/pf-screen.css"));
  assert.match(css, /main\.page-shell:has\(\.pf-screen\[data-screen\]\) \{ margin-top: 4px; padding-top: 4px; row-gap: 6px; \}/);
  assert.match(css, /\.page-tabs-shell:has\(\.pf-screen\[data-screen\]\) \.page-tabs-bar \{ margin-bottom: 6px; \}/);
});

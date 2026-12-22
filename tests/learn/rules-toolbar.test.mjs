// W1-12, the Rules toolbar on phones and tablets: one 52px row (search | chapter), no Search-cards button in the strip,
// the picker's helper line read but not drawn, and chapter jumps clear of the strip through one property.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the strip holds the search, Return to match when a match waits, and the chapter picker; no Search-cards button", () => {
  const reader = read("app/learn/rules-reader.tsx");
  const tools = reader.slice(reader.indexOf("function RulesTools("), reader.indexOf("function SearchResults("));
  assert.doesNotMatch(tools, /SearchAllReferences/);
  assert.match(tools, /\n    <ReturnToMatch \/>\n/, "ReturnToMatch renders nothing unless a match is waiting");
  assert.match(tools, /placeholder="Search rules" aria-label="Search all rules"/, "a placeholder that fits half a phone");
});

test("search and picker share one named row; the helper line is read, not drawn; jumps clear the strip", () => {
  const css = read("app/shell/mobile-pages.css");
  assert.match(css, /\.rules-tools:has\(\.mobile-chapter-picker\) \{ display: grid; grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\); grid-template-areas: "search picker";/);
  assert.match(css, /\.rules-tools \.rules-toolbar \{ grid-area: search; min-width: 0; margin: 0; \}/, "the toolbar's 22px margin made the row 68px");
  assert.match(css, /\.rules-tools \.mobile-chapter-picker > :is\(span, small\) \{ position: absolute;/);
  assert.match(css, /scroll-margin-top: calc\(var\(--pf-mobile-header-space\) \+ var\(--rules-tools-h\) \+ 8px\);/);
  assert.doesNotMatch(css, /\+ 145px\)/);
});

test("on a phone the Rules page drops the Top button: the pinned strip already gets you around", () => {
  const css = read("app/ui/globals.css");
  // Phones drop Top on every page now (app-feel H1), the Rules page among them.
  assert.match(css, /@media \(max-width: 760px\), \(max-width: 1099px\) and \(max-height: 500px\) and \(orientation: landscape\) \{\n    \.back-to-top \{ display: none; \}\n  \}/);
});

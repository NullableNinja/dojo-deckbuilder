// App feel (A): on a phone held upright the Card Library is one screen (app/cards/library-screen.tsx). The count and
// the search row head it, everything else scrolls in the body (the Library is long: the page used to scroll for it),
// there is no action row, and an opened card's dossier sits over the screen, so Back finds the grid where it was.
// scripts/check/phone-screens.mjs measures #cards in a browser.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { libraryCountWords } from "../../app/cards/library-count.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the count line: the Library and what is collected, the matches while filtering, the Binder's saved cards", () => {
  assert.equal(libraryCountWords({ total: 634, matches: 634, collected: 100, binder: false, filtering: false }), "634 cards · 100 collected");
  assert.equal(libraryCountWords({ total: 634, matches: 52, collected: 100, binder: false, filtering: true }), "52 of 634 cards");
  assert.equal(libraryCountWords({ total: 634, matches: 634, collected: null, binder: false, filtering: false }), "634 cards", "the Open Dojo has no collection");
  assert.equal(libraryCountWords({ total: 5, matches: 5, collected: 100, binder: true, filtering: false }), "5 saved cards");
  assert.equal(libraryCountWords({ total: 1, matches: 1, collected: null, binder: true, filtering: false }), "1 saved card");
  assert.equal(libraryCountWords({ total: 5, matches: 2, collected: 100, binder: true, filtering: true }), "2 of 5 saved cards");
});

test("on a screen the search row heads it and the links, About, view row and grid scroll in the body", () => {
  const page = read("app/cards/printing-page.tsx");
  assert.match(page, /\{screen \? <LibraryScreen count=\{count\} filters=\{<CatalogFilters \{\.\.\.filters\} \/>\}>\{lead\}\{head\}\{results\}<\/LibraryScreen> : <>\{head\}<CatalogFilters \{\.\.\.filters\} \/>\{results\}<\/>\}/);
  assert.match(read("app/cards/library-screen.tsx"), /<PfScreen className="library-screen" head=\{head\}>\{children\}<\/PfScreen>/, "no action row: a card is the action");
  const library = read("app/cards/card-library.tsx");
  assert.match(library, /\{screen \? <h1 className="sr-only">Card Library<\/h1> : <LibraryHeading/, "the shell bar names the page; the h1 stays for screen readers");
  assert.match(library, /const lead = screen \? <div className="library-screen-lead"><LibraryLinks \/>\{views\}<\/div> : undefined;/);
});

test("the screen's rules undo the page's foot room and sticky search, with tokens only", () => {
  const css = read("app/cards/library-screen.css").replace(/\/\*[\s\S]*?\*\//g, "");
  // Keyed on the screen's own mark, so they follow it upright and on its side (app/ui/pf-screen.tsx).
  assert.match(css, /\.sp-page\.is-embedded:has\(> \.library-screen\[data-screen\]\) \{ padding-bottom: 0; \}/);
  assert.match(css, /\.library-screen\[data-screen\] \.sp-filters \{ position: static;/);
  assert.match(css, /\.library-screen\[data-screen\] :is\(\.sp-totals, \.sp-count\) \{ position: absolute; width: 1px;/, "the live count stays for screen readers");
  assert.doesNotMatch(css, /@media/, "no copy of the screen's query");
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgb\(/i);
});

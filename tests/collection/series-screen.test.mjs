// App feel (A): on a phone held upright the Collection's Series tab is one screen (app/collection/series-screen.tsx).
// The series picker and its count head it with the ownership filter pinned under them, the whole binder page scrolls
// in the body (which keeps its scroll per history entry, so Back from a card finds the grid where it was), and the one
// action goes to the Pack Counter. scripts/check/phone-screens.mjs measures #collection/cards in a browser.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const screen = read("app/collection/series-screen.tsx");
const binder = read("app/collection/series-binder.tsx");
const page = read("app/collection/collection-page.tsx");
const css = read("app/collection/series-screen.css").replace(/\/\*[\s\S]*?\*\//g, "");

test("the Series tab is a phone screen only where screens are, and keeps the rail and preview elsewhere", () => {
  assert.match(page, /const screen = usePfScreen\(\);\n\s*if \(screen && chosen\) return <SeriesScreen series=\{series\} chosen=\{chosen\} state=\{state\} onChoose=\{onChoose\} \/>;/);
  assert.match(page, /<SeriesBinder key=\{chosen\.id\} series=\{chosen\} state=\{state\} preview \/>/, "wider screens keep the eight-card preview");
});

test("the head carries the series, its collected count and the filter; the body is the whole binder page", () => {
  assert.match(screen, /<PfScreen className="series-screen" head=\{head\} action=\{action\}>/);
  assert.match(screen, /<select value=\{chosen\.id\} onChange=/);
  assert.match(screen, /<b>\{chosen\.owned\} \/ \{chosen\.total\}<\/b> collected/);
  assert.match(screen, /<OwnershipFilterChips value=\{filter\} onChange=\{setFilter\} \/>/);
  assert.match(screen, /<SeriesBinder key=\{chosen\.id\} series=\{chosen\} state=\{state\} headless \/>/);
  assert.doesNotMatch(screen, /<SeriesBinder[^>]*preview/, "no preview strip and no sheet inside the screen");
});

test("a headless binder page leaves its title and filter to the screen and is still named", () => {
  assert.match(binder, /\{!headless && <header className=/);
  assert.match(binder, /aria-label=\{headless \? `\$\{name\} binder page` : undefined\}/);
});

test("the one action opens a pack with a ticket in hand, else goes to get one, at the Pack Counter for that series", () => {
  assert.match(screen, /navigate\(\{ page: "collection", tab: "packs", seriesId: chosen\.id \}\)/);
  assert.match(screen, /\{tickets > 0 \? "Open a pack" : "Get packs"\}/);
});

test("the picker and the filters are 44px touch targets, and the four filters share one row", () => {
  assert.match(css, /\.series-screen-pick select \{[^}]*min-height: 44px;/);
  assert.match(css, /\.series-screen\[data-screen\] \.ownership-filters \{ flex-wrap: nowrap;/);
  assert.match(css, /\.series-screen\[data-screen\] \.ownership-filters button \{[^}]*min-width: 44px;/, "a filter never shrinks under a 44px touch target");
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgb\(/i, "tokens only, so light and dark are the same rules");
});

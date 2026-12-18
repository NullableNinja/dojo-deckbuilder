// Design study W1-29: one word for owning a card wherever players read it, "Collected" (and "Uncollected"), across the
// Card Library and the Collection. The score says what it is on a tap, not in a hover-only tooltip; the Library says
// why starter cards count as collected while a series page does not; the renamed-cards link says what it counts.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OWNERSHIP_FILTERS } from "../../app/collection/collection-filter.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
/** The strings and JSX text a player reads (comments stripped). */
const visible = (path) => read(path).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

test("the ownership marks, filters and screen-reader words say Collected", () => {
  assert.deepEqual(OWNERSHIP_FILTERS.map((filter) => filter.label), ["All", "Collected", "Uncollected", "Foil"]);
  const mark = visible("app/collection/ownership-mark.tsx");
  assert.match(mark, /return "Collected\.";/);
  assert.match(mark, /`Not collected yet: \$\{seriesName\} series\.` : "Not collected yet\.";/);
  assert.match(mark, />Collected<\/span>/);
  assert.match(mark, />Uncollected<\/span>/);
});

test("no ownership screen says filed or unfiled", () => {
  for (const path of ["app/collection/ownership-mark.tsx", "app/collection/collection-filter.ts", "app/collection/pack-counter.tsx", "app/collection/series-binder.tsx", "app/collection/collection-shelf.tsx", "app/collection/collection-page.tsx", "app/collection/foil-draw.tsx"]) {
    const words = [...visible(path).matchAll(/["'`>]([^"'`<>{}]*)["'`<]/g)].map((match) => match[1]).filter((text) => /[A-Z ]/.test(text));
    assert.deepEqual(words.filter((text) => /\b(un)?filed\b|\bFile all\b/i.test(text)), [], path);
  }
});

test("the score explains itself on a tap; the Library explains starter cards; the renamed link says what it counts", () => {
  const page = visible("app/collection/collection-page.tsx");
  assert.match(page, /<details className="collection-score"><summary><span className="collection-score-long">Collector score<\/span><span className="collection-score-short">Score<\/span> <b>/);
  assert.doesNotMatch(page, /title="Your collection score/, "no hover-only tooltip");
  assert.match(read("app/collection/pack-counter.css"), /\.collection-score summary \{[^}]*min-height: 44px;/);
  assert.match(visible("app/cards/printing-page.tsx"), /Starter-deck cards count as collected\. A series page counts only the cards you collect from its packs\./);
  assert.match(visible("app/cards/reprinted-cards.tsx"), />Your renamed cards \(\{reprinted\.cards\.length\}\)</);
});

// W1-22, the Card Library opens on card faces: faces by default at every width, one ⓘ fold for everything about the
// cards, and List / Cards, Sort and Larger cards on one 44px row on a phone.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the Library starts on the card faces unless the player chose the list", () => {
  const layout = read("app/cards/catalog-list.tsx");
  assert.match(layout, /const layout = chosen \?\? "cards";/);
  assert.doesNotMatch(layout, /useMediaQuery/);
});

test("one ⓘ fold holds the collected note, the symbols and the two prices", () => {
  const page = read("app/cards/printing-page.tsx");
  const head = page.slice(page.indexOf("function CatalogHead("), page.indexOf("type CatalogTileProps"));
  assert.equal(head.match(/<details /g)?.length, 1, "one fold in the catalog head");
  for (const words of ["Starter-deck cards count as collected", "is attack strength", "have finished illustrations", "Weapons and Armor print two prices"]) assert.ok(head.includes(words), words);
  assert.match(head, /<summary><span aria-hidden="true">ⓘ<\/span> About<span className="sp-about-more"> these cards<\/span><\/summary>/, "its name is About these cards");
});

test("on a phone the layout pair, the sort and Larger cards share one 44px row; the count is its own line", () => {
  const page = read("app/cards/printing-page.tsx");
  const toolbar = page.slice(page.indexOf('<div className="sp-result-toolbar">'), page.indexOf('<p className="sp-count"'));
  for (const part of ["<CatalogLayoutChoices", 'aria-label="Sort the cards"', "Larger cards"]) assert.ok(toolbar.includes(part), part);
  const css = read("app/cards/printing-page.css");
  assert.match(css, /\.sp-result-toolbar \{ flex-wrap: nowrap; gap: 6px; \}/);
  assert.match(css, /\.sp-result-toolbar \.button \{ min-height: 44px;/);
});

test("review nits: Larger cards is an icon up to 420px, the h1 is read not drawn sideways, the open fold clears the totals", () => {
  const page = read("app/cards/printing-page.tsx");
  assert.match(page, /<svg className="sp-roomy-glyph"[^>]*aria-hidden="true">.*<span className="sp-roomy-word">Larger cards<\/span>/);
  const css = read("app/cards/printing-page.css");
  const narrow = css.slice(css.indexOf("@media (max-width: 420px) {"));
  assert.match(narrow, /\.sp-result-toolbar \.sp-roomy-toggle \{[^}]*width: 44px;/);
  assert.match(narrow, /\.sp-roomy-word \{ position: absolute; width: 1px;/);
  assert.match(css, /\.sp-page\.is-embedded \.sp-head \{ display: flex;[^}]*gap: 6px 8px; \}/, "a row gap keeps the fold's focus ring off the totals");
  assert.match(page, /<option value="catalog">Catalog<\/option><option value="name">Name<\/option><option value="cost">Cost<\/option><option value="collected">Collected<\/option>/, "short choices fit a 320 row");
  const library = read("app/cards/card-library.css");
  assert.match(library, /\(max-width: 1099px\) and \(max-height: 500px\) and \(orientation: landscape\) \{\n  \.library-heading h1 \{ position: absolute; width: 1px;[^\n]*\n  \.card-library-page \.sp-page\.is-embedded \.sp-head \.eyebrow, [^{]*\{ display: none; \}/);
});

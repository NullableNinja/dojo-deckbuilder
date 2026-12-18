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

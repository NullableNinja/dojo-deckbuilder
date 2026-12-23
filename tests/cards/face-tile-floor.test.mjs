// A card shown as the item itself keeps the 12 px floor (Mobile-2's 12 px sweep, the lead's decision): the Library,
// binder and card-of-the-day tiles mark their faces `tile`, and the Standard face's tile rules raise every word on
// it to 12 px, a long name wraps instead of shrinking, and Focus and Cost become an icon beside their number. A hand
// fan's pip is not a tile and keeps its own floors.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const css = read("app/cards/card-face-standard.css").replace(/\/\*[\s\S]*?\*\//g, "");
const TILE = '.pf-face[data-face="standard"][data-tile]';
const rule = (selector) => new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\{([^}]*)\\}`);

test("the tile callers mark their faces, and the mat's hand does not", () => {
  assert.match(read("app/cards/printing-page.tsx"), /<CardFace [^>]*price tile \/>/, "the Library grid");
  assert.match(read("app/collection/collection-shelf.tsx"), /<CardFace [^>]*stampKey=\{cardKey\} tile \/>/, "the binder and shelves");
  assert.match(read("app/today/daily-challenge-ui.tsx"), /<CardFace card=\{card\} stampKey=\{collectionKey\(catalogId\)\} tile \/>/, "the card of the day");
  assert.doesNotMatch(read("app/mat/mat-parts.tsx"), /<CardFace [^>]*\btile\b/);
  assert.match(read("app/cards/card-face-standard.tsx"), /data-tile=\{tile \|\| undefined\}/);
});

test("every word on a tile is 12 px or more, and a long name keeps 12 px instead of shrinking", () => {
  assert.match(css, rule(`${TILE} .sf-card`), "the badge and spine words");
  assert.match(css.match(rule(`${TILE} .sf-card`))[1], /--label: 12px; --word: 12px;/);
  assert.match(css, /\[data-tile\] \.sf-name \{ font-size: max\(12px, var\(--name\)\); \}/);
  assert.match(css, /\[data-tile\] \.sf-name\[data-long\] \{ font-size: max\(12px, calc\(var\(--name\) - 1px\)\); \}/);
  assert.match(css, /\[data-tile\] :is\(\.sf-summary, \.sf-summary b, \.sf-price-other i\) \{ font-size: 12px; \}/);
  assert.match(css, /\.sf-summary \{[^}]*-webkit-line-clamp: 2;/, "the one-line effect is clamped to two lines; the detail has it whole");
  assert.doesNotMatch(css, /--(label|word): max\(12px, var\(--(label|word)\)\)/, "a property that refers to itself is invalid");
});

test("Focus and Cost are an icon beside their number on a tile; the words stay for a screen reader", () => {
  assert.match(css, /\[data-tile\] :is\(\.sf-focus, \.sf-price\) small \{ position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset\(50%\);/);
  assert.match(css, /\[data-tile\] \.sf-focus::before \{ mask: radial-gradient/);
  assert.match(css, /\[data-tile\] \.sf-price::before \{ mask: radial-gradient/);
  assert.match(css, /:is\(\.sf-focus, \.sf-price\)::before \{ content: ""; flex: none; width: 11px; height: 11px; background: currentColor; \}/, "drawn in the pill's own colour, both themes");
});

test("the tile rules are the small versions' only: the read version (210 px and up) is untouched", () => {
  const block = css.slice(css.indexOf("@container pf-face (width < 210px) {\n  .pf-face[data-face=\"standard\"][data-tile]"));
  assert.ok(block.length > 0, "one block under 210 px holds them");
  const outside = css.replace(block.slice(0, block.indexOf("\n}\n") + 3), "");
  assert.doesNotMatch(outside, /\[data-tile\]/, "no tile rule outside that block");
});


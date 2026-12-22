// The reel's HP bars (app/mat/bout-reel-dialog.css) move by transform: scaleX, never by width, so each hit animates on
// the compositor with no layout or repaint per frame. Each side shrinks toward its own outer edge.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../app/mat/bout-reel-dialog.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const rules = (selector) => [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(([, head]) => head.trim() === selector).map(([, , body]) => body).join(" ");

test("the bar and its trail are full width and scale to the HP share", () => {
  const bars = rules(".reel-hp i, .reel-hp .reel-hp-trail");
  assert.match(bars, /width: 100%;/);
  assert.match(bars, /transform: scaleX\(var\(--hp\)\);/);
  assert.match(bars, /transform-origin: left;/);
  assert.match(rules(".reel-fighter--right .reel-hp :is(i, .reel-hp-trail)"), /transform-origin: right;/, "the right fighter's bar empties toward the right edge");
});

test("a hit animates transform, never width", () => {
  assert.match(rules(".reel-hp i"), /transition: transform \.18s ease-out, background-color \.35s ease;/);
  assert.match(rules(".reel-hp .reel-hp-trail"), /transition: transform \.6s cubic-bezier\(\.4, 0, \.2, 1\) \.38s;/, "the manila trail still follows after the hit");
  assert.doesNotMatch(css, /\.reel-hp[^{]*\{[^}]*transition:[^};]*\bwidth\b/, "no HP bar transitions its width");
});

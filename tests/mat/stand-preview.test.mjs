// The lifted card's preview shares its pager's row (docs/decisions/mobile-preview-below-header.md): standing on top of
// the pager it climbed over the turn pill ("Your reaction") on an 800–844px phone. Measured in a browser: the preview's
// top is now below the top bar at 360×800, 390×844 and 412×915, and the card keeps its size and full face.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the preview and the pager share a row; the card row spans both", () => {
  const css = readFileSync(new URL("../../app/mat/phone-mat.css", import.meta.url), "utf8");
  assert.match(css, /\.phone-mat \.pm-stand:has\(> \.pm-stand-preview\) \{ grid-template-columns: auto auto; align-items: center; column-gap: 8px; \}/);
  assert.match(css, /\.phone-mat \.pm-stand:has\(> \.pm-stand-preview\) > \.pm-stand-row \{ grid-column: 1 \/ -1; \}/);
  assert.match(css, /\.phone-mat \.pm-stand \{ --pm-stand-w: min\(60vw, 240px, 28dvh\);/, "the card keeps its size");
});

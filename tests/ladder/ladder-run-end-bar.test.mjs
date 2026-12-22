// The run-end bar's locked mode (Personnel Files before its Clearance Level) is a quiet label in its grid cell: centred,
// free to shrink and wrap, so it never spills over "Run it back on orders" beside it at phone widths.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../app/ladder/ladder.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

test("the run-end bar's locked mode is centred, shrinkable, wrapping and 44px tall", () => {
  const rule = css.match(/\.field-page--ended \.field-end > \.field-actions > \.mode-locked \{([^}]*)\}/);
  assert.ok(rule, "the locked mode has its own run-end rule");
  for (const part of ["place-content: center", "min-width: 0", "min-height: 44px", "text-align: center", "overflow-wrap: anywhere"]) {
    assert.ok(rule[1].includes(part), `has ${part}`);
  }
  assert.doesNotMatch(rule[1], /#[0-9a-f]{3,6}\b|rgb\(|green/i, "tokens only, no colour of its own");
});

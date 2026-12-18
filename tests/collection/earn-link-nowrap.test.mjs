// The Collection head's "How Merit is earned ›" link (app/collection/collection-page.tsx) stays on one line on a phone:
// at 360px its chevron could wrap under the words, making a two-line link out of a one-line action.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("the How Merit is earned link never wraps its chevron onto a second line", () => {
  const css = readFileSync("app/collection/collection-page.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const rule = css.match(/\.collection-earn-link \{([^}]*)\}/)?.[1] ?? "";
  assert.match(rule, /white-space: nowrap/);
  assert.match(rule, /min-height: 44px/, "and it keeps its 44px target");
});

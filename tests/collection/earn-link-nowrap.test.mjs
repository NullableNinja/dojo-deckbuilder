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

test("its words keep their spaces where the long label shows, and its short form is a 44px target (mobile re-score #9)", () => {
  const css = readFileSync("app/collection/collection-page.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const rule = css.match(/\.collection-earn-link \{([^}]*)\}/)?.[1] ?? "";
  // The link is an inline-flex text link (.text-link): "How ", "Merit" and " is earned" are separate flex items whose edge
  // spaces collapse, so without a gap it reads "HowMeritis earned".
  assert.match(rule, /column-gap: \.25em/);
  assert.match(rule, /min-width: 44px/, "\"Merit ›\" alone is 39px wide on a phone");
});

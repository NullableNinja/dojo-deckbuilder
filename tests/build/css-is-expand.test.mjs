// The build's rightmost :is() expansion (scripts/lib/css-is-expand.mjs): a rule ending in `:is(.a, .b)` becomes
// `… .a, … .b`, so the browser files it by class, but only when the result is certainly the same rule.
import assert from "node:assert/strict";
import test from "node:test";
import { expandRightmostIs, expandSelector, specificity } from "../../scripts/lib/css-is-expand.mjs";

test("a rightmost :is() of same-specificity arguments becomes a list", () => {
  assert.deepEqual(expandSelector(':root[data-motion="reduced"] :is(.level-up-paper, .level-up-seal)'), [':root[data-motion="reduced"] .level-up-paper', ':root[data-motion="reduced"] .level-up-seal']);
  assert.deepEqual(expandSelector(".boss-run-brief > :is(b, p)"), [".boss-run-brief > b", ".boss-run-brief > p"]);
  assert.deepEqual(expandSelector(":is(.today-challenge-card, .daily-hero-card)"), [".today-challenge-card", ".daily-hero-card"]);
  assert.deepEqual(expandSelector("& :is(.a, .b)"), ["& .a", "& .b"]);
});

test("anything that could change which rule wins is left as written", () => {
  assert.equal(expandSelector(".x :is(.a, .b .c)"), null, "different specificities");
  assert.equal(expandSelector(".x :is(.a:hover, .b)"), null, "a pseudo-class inside");
  assert.equal(expandSelector(".x :is(.a, .b) .c"), null, "not the rightmost compound");
  assert.equal(expandSelector(".slot:is(.a, .b)"), null, "joined to a compound");
  assert.equal(expandSelector(".x :is(.a)"), null, "a single argument");
  assert.equal(expandSelector(".x :is(:not(.a), .b)"), null, "nested brackets");
  assert.deepEqual(specificity(".a b"), [0, 1, 1]);
  assert.deepEqual(specificity('[data-x="y"].a'), [0, 2, 0]);
});

test("a stylesheet keeps its at-rules, nesting and declarations; one with nothing to expand comes back unchanged", () => {
  assert.equal(expandRightmostIs("@media (x) { .a :is(.b, .c) { color: red } }"), "@media (x) { .a .b, .a .c { color: red } }");
  assert.equal(expandRightmostIs(".d { & :is(.e, .f) { top: 0 } }"), ".d { & .e, & .f { top: 0 } }");
  const untouched = ".a :is(.b:hover, .c) { color: red }\n.d { top: 0 }";
  assert.equal(expandRightmostIs(untouched), untouched);
});

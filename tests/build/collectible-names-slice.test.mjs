// The Fundamentals name an examiner's card from the Second Printing's collectible list (app/learn/fundamentals.ts). That
// module rides with the mat (the exam's verdict), so it reads the names-only slice (app/data/collectible-names.json,
// scripts/lib/shell-slices.mjs) and the mat does not download the whole list (38 KB gzip) for them.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const full = JSON.parse(readFileSync("content/editions/second-printing/collectible.json", "utf8"));
const names = JSON.parse(readFileSync("app/data/collectible-names.json", "utf8"));

test("the names slice names every collectible card exactly as the full list does", () => {
  assert.deepEqual(names.cards, full.cards.map(({ sourceCatalogId, name }) => ({ sourceCatalogId, name })));
});

test("the Fundamentals read the names slice, never the full collectible list", () => {
  const source = readFileSync("app/learn/fundamentals.ts", "utf8");
  assert.match(source, /^import [^\n]*\.\.\/data\/collectible-names\.json/m);
  assert.doesNotMatch(source, /^import [^\n]*second-printing\/collectible\.json/m);
});

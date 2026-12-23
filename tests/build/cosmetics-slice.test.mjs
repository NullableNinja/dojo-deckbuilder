// Home's first paint reads app/collection/cosmetics.ts, so it reads the cosmetics catalog without the blurbs (a generated
// slice, scripts/lib/shell-slices.mjs), and so does the mat's card face rule. Only the Wardrobe and the card face picker
// show a blurb, and they read it from the full file (app/collection/cosmetic-blurbs.ts).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const full = JSON.parse(readFileSync("content/cosmetics.json", "utf8"));
const slice = JSON.parse(readFileSync("app/data/cosmetics-catalog.json", "utf8"));
const SLOTS = ["cardBacks", "matFrames", "boardTokens", "titles", "cardFaces"];

test("the shell's catalog lists every item of every slot as the full file does, without its blurb", () => {
  for (const slot of SLOTS) assert.deepEqual(slice[slot], full[slot].map(({ blurb: _blurb, ...item }) => item), slot);
  assert.deepEqual(slice.diplomas, full.diplomas);
});

test("the shell's and the mat's readers take the slice; only the blurb lookup reads the full file", () => {
  for (const reader of ["app/collection/cosmetics.ts", "app/cards/card-style-rules.ts"]) assert.match(readFileSync(reader, "utf8"), /^import [^\n]*\.\.\/data\/cosmetics-catalog\.json/m, reader);
  assert.match(readFileSync("app/collection/cosmetic-blurbs.ts", "utf8"), /^import [^\n]*content\/cosmetics\.json/m);
  for (const page of ["app/collection/wardrobe.tsx", "app/cards/card-style-settings.tsx"]) assert.match(readFileSync(page, "utf8"), /cosmeticBlurb\(/, page);
});

// The Collection's phone tab strip (W2-25, then G1): 44px chips, one tablist with the shared keyboard behaviour
// (app/ui/page-tabs.tsx). Its one-row scroller is pinned in tests/collection/pack-counter-first-screen-g1.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../app/collection/collection-page.css", import.meta.url), "utf8");
const page = readFileSync(new URL("../../app/collection/collection-page.tsx", import.meta.url), "utf8");
const phone = css.slice(css.indexOf("@media (max-width: 559px)"));

test("every chip is a 44px target and the strip's height feeds the panel's scroll margin", () => {
  assert.match(phone, /button \{[^}]*min-height: 44px/);
  assert.match(phone, /--pf-strip-height: 56px/);
});

test("the six tabs are still one tablist from the shared PageTabs", () => {
  assert.match(page, /<PageTabs id="collection"[^>]*sticky className="collection-folder">/);
  for (const label of ["Packs", "Supply", "Record", "Unlocks", "Series", "Wardrobe"]) assert.ok(page.includes(`"${label}"`), label);
});

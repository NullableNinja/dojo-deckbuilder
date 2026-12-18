// W2-25 (docs/design/design-study-2026-12.md): on phones under 560px every Collection tab is in sight. The folder strip
// used to show three of six and hide Wardrobe and Series behind ‹ › steps; it now wraps into a 3 x 2 grid of 44px chips,
// the steps are hidden, and the tabs stay one tablist with the shared keyboard behaviour (app/ui/page-tabs.tsx).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../app/collection/collection-page.css", import.meta.url), "utf8");
const page = readFileSync(new URL("../../app/collection/collection-page.tsx", import.meta.url), "utf8");
const phone = css.slice(css.indexOf("@media (max-width: 559px)"));

test("Collection's phone strip wraps every tab into a 3 x 2 grid and hides the steps", () => {
  assert.ok(phone.length > 0, "the under-560px block exists");
  assert.match(phone, /\.collection-folder > \.page-tabs-bar > \.page-tabs-pager \{ display: none; \}/);
  assert.match(phone, /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(phone, /mask-image: none/, "no fade hints at hidden tabs");
});

test("every chip is a 44px target and the strip's height feeds the panel's scroll margin", () => {
  assert.match(phone, /button \{\s*min-height: 44px/);
  assert.match(phone, /--pf-strip-height: 104px/);
});

test("the six tabs are still one tablist from the shared PageTabs", () => {
  assert.match(page, /<PageTabs id="collection"[^>]*sticky className="collection-folder">/);
  for (const label of ["Packs", "Supply", "Record", "Unlocks", "Series", "Wardrobe"]) assert.ok(page.includes(`"${label}"`), label);
});

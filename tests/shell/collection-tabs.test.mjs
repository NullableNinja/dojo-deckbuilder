// The Collection's tabs on phones under 560px: one 44px row of chips that scrolls sideways (G1, the mobile re-score), so
// the Pack Counter's bag is on the first screen. It replaced W2-25's 3 x 2 grid, which took two rows. The ‹ › steps stay
// hidden, and the tabs stay one tablist with the shared keyboard behaviour (app/ui/page-tabs.tsx), which also scrolls
// the chosen tab into view.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../app/collection/collection-page.css", import.meta.url), "utf8");
const page = readFileSync(new URL("../../app/collection/collection-page.tsx", import.meta.url), "utf8");
const phone = css.slice(css.indexOf("@media (max-width: 559px)"));

test("Collection's phone strip is one row of chips that scrolls sideways, without the steps", () => {
  assert.ok(phone.length > 0, "the under-560px block exists");
  assert.match(phone, /\.collection-folder > \.page-tabs-bar > \.page-tabs-pager \{ display: none; \}/);
  assert.match(phone, /grid-auto-flow: column; grid-auto-columns: max-content; grid-template-columns: none;/);
  assert.match(phone, /overflow-x: auto; overscroll-behavior-x: contain;/);
  assert.match(phone, /scroll-snap-align: start;/);
});

test("every chip is a 44px target and the strip's height feeds the panel's scroll margin", () => {
  assert.match(phone, /button \{\s*min-height: 44px/);
  assert.match(phone, /--pf-strip-height: 56px/);
});

test("the six tabs are still one tablist from the shared PageTabs", () => {
  assert.match(page, /<PageTabs id="collection"[^>]*sticky className="collection-folder">/);
  for (const label of ["Packs", "Supply", "Record", "Unlocks", "Series", "Wardrobe"]) assert.ok(page.includes(`"${label}"`), label);
});

test("on a phone the head is one row: the short Merit link, with the renamed cards in the Record tab (G1)", () => {
  assert.match(page, /\{!phone && <ReprintedCardsLink className="collection-earn-link" \/>\}/, "the head keeps them on wider screens");
  assert.match(page, /\{tab === "record" && <>\s*\{phone && <ReprintedCardsLink className="collection-record-reprints" \/>\}/, "a phone finds them in Record");
  assert.match(css, /\.collection-score-short \{ display: none; \}/, "wider screens say Collector score");
  const counter = readFileSync(new URL("../../app/collection/pack-counter.css", import.meta.url), "utf8");
  assert.match(counter, /\.pack-counter-copy \.eyebrow \{ display: none; \}/, "the shell bar already says Collection");
});

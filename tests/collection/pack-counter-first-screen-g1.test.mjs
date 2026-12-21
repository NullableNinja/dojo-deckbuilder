// G1 (mobile rescore plan): on a phone the Pack Counter's bag and its one button share the first screen. The layout rules
// that buy the room: the page head is one row ("Merit ›" on the score row; the renamed-cards list opens from the
// Record tab), the Collection tabs are one row of 44px chips that scrolls sideways, the "Pack Counter" eyebrow is said
// only to screen readers on phones, the wallet chips stay on one line, and the bag also shrinks with a short screen.
// scripts/probes/pack-counter-first-screen.mjs measures the result in a browser.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const counterCss = read("app/collection/pack-counter.css");
const counterPhone = counterCss.slice(counterCss.indexOf("@media (max-width: 700px)"), counterCss.indexOf("@media (max-width: 760px)"));
const counter = read("app/collection/pack-counter.tsx");
const pageCss = read("app/collection/collection-page.css");
const pageTabs = pageCss.slice(pageCss.indexOf("@media (max-width: 559px)"));
const pageHead = pageCss.slice(pageCss.indexOf("@media (max-width: 520px)"));
const page = read("app/collection/collection-page.tsx");
const SR_ONLY = /position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset\(50%\); white-space: nowrap;/;

test("on phones the bag's width is also clamped by the screen's height, never under 150px", () => {
  assert.match(counterPhone, /\.pack-counter-bag \.paper-bag \{ --bag-w: min\(70vw, 260px, 78cqi, max\(150px, \(100dvh - \d+px\) \* \.\d+\)\); \}/);
});

test("on phones the Pack Counter eyebrow is for screen readers only", () => {
  const rule = counterPhone.match(/([^{}]*\.pack-counter-copy \.eyebrow[^{}]*)\{([^}]*)\}/);
  assert.ok(rule, "a phone rule names the eyebrow");
  assert.match(rule[2], SR_ONLY);
  assert.match(counter, /<span className="eyebrow">Pack Counter<\/span>/, "the eyebrow is still in the page");
});

test("on phones the wallet chips stay on one line, short, with the long word kept for screen readers", () => {
  assert.match(counterPhone, /\.pack-counter-wallet \{ flex-wrap: nowrap; \}/);
  assert.match(counterPhone, /\.pack-counter-chip \{ white-space: nowrap; \}/);
  assert.match(counter, /<span><span className="pack-counter-chip-long">Booster <\/span>\{tickets === 1 \? "Ticket" : "Tickets"\}<\/span>/);
  assert.match(counterPhone, /\.pack-counter-chip-long \{[^}]*position: absolute/);
});

test("on phones the Collection tabs are one row of 44px chips that scrolls sideways", () => {
  const row = pageTabs.match(/> \.page-tabs \{([^}]*)\}/)?.[1] ?? "";
  assert.match(row, /display: flex; flex-wrap: nowrap;/);
  assert.match(row, /overflow-x: auto/);
  assert.doesNotMatch(pageTabs, /repeat\(3, minmax\(0, 1fr\)\)/, "no 3 x 2 grid");
  assert.match(pageTabs, /> \.page-tabs button \{\s*flex: 0 0 auto; min-height: 44px;/);
});

test("the page head is one row on phones: Merit › on the score row, renamed cards on the Record tab", () => {
  assert.match(pageHead, /\.collection-heading \{ flex-wrap: nowrap;/);
  assert.match(page, /<span className="collection-earn-long">How <\/span>Merit<span className="collection-earn-long"> is earned<\/span>/);
  assert.match(pageHead, /\.collection-earn-long \{[^}]*clip-path: inset\(50%\)/);
  const heading = page.slice(page.indexOf("function CollectionHeading"), page.indexOf("function PacksTab"));
  assert.doesNotMatch(heading, /ReprintedCardsLink/, "the renamed-cards link left the page head");
  const record = page.slice(page.indexOf('tab === "record"'), page.indexOf('tab === "unlocks"'));
  assert.match(record, /<ReprintedCardsLink /, "it opens from the Record tab");
});

// W2-20, part A (docs/design/design-study-2026-12.md, PACK-2 and COLL-1): the Pack Counter as a game screen on phones.
// The bag is big and centred (min(70vw, ...)), a swipe on it changes series, ‹ 2 / 9 › says where you are and steps
// too, the small-bag radio group stays (arrow keys, aria-checked), and the wallet reads as chips. Presentation only.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const counter = read("app/collection/pack-counter.tsx");
const css = read("app/collection/pack-counter.css");
const phone = css.slice(css.indexOf("@media (max-width: 700px)"));

test("the bag is a swipe target that steps through the series, without turning the Collection tab", () => {
  assert.match(counter, /className="pack-counter-bag" data-pager-ignore=""/);
  assert.match(counter, /swipeDirection\(\{ dx: event\.clientX - start\.x, dy: event\.clientY - start\.y/);
  assert.match(counter, /turnPage\(index, direction, series\.length\)/);
});

test("‹ 2 / 9 › counts the series and steps with named 44px buttons", () => {
  assert.match(counter, /<span className="pack-counter-step-count" aria-hidden="true">\{index \+ 1\} \/ \{total\}<\/span>/);
  assert.match(counter, /aria-label=\{`Previous series: \$\{/);
  assert.match(counter, /aria-label=\{`Next series: \$\{/);
  assert.match(css, /\.pack-counter-step button \{[^}]*min-width: 44px; min-height: 44px;/);
});

test("the radio group of small bags stays, arrow keys and all", () => {
  assert.match(counter, /role="radiogroup" aria-label="Choose a series"/);
  assert.match(counter, /role="radio" data-series=\{entry\.id\} aria-checked=\{entry\.id === chosen\}/);
  assert.match(counter, /ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1/);
});

test("on phones the bag is centred and sized min(70vw, ...), and the wallet is chips", () => {
  assert.match(phone, /\.pack-counter-bag \.paper-bag \{ --bag-w: min\(70vw, 260px, 78cqi, max\(150px, \(100dvh - 560px\) \* \.74\)\); \}/, "a short phone shrinks the bag so its button stays on screen 1 (G1)");
  assert.match(phone, /\.pack-counter-wallet \{ flex-wrap: nowrap; gap: 6px; \}/, "the wallet is one line of chips (G1)");
  assert.match(counter, /<span className="pack-counter-chip is-ticket">/);
  assert.match(counter, /<span className="pack-counter-chip is-cash">/);
  assert.match(css, /\.pack-counter-chip \{[^}]*border-radius: 999px/);
});

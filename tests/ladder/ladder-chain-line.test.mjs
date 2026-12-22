// Auto-continue's bar line (Ladder owner-path pass, #8 and #5): "+N Merit this run", the orders' bouts' pay so far, and
// "Orders: Balanced · edit", the orders in play by their Auto style. The first Auto-continue press starts at once on the
// recommended orders (no form first); the line names them and Edit opens the sheet. Where the bar has no room for the
// line (short portrait and landscape phones) the header's chip carries the total and the Log drawer offers Edit.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const noComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

test("the first press starts on the saved or recommended orders; the sheet opens only from Edit", () => {
  const hook = noComments(read("app/mat/use-auto-continue.ts"));
  assert.match(hook, /press\(\) \{ if \(run\) begin\(run, preference\.orders\); \},/);
  assert.doesNotMatch(hook, /hasOrders|ORDERS_KEY/, "no first-time gate left");
  assert.match(hook, /editOrders\(\) \{ setSheetOpen\(true\); \},/);
  assert.match(read("app/ladder/ladder-orders.ts"), /return \{ orders: defaultOrders\(\), view: "watch" \};|readOrders\(saved\?\.orders\)/, "nothing saved reads as the default orders");
});

test("the bar's line: the run's total from the orders' log, and the orders in play with Edit", () => {
  const split = noComments(read("app/ladder/ladder-chain-split.tsx"));
  assert.match(split, /<p className="chain-split__total"><b>\+\{chainTally\(run\)\.merit\.toLocaleString\("en-US"\)\} Merit<\/b> this run<\/p>/);
  assert.match(split, /<button type="button" className="chain-split__orders" onClick=\{onEditOrders\}>Orders: <b>\{autoStyleById\(orders\.style\)\.name\}<\/b> <span aria-hidden="true">·<\/span> <span className="chain-split__edit">edit<\/span><\/button>/);
  assert.match(split, /<ChainLine run=\{run\} orders=\{run\.orders \?\? chain\.orders\} onEditOrders=\{chain\.editOrders\} \/>/, "the running chain's own orders");
  assert.match(split, /<button type="button" className="button ghost chain-split__log-orders" onClick=\{onEditOrders\}>Edit orders<\/button>/, "and Edit in the Log drawer, on every screen");
});

test("one total on screen at a time; the line's 44px come from the pane, not the page's fit; tokens only", () => {
  const css = noComments(read("app/ladder/ladder-chain-split.css"));
  assert.match(css, /^\.is-chain-split \.field-run-status__tally \{ display: none; \}/m, "the header chip steps aside");
  assert.match(css, /\.chain-split__orders \{[^}]*min-height: 44px;/);
  assert.match(css, /\.chain-split__orders:focus-visible \{ outline: 3px solid var\(--pf-focus\);/);
  const tight = [...css.matchAll(/@media \((?:max-width: 440px\) and \(max-height: 660px\) and \(orientation: portrait|max-width: 1099px\) and \(max-height: 500px\) and \(orientation: landscape)\) \{([\s\S]*?)\n\}/g)];
  assert.equal(tight.length, 2, "the short portrait and the landscape phone blocks");
  for (const [, block] of tight) {
    assert.match(block, /\.is-chain-split \.chain-split__line \{ display: none; \}/);
    assert.match(block, /\.is-chain-split \.field-run-status__tally \{ display: revert; \}/);
  }
  assert.match(css, /^\.chain-split__tape \{ grid-column: 1 \/ -1;/m, "the tape keeps its whole row, so the three controls share the next");
  assert.match(css, /--chain-pane-h: clamp\(244px, calc\(100dvh - 562px\), 460px\)/, "phones: 244 + 562 = 806, the same fit as before the line");
  assert.match(css, /--chain-pane-h: clamp\(420px, calc\(100dvh - 392px\), 600px\)/, "desktop: the line's row comes from the pane");
  for (const rule of css.match(/\.chain-split__(?:line|total|orders|edit|log-orders|log-panel)[^{]*\{[^}]*\}/g)) assert.doesNotMatch(rule, /#[0-9a-f]{3,6}\b|rgb\(|green/i, rule);
});

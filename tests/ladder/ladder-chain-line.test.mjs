// Auto-continue's bar line (Ladder owner-path pass, #8 and #5): "+N Merit this run", the orders' bouts' pay so far, and
// "Orders: Balanced · edit", the orders in play by their Auto style. The first Auto-continue press starts at once on the
// recommended orders (no form first); the line names them and Edit opens the sheet. Where the bar has no room for the
// line (short portrait and landscape phones) the header's chip carries the total and the Log drawer offers Edit.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { autoContinueSource } from "../helpers/mat-source.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const noComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

test("the first press starts on the saved or recommended orders; the sheet opens only from Edit", () => {
  const hook = noComments(autoContinueSource());
  assert.match(hook, /press\(\) \{ if \(run\) begin\(run, preference\.orders\); \},/);
  assert.doesNotMatch(hook, /hasOrders|ORDERS_KEY/, "no first-time gate left");
  assert.match(hook, /editOrders\(\) \{ setSheetOpen\(true\); \},/);
  assert.match(read("app/ladder/ladder-orders.ts"), /return \{ orders: defaultOrders\(\), view: "watch" \};|readOrders\(saved\?\.orders\)/, "nothing saved reads as the default orders");
});

test("the bar's line: the run's total from the orders' log, and the orders in play with Edit", () => {
  const split = noComments(read("app/ladder/ladder-chain-split.tsx"));
  assert.match(split, /<p className="chain-split__total"><b>\+\{formatAmount\(chainTally\(run\)\.merit\)\} Merit<\/b> this run<\/p>/);
  assert.match(split, /<button type="button" className="chain-split__orders" aria-haspopup="dialog" onClick=\{onEditOrders\}>Orders: <b>\{autoStyleById\(orders\.style\)\.name\}<\/b> <span aria-hidden="true">·<\/span> <span className="chain-split__edit">edit<\/span><\/button>/);
  assert.match(split, /<ChainLine run=\{run\} orders=\{chain\.orders\} onEditOrders=\{chain\.editOrders\} \/>/, "the orders the sheet opens on");
  assert.match(split, /<button type="button" className="button ghost chain-split__log-orders" aria-haspopup="dialog" onClick=\{onEditOrders\}>Edit orders<\/button>/, "and Edit in the Log drawer, on every screen");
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
  assert.match(css, /--chain-pane-h: clamp\(244px, calc\(100dvh - 517px\), 408px\)/, "phones: the line off all three terms (562px, less the 45px the one-line run header gives back)");
  assert.match(css, /--chain-pane-h: clamp\(368px, calc\(100dvh - 392px\), 548px\)/, "desktop: the line off all three terms");
  for (const rule of css.match(/\.chain-split__(?:line|total|orders|edit|log-orders|log-panel)[^{]*\{[^}]*\}/g)) assert.doesNotMatch(rule, /#[0-9a-f]{3,6}\b|rgb\(|green/i, rule);
});

/** The pane's height at a viewport height, from its clamp(floor, 100dvh - offset, cap). */
const pane = ({ floor, offset, cap }, height) => Math.min(cap, Math.max(floor, height - offset));
const clampOf = (css, offset) => { const [, floor, cap] = css.match(new RegExp(`--chain-pane-h: clamp\\((\\d+)px, calc\\(100dvh - ${offset}px\\), (\\d+)px\\)`)); return { floor: +floor, offset, cap: +cap }; };

test("the bar never sits lower than before the line, whichever term of the pane's clamp holds (lead's review)", () => {
  const css = noComments(read("app/ladder/ladder-chain-split.css"));
  const LINE = 52; // the line's 44px and the bar's 8px gap
  // The one-line run header (tests/ladder/ladder-chain-run-header.test.mjs) gives back 45-52px above the pane on a
  // portrait phone or tablet (measured: 45 at 360, 47 at 390, 48 at 412, 52 at 820); the pane takes the smallest of them.
  const HEADER_BACK = 45;
  // Before the line: phones clamp(296px, 100dvh - 510px, 460px), desktop clamp(420px, 100dvh - 340px, 600px).
  const sizes = [
    { size: "360x800", height: 800, before: { floor: 296, offset: 510, cap: 460 }, now: clampOf(css, 517), header: HEADER_BACK },
    { size: "390x844", height: 844, before: { floor: 296, offset: 510, cap: 460 }, now: clampOf(css, 517), header: HEADER_BACK },
    { size: "412x915", height: 915, before: { floor: 296, offset: 510, cap: 460 }, now: clampOf(css, 517), header: HEADER_BACK },
    { size: "768x1024", height: 1024, before: { floor: 296, offset: 510, cap: 460 }, now: clampOf(css, 517), header: HEADER_BACK },
    { size: "820x1180", height: 1180, before: { floor: 296, offset: 510, cap: 460 }, now: clampOf(css, 517), header: HEADER_BACK },
    { size: "1024x768", height: 768, before: { floor: 420, offset: 340, cap: 600 }, now: clampOf(css, 392), header: 0 },
    { size: "1280x800", height: 800, before: { floor: 420, offset: 340, cap: 600 }, now: clampOf(css, 392), header: 0 },
    { size: "1366x768", height: 768, before: { floor: 420, offset: 340, cap: 600 }, now: clampOf(css, 392), header: 0 },
    { size: "1440x900", height: 900, before: { floor: 420, offset: 340, cap: 600 }, now: clampOf(css, 392), header: 0 },
  ];
  for (const { size, height, before, now, header } of sizes) {
    // Where the bar ends, against where it ended before the line: never lower.
    const moved = pane(now, height) + LINE - header - pane(before, height);
    assert.ok(moved <= 0, `${size}: the bar ends ${moved}px lower than before the line`);
    if (!header) assert.equal(moved, 0, `${size}: the pane gives up exactly the line, so the bar ends where it did`);
  }
});

test("Edit mid-chain: the loop holds while the sheet is open, and new orders take over from the next bout", () => {
  const hook = noComments(autoContinueSource());
  assert.match(hook, /if \(!run \|\| !running \|\| reel \|\| !visible \|\| failed \|\| sheetOpen\) return;/, "the loop waits on the open sheet");
  assert.match(hook, /\}, \[run, running, reel, visible, failed, handBack, sheetOpen\]\);/);
  assert.match(hook, /if \(!running\) begin\(run, orders\);\n\s*else if \(pendingStep\.current\) ordersNext\.current = orders;\n\s*else save\(withOrders\(run, orders\)\);/, "a bout in its reel is never dropped");
  assert.match(hook, /if \(ordersNext\.current\) \{ finished = withOrders\(finished, ordersNext\.current\); ordersNext\.current = null; \}/, "applied once that bout is filed");
  assert.match(hook, /orders: \(running && \(ordersNext\.current \?\? run\?\.orders\)\) \|\| preference\.orders,/, "the sheet opens on the running chain's orders");
});

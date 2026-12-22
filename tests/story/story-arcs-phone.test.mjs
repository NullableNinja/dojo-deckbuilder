// Story's case picker and receipt on a phone (mobile app-feel #1): the page does not scroll, the one primary action is
// pinned in the layout at the foot, and coming back to the picker keeps your place.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const arcs = read("app/story/story-arcs-phone.css");
const receipt = read("app/story/story-receipt-phone.css");

test("the picker's page is the scroller, sized between the top bar and PLAY; the act line heads it", () => {
  assert.match(read("app/story/story-arc.tsx"), /import "\.\/story-arcs-phone\.css";/, "loaded with the picker, never in the shell");
  assert.match(arcs, /\.saga-page:has\(> \.saga-arcs\) \{\n\s*height: calc\(100dvh - var\(--saga-chrome-top\) - var\(--saga-chrome-bottom\) - var\(--pf-fab-overhang, 0px\)\);/);
  assert.match(arcs, /\.saga-page \.saga-arcs-head > \.saga-act-nav \{\n\s*position: sticky; top: 0;/);
});

test("the Night Shift footer follows the case inside the scroller, never tucked under the Play row", () => {
  assert.match(arcs, /\.saga-page:has\(> \.saga-arcs\) > \.saga-footer \{ margin: 0 auto; padding-top: 12px; padding-bottom: 16px; \}/);
});

test("the Play row is pinned at the picker's foot, in the layout, even when the case is short", () => {
  assert.match(arcs, /\.saga-page \.saga-arcs \{ display: flex; flex-direction: column; gap: 14px; min-height: 100%;/);
  assert.match(arcs, /\.saga-page \.saga-arcs > \.saga-sheet-actions\.is-docked \{ position: sticky; bottom: 0;[^}]*margin: auto calc\(-1 \* var\(--saga-gutter\)\) 0; \}/);
});

test("coming back to the picker finds it where it was", () => {
  const arc = read("app/story/story-arc.tsx");
  assert.match(arc, /useStoryScrollMemory\(pickerRef, pageScroller, "entry:sagaArcsScroll"\);/);
  assert.match(read("app/shell/routing.ts"), /const routeState = \(transient = false\) => \(transient \? \{ ddbTransientRoute: true \} : \{ ddbRoute: true \}\);/, "a new entry carries its routing marker only (tests/shell/route-state-entries.test.mjs)");
  assert.match(read("app/story/story-scroll-memory.ts"), /window\.history\.replaceState\(\{ \.\.\.\(window\.history\.state \?\? \{\}\), \[key\]: Math\.round\(frame\.scrollTop\) \}/);
});

test("the receipt scrolls in its screen and its actions are pinned at the paper's foot", () => {
  assert.match(read("app/story/story-receipt.tsx"), /import "\.\/story-receipt-phone\.css";/);
  assert.match(receipt, /\.saga-page\.is-board main\.saga-screen\.is-receipt:has\(> \.saga-receipt\) \{\n\s*height: calc\(100dvh/, "the receipt's screen only: the arc finale keeps its own room");
  assert.doesNotMatch(receipt, /main\.saga-screen\.is-receipt \{/, "never the bare .is-receipt the finale shares");
  assert.match(receipt, /\.saga-page\.is-board \.saga-receipt > \.saga-sheet-actions\.is-docked \{ position: sticky; bottom: 0;/);
});

test("shell:check holds the picker to it", () => {
  const check = read("scripts/check/phone-screens.mjs");
  assert.match(check, /checked \+= await checkStoryPicker\(browser, base, failures\);/);
  assert.match(check, /the case runs \$\{-fit\.endGap\}px under the Play row/);
});

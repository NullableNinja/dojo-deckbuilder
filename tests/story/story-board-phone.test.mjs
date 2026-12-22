// The Story board on a phone (mobile app-feel #1): a short head with a goal chip, sheets that keep the peg's square in
// view, and Back to the board finding the map where it was.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const strip = read("app/story/story-strip.tsx");
const board = read("app/story/story-board.tsx");
const css = read("app/story/story-board-phone.css");

test("the goal and the gate fold behind one chip in the head on a phone; elsewhere they stay open", () => {
  assert.match(strip, /import "\.\/story-board-phone\.css";/, "the board's phone sheet loads with the board, never in the shell");
  assert.match(strip, /className=\{`saga-goal-chip[^`]*`\} aria-expanded=\{goalOpen\} aria-controls=\{goalId\}/);
  assert.match(strip, /<p id=\{goalId\} className=\{`saga-goal/);
  assert.match(css, /^\.saga-goal-chip, \.saga-goal-lap \{ display: none; \}/m, "off a phone the chip is not there");
  assert.match(css, /\.saga-page\.is-board \.saga-strip:not\(\.is-goal-open\) > \.saga-goal \{ display: none; \}/);
  assert.match(css, /\.saga-page\.is-board \.saga-goal-chip \{\n\s*display: inline-flex;[^}]*min-height: 44px;/, "a 44px target");
  assert.match(css, /\.saga-page\.is-board \.saga-goal-chip > span:first-child \{\n\s*padding: 3px 8px; white-space: normal;/, "two lines, never an ellipsis: the gate is always readable");
  assert.doesNotMatch(css, /font-size: (?:[0-9]|1[01])px/, "nothing under the 12px floor");
});

test("a sheet over the map leaves the peg's square in view; sideways it takes the dock's column", () => {
  assert.match(board, /usePegAboveSheets\(boardRef, pegY\);/);
  assert.match(board, /const upright = useMediaQuery\(UPRIGHT_PHONE\);/, "upright phones only: a tablet or desktop board is left as it was");
  assert.match(board, /sheet\.style\.setProperty\("--saga-sheet-cap", `\$\{Math\.max\(160, Math\.floor\(window\.innerHeight - view\.top - Math\.min\(MAP_BAND, view\.height\)\)\)\}px`\);/, "the cap is measured from the map's own top");
  assert.match(board, /if \(held\) \{ held = false; frame\.style\.removeProperty\("padding-bottom"\); centre\(frame\.clientHeight\); \}/, "a closed sheet re-centres on the peg");
  assert.match(board, /observer\.observe\(screen, \{ childList: true \}\);\n\s*observer\.observe\(screen, \{ subtree: true, attributes: true, attributeFilter: \["open"\] \}\);/, "only the sheets coming, going, opening and closing");
  assert.match(css, /\.saga-page\.is-board :is\(\.saga-sheet, \.saga-sheet-paper\) \{ max-height: min\(calc\(100dvh - var\(--pf-mobile-header-space, 0px\) - 240px\), var\(--saga-sheet-cap, 100dvh\)\); \}/);
  assert.match(css, /\.saga-page\.is-board \.saga-sheet \{ width: max\(260px, 42%\);/, "exactly the dock column's width");
  assert.match(css, /\.saga-page\.is-board \.saga-sheet \.saga-sheet-actions\.is-docked \{/, "a board sheet's docked actions only: the receipt's bar stays centred");
});

test("Back to the board finds the map where it was; a new visit centres on the peg", () => {
  assert.match(board, /const MAP_STATE = "entry:sagaMapScroll";/);
  assert.match(read("app/shell/routing.ts"), /const routeState = \(transient = false\) => \(transient \? \{ ddbTransientRoute: true \} : \{ ddbRoute: true \}\);/, "a new entry carries its routing marker only (tests/shell/route-state-entries.test.mjs)");
  assert.match(board, /if \(!restored\.current && saved\?\.peg === pegAt\) \{ restored\.current = true; return holdScroll\(frame, \(\) => element\.offsetTop \+ saved\.top\); \}/);
  assert.match(board, /top: Math\.round\(frame\.scrollTop - board\.offsetTop\)/, "kept from the board's own top, so the overview above it cannot shift it");
});

test("shell:check plays a run on upright phones and checks the board's screen", () => {
  const check = read("scripts/check/phone-screens.mjs");
  assert.match(check, /checked \+= await checkStoryBoard\(browser, base, failures\);/);
  assert.match(check, /the peg's square is hidden by the sheet/);
  assert.match(check, /a short head is at most 100px/);
});

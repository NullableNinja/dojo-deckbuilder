// Design study W2-06: on a phone held upright the Field Agent ID card is a bottom sheet. Its drag handle closes it by a
// drag down or a tap (the handle is a real button); Escape, the focus trap and the return to the badge stay the dialog's.
// The card reads who you are, then where you go (Settings · Packs · Saves), then how far to the next level.
// scripts/check/shell-check.mjs taps and drags the handle in a browser at 320 and 390.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SHEET_CLOSE_DISTANCE, sheetDragOutcome } from "../../app/ui/sheet-drag.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("letting go of the handle: a tap closes, a long drag closes, a short drag snaps back", () => {
  assert.equal(sheetDragOutcome(0, false), "tap");
  assert.equal(sheetDragOutcome(SHEET_CLOSE_DISTANCE, true), "close");
  assert.equal(sheetDragOutcome(SHEET_CLOSE_DISTANCE - 1, true), "stay");
  assert.equal(SHEET_CLOSE_DISTANCE, 90);
});

test("the handle is a pointer target only; the × is the one labelled close for the keyboard and screen readers", () => {
  const card = read("app/platform/agent-card.tsx");
  assert.match(card, /<button type="button" className="agent-card-handle" tabIndex=\{-1\} aria-hidden="true" \{\.\.\.handle\}>/);
  assert.equal(card.match(/aria-label="Close your ID card"/g)?.length, 1, "one control named Close: the ×");
  assert.match(card, /const handle = useSheetDrag\(ref, props\.onClose\);/);
  assert.match(card, /useModalDialog\(ref, props\.open\);/, "Escape and the return to the badge are kept");
  assert.match(card, /onKeyDown=\{\(event\) => trapTab\(event, ref\.current\)\}/, "the focus trap is kept");
});

test("identity, then Settings · Packs · Saves, then the meter, then the account", () => {
  const card = read("app/platform/agent-card.tsx");
  const front = card.slice(card.indexOf("function FrontC("));
  const at = ["agent-card-id", "<QuickRow", "<LevelMeter state={props.career} simple />", "<AccountStripButton"].map((mark) => front.indexOf(mark));
  assert.ok(at.every((place, index) => place > 0 && (index === 0 || place > at[index - 1])), `order ${at}`);
});

test("only an upright phone gets the sheet; the handle is 44px tall, and the rise honours reduced motion", () => {
  const css = read("app/platform/agent-card.css");
  assert.match(css, /\.agent-card-handle \{ display: none; \}/);
  const sheet = css.slice(css.indexOf("@media (max-width: 599px) {"));
  assert.match(sheet, /\.agent-card \{ inset: auto 0 0 0; width: 100%;/);
  assert.match(sheet, /\.agent-card-handle \{[^}]*width: 88px; height: 44px;/);
  assert.match(css, /@media \(max-width: 599px\) and \(prefers-reduced-motion: no-preference\) \{\s*:root:not\(\[data-motion="reduced"\]\) \.agent-card\[open\] \{ animation: pf-sheet-rise/);
  assert.doesNotMatch(sheet.slice(0, sheet.indexOf("@keyframes")), /#[0-9a-f]{3,8}\b|--pf-guard/i, "tokens only, no green");
});

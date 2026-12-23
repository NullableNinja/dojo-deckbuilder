// The Thumb Tabs bar steps aside while a phone's on-screen keyboard is up (app/shell/keyboard-open.ts, the lead's shell
// decision): a text field focused and the visual viewport clearly shorter than the window. Not for a pinch zoom, a
// button, a read-only field or a browser bar's small move; the bar's space stays reserved and reduced motion slides
// nothing.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { isTextEntry, keyboardOpen, KEYBOARD_MIN_PX } from "../../app/shell/keyboard-open.ts";

const view = ({ field = { tagName: "INPUT", type: "search" }, shorter = 320, scale = 1, visual = true } = {}) => ({
  innerHeight: 800, visualViewport: visual ? { height: 800 - shorter, scale } : null, document: { activeElement: field },
});

test("a focused text field and a much shorter visual viewport is the keyboard", () => {
  assert.equal(keyboardOpen(view()), true);
  assert.equal(keyboardOpen(view({ field: { tagName: "TEXTAREA" } })), true);
  assert.equal(keyboardOpen(view({ field: { tagName: "DIV", isContentEditable: true } })), true);
});

test("anything else is not: no field, a button or checkbox, read-only, a browser bar's move, a pinch zoom", () => {
  assert.equal(keyboardOpen(view({ field: null })), false);
  assert.equal(keyboardOpen(view({ field: { tagName: "BUTTON" } })), false);
  assert.equal(keyboardOpen(view({ field: { tagName: "INPUT", type: "checkbox" } })), false);
  assert.equal(keyboardOpen(view({ field: { tagName: "INPUT", type: "text", readOnly: true } })), false);
  assert.equal(keyboardOpen(view({ shorter: KEYBOARD_MIN_PX })), false, "a browser bar hiding moves less than this");
  assert.equal(keyboardOpen(view({ scale: 2 })), false);
  assert.equal(keyboardOpen(view({ visual: false })), false);
  assert.equal(isTextEntry({ tagName: "INPUT" }), true, "an input with no type is a text input");
});

test("the bar marks itself, steps out of sight and the tab order, and slides only with motion on", () => {
  assert.match(readFileSync(new URL("../../app/shell/shell-bar.tsx", import.meta.url), "utf8"), /<nav className="shell-bar" aria-label="Main" data-keyboard=\{keyboard \|\| undefined\}>/);
  const css = readFileSync(new URL("../../app/shell/shell.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.shell-bar\[data-keyboard\] \{ transform: translateY\(100%\); visibility: hidden; \}/, "transform and visibility: its space stays, nothing reflows");
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\n\s*\.shell-bar \{ transition:/);
  assert.doesNotMatch(css, /\.shell-bar\[data-keyboard\] \{[^}]*display: none/);
});

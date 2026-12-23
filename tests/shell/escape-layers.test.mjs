// Nested dialogs: the innermost open one owns Escape (app/shell/escape-layers.ts), run against a stand-in window that
// dispatches keydown to its listeners in the order they were added, as a browser does. The Acquisition Desk and the
// card inspector both close through it; the browser proof is scripts/check/desk-market.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const listeners = [];
globalThis.window = {
  addEventListener: (type, listener) => { if (type === "keydown") listeners.push(listener); },
  removeEventListener: (type, listener) => { const at = listeners.indexOf(listener); if (at >= 0) listeners.splice(at, 1); },
};
/** One key press, delivered to every keydown listener; returns whether a handler took it (preventDefault). */
function press(key) {
  const event = { key, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  for (const listener of listeners.slice()) listener(event);
  return event.defaultPrevented;
}

const { openEscapeLayer } = await import("../../app/shell/escape-layers.ts");

/** A dialog that opens a layer and closes (releasing it) when its close runs, as the desk and the inspector do. */
function dialog(name, closed) {
  let release = () => {};
  const close = () => { closed.push(name); release(); };
  release = openEscapeLayer(close);
  return { close };
}

test("Escape closes only the innermost dialog; the next Escape closes the one under it", () => {
  const closed = [];
  dialog("desk", closed);
  dialog("inspector", closed);
  assert.equal(press("Escape"), true, "the key is marked as used");
  assert.deepEqual(closed, ["inspector"], "the desk stays open under the inspector");
  press("Escape");
  assert.deepEqual(closed, ["inspector", "desk"]);
  assert.equal(listeners.length, 0, "with no layer open, nothing listens");
  assert.equal(press("Escape"), false, "and Escape is left to the page");
});

test("a layer closed some other way (its X, a tap outside) hands Escape back to the one under it", () => {
  const closed = [];
  dialog("desk", closed);
  const inspector = dialog("inspector", closed);
  inspector.close();
  press("Escape");
  assert.deepEqual(closed, ["inspector", "desk"]);
});

test("other keys pass through, and a release twice changes nothing", () => {
  const closed = [];
  const release = openEscapeLayer(() => closed.push("sheet"));
  assert.equal(press("Enter"), false);
  release();
  release();
  assert.equal(listeners.length, 0);
  assert.deepEqual(closed, []);
});

test("the desk and the card inspector close on Escape only through an escape layer", () => {
  for (const path of ["app/mat/mat-ascend-desk.tsx", "app/cards/inspector-dialog.ts"]) {
    const source = readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
    assert.match(source, /openEscapeLayer\(/, `${path} opens an escape layer`);
    assert.doesNotMatch(source, /key === "Escape"/, `${path} keeps no Escape listener of its own`);
  }
});

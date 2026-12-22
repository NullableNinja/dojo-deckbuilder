// A page counts as used after a real key, pointer or click (A11Y-D28): a screen reader in browse mode activates a
// control with a click alone, so a click must count, or focus would still drop to <body> for that player.
import { test } from "node:test";
import assert from "node:assert/strict";

const listeners = new Map();
globalThis.window = {
  addEventListener: (type, listener) => listeners.set(type, listener),
  removeEventListener: (type) => listeners.delete(type),
};
const { landFocus } = await import("../../app/ui/focus-landing.ts");

/** A page whose focus fell to <body>, with a heading to land on. */
function droppedPage() {
  const body = { tag: "body" };
  const heading = { focused: false, focus() { this.focused = true; } };
  return { doc: { activeElement: body, body }, heading };
}

test("before any real input, focus is left where the browser put it; a click from a screen reader counts as use", () => {
  assert.deepEqual([...listeners.keys()].sort(), ["click", "keydown", "pointerdown"]);
  const fresh = droppedPage();
  assert.equal(landFocus(fresh.heading, fresh.doc), false, "an untouched page keeps its focus");
  listeners.get("click")({ isTrusted: false });
  assert.equal(landFocus(fresh.heading, fresh.doc), false, "a click the app made itself does not count");
  listeners.get("click")({ isTrusted: true });
  const used = droppedPage();
  assert.equal(landFocus(used.heading, used.doc), true, "a real click (NVDA browse mode) does");
  assert.equal(used.heading.focused, true);
  assert.equal(listeners.size, 0, "listening stops once the page is used");
});

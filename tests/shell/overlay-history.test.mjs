// The history entries the Desk and the ID card hold while open (app/shell/overlay-history.ts), run against a stand-in browser
// history whose popstate arrives a task later, as real browsers deliver it after history.back() and forward().
import assert from "node:assert/strict";
import test from "node:test";

const tasks = [];
const listeners = [];
let entries;
let index;
globalThis.window = {
  addEventListener: (type, listener) => { if (type === "popstate") listeners.push(listener); },
  removeEventListener: (type, listener) => { const at = listeners.indexOf(listener); if (at >= 0) listeners.splice(at, 1); },
  setTimeout: (task) => tasks.push(task),
  history: {
    get state() { return entries[index].state; },
    pushState(state, _title, url) { entries.splice(index + 1); entries.push({ state, url: String(url) }); index += 1; },
    replaceState(state, _title, url) { entries[index] = { state, url: String(url ?? entries[index].url) }; },
    back() { tasks.push(() => { if (index > 0) { index -= 1; listeners.slice().forEach((listener) => listener({})); } }); },
    forward() { tasks.push(() => { if (index < entries.length - 1) { index += 1; listeners.slice().forEach((listener) => listener({})); } }); },
  },
  get location() { const url = entries[index].url; return { href: url, hash: url.slice(url.indexOf("#")) }; },
};
const settle = () => { while (tasks.length) tasks.shift()(); };
const here = () => window.location.hash;
const marks = () => entries.map((entry) => entry.state?.paperFuOverlay ?? null);

const { holdOverlayEntry, skipStaleOverlayEntries } = await import("../../app/shell/overlay-history.ts");
const { navigate } = await import("../../app/shell/routing.ts");
skipStaleOverlayEntries();

const overlays = [];
/** A fresh tab on #home; any overlay a failed test left open is closed first. */
const start = () => {
  for (const each of overlays) each.close();
  entries = [{ state: null, url: "https://dojo.test/#home" }]; index = 0; tasks.length = 0;
};
/** An overlay as companion-app.tsx wires it: open holds an entry, Back runs close, closing in place releases it. */
function overlay(id) {
  let release = null;
  const shown = {
    // Back runs close; the hook's effect cleanup then releases the hold, as React does once `open` turns false.
    open() { release = holdOverlayEntry(id, () => shown.close()); },
    close() { release?.(); release = null; },
    get isOpen() { return release !== null; },
  };
  overlays.push(shown);
  return shown;
}

test("Forward reaches a page that was opened from the Desk, after Back left it", () => {
  start();
  const desk = overlay("desk");
  desk.open(); settle();
  // A Desk tile: the page is navigated to and the Desk closes in the same handler.
  navigate({ page: "cards" }); desk.close(); settle();
  assert.equal(here(), "#cards");
  window.history.back(); settle();
  assert.equal(here(), "#home", "Back leaves the page");
  window.history.forward(); settle();
  assert.equal(here(), "#cards", "Forward returns to it");
  assert.deepEqual(marks(), [null, null], "no dead Desk entry is left in history");
});

test("the Desk's 'Sign in' row (Desk closes, ID card opens in one commit) leaves no dead entry for Back", () => {
  start();
  const desk = overlay("desk");
  const card = overlay("agent-card");
  desk.open(); settle();
  // React runs the Desk's cleanup before the card's effect in the same commit.
  desk.close(); card.open(); settle();
  assert.equal(marks().filter(Boolean).length, 1, "one entry is held, by the open ID card");
  window.history.back(); settle();
  assert.equal(card.isOpen, false, "Back closes the ID card");
  assert.equal(index, 0, "and lands on the page's own entry");

  start();
  desk.open(); settle();
  desk.close(); card.open(); settle();
  card.close(); settle();
  assert.equal(index, 0, "closing the card with its X lands on the page's own entry, so the next Back leaves the page");
});

test("an overlay closed in place still drops its entry, and Back still closes an open one", () => {
  start();
  const desk = overlay("desk");
  desk.open(); settle();
  assert.deepEqual(marks(), [null, "desk"]);
  desk.close(); settle();
  assert.equal(index, 0);
  desk.open(); settle();
  window.history.back(); settle();
  assert.equal(desk.isOpen, false);
  assert.equal(index, 0);
});

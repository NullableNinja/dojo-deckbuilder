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
  get location() { const url = entries[index].url; return { href: url, hash: url.slice(url.indexOf("#")), pathname: "/", search: "" }; },
};
const settle = () => { while (tasks.length) tasks.shift()(); };
const here = () => window.location.hash;
const marks = () => entries.map((entry) => entry.state?.paperFuOverlay ?? null);

const { holdOverlayEntry, skipStaleOverlayEntries } = await import("../../app/shell/overlay-history.ts");
const { navigate, replaceRoute } = await import("../../app/shell/routing.ts");
const { cardEntry } = await import("../../app/mat/card-route-history.ts");
const { leaveSaveLink, savesSheetHoldsBack } = await import("../../app/platform/save-link.ts");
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

test("a replace while a sheet lets go lands on the page's own entry", () => {
  start();
  navigate({ page: "playtest", format: "quick-duel" }); settle();
  const sheet = overlay("play-sheet");
  sheet.open(); settle();
  // Play's Game sheet: picking a format runs onMode, then close(), then the setup's replaceRoute effect, in one task.
  sheet.close(); replaceRoute({ page: "playtest", format: "tag-team" }); settle();
  const behind = entries.slice(0, index + 1);
  assert.deepEqual(behind.map((entry) => entry.url.slice(entry.url.indexOf("#"))), ["#home", "#play/tag-team"], "the replace rewrote the page's own entry");
  assert.deepEqual(behind.map((entry) => entry.state?.paperFuOverlay ?? null), [null, null], "no overlay mark is left behind Back");
  window.history.back(); settle();
  assert.equal(here(), "#home", "Back leaves Play instead of flipping the format back");
});

test("Back from a card opened over the mat's Desk closes the card, then the Desk", () => {
  start();
  navigate({ page: "playtest", format: "quick-duel" }); settle();
  const desk = overlay("mat-desk");
  desk.open(); settle();
  const card = cardEntry();
  card.open({ page: "cards", cardId: "DDB-STA-001" });
  window.history.back(); settle();
  assert.equal(card.left(), true, "the card closes");
  assert.equal(desk.isOpen, true, "the Desk stays open");
  window.history.back(); settle();
  assert.equal(desk.isOpen, false, "the next Back closes the Desk");
  assert.equal(here(), "#play/quick-duel", "and the mat's address stays");
});

test("two sheets with different ids never take each other's entry", () => {
  start();
  const menu = overlay("mat-menu");
  const log = overlay("mat-log");
  menu.open(); settle();
  log.open(); settle();
  assert.deepEqual(marks(), [null, "mat-menu", "mat-log"]);
  window.history.back(); settle();
  assert.equal(log.isOpen, false);
  assert.equal(menu.isOpen, true);
  window.history.back(); settle();
  assert.equal(menu.isOpen, false);
  assert.equal(index, 0);
});

test("Back after loading a save from a #save/<code> link does not offer that save again", () => {
  start();
  navigate({ page: "save", code: "PFP1.scanned" }); settle();
  // ProfileSave opens its sheet on the scanned code by itself, holding an entry only if savesSheetHoldsBack says so.
  const sheet = overlay("file-sheet:saves");
  if (savesSheetHoldsBack("PFP1.scanned")) { sheet.open(); settle(); }
  // "Load it": the address is rewritten to #save, then the page reloads (which only drops this page's listeners).
  leaveSaveLink();
  assert.equal(here(), "#save");
  window.history.back(); settle();
  assert.equal(here(), "#home", "Back leaves Your saves instead of landing on the scanned link");
});

test("the saves sheet opened by a tap still holds a Back entry", () => {
  assert.equal(savesSheetHoldsBack(undefined), true);
  assert.equal(savesSheetHoldsBack("PFP1.scanned"), false);
});

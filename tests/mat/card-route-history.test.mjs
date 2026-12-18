// The one history entry a card Dossier holds while it is open over a mat (app/mat/card-route-history.ts), run against a
// stand-in browser history whose popstate arrives a task later, as real browsers deliver it after history.back().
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

const { cardEntry } = await import("../../app/mat/card-route-history.ts");
const { navigate } = await import("../../app/shell/routing.ts");

const CARD_A = { page: "cards", edition: "second-printing", cardId: "DDB-LOC-CORE-047" };
const CARD_B = { page: "cards", edition: "second-printing", cardId: "DDB-LOC-CORE-037" };
/** A tab whose history is `hashes`, standing on the last one. */
const start = (...hashes) => {
  entries = hashes.map((hash) => ({ state: null, url: `https://dojo.test/${hash}` }));
  index = entries.length - 1; tasks.length = 0;
};

test("a card opened over a match at #play/quick-duel gets its own entry, and Back closes it without leaving the match", () => {
  start("#home", "#play/quick-duel");
  const entry = cardEntry();
  entry.open(CARD_A);
  assert.equal(here(), "#cards/second-printing/DDB-LOC-CORE-047");
  assert.equal(entries.length, 3, "the mat's own entry is kept under the card's");
  window.history.back(); settle();
  assert.equal(here(), "#play/quick-duel");
  assert.equal(entry.left(), true, "the Dossier is told to close");
});

test("closing the card with × returns to the exact match address and leaves no dead entry", () => {
  start("#home", "#play/quick-duel");
  const entry = cardEntry();
  entry.open(CARD_A);
  entry.close(); settle();
  assert.equal(here(), "#play/quick-duel");
  assert.equal(index, 1);
  assert.equal(entry.left(), false, "its own step back is not mistaken for a Back gesture");
  window.history.back(); settle();
  assert.equal(here(), "#home", "one Back leaves the match, with no #play detour");
});

test("turning to another card replaces the Dossier's entry", () => {
  start("#home", "#play/quick-duel");
  const entry = cardEntry();
  entry.open(CARD_A);
  entry.open(CARD_B);
  assert.equal(entries.length, 3);
  assert.equal(here(), "#cards/second-printing/DDB-LOC-CORE-037");
  entry.close(); settle();
  assert.equal(here(), "#play/quick-duel");
});

test("a mat on another page gets the same entry", () => {
  start("#home", "#fundamentals");
  const entry = cardEntry();
  entry.open(CARD_A);
  window.history.back(); settle();
  assert.equal(here(), "#fundamentals");
  assert.equal(entry.left(), true);
});

test("a close after a page opened from the Dossier steps nowhere", () => {
  start("#home", "#play/quick-duel");
  const entry = cardEntry();
  entry.open(CARD_A);
  navigate({ page: "home" });
  const at = index;
  entry.close(); settle();
  assert.equal(here(), "#home");
  assert.equal(index, at);
});

test("opening when the address already is that card adds nothing and closing steps nowhere", () => {
  start("#home", "#cards/second-printing/DDB-LOC-CORE-047");
  const entry = cardEntry();
  entry.open(CARD_A);
  assert.equal(entries.length, 2);
  entry.close(); settle();
  assert.equal(index, 1);
  assert.equal(here(), "#cards/second-printing/DDB-LOC-CORE-047");
});

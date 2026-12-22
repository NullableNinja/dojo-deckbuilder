// Each history entry keeps its own state (#499 review): a new page starts with its routing marker only, so it never
// inherits another page's scroll (the Story picker's, the Story map's, a PfScreen's) or an open sheet's mark, and Back
// finds each entry's own state again.
import test from "node:test";
import assert from "node:assert/strict";

/** A browser history in miniature: entries with state and hash, push, replace and back. */
function fakeWindow(hash) {
  const entries = [{ state: null, hash }];
  let at = 0;
  const history = {
    get state() { return entries[at].state; },
    pushState(state, _title, next) { entries.splice(at + 1); entries.push({ state, hash: next ?? entries[at].hash }); at += 1; },
    replaceState(state, _title, next) { entries[at] = { state, hash: next ?? entries[at].hash }; },
    back() { at -= 1; },
  };
  return { history, location: { get hash() { return entries[at].hash; }, get href() { return `https://example.test/${entries[at].hash}`; } } };
}

test("a pushed page never inherits the scroll of the page before; Back restores that page's own", async () => {
  globalThis.window = fakeWindow("#campaigns/story");
  try {
    const { navigate } = await import("../../app/shell/routing.ts");
    window.history.replaceState({ ddbRoute: true, "entry:sagaArcsScroll": 150, "entry:pfScreenScroll": 80 }, "", "#campaigns/story");
    navigate({ page: "home" });
    assert.deepEqual(window.history.state, { ddbRoute: true }, "the new page starts with its routing marker only");
    window.history.back();
    assert.equal(window.location.hash, "#campaigns/story");
    assert.equal(window.history.state["entry:sagaArcsScroll"], 150, "Back finds the picker's own scroll");
    assert.equal(window.history.state["entry:pfScreenScroll"], 80);
  } finally {
    delete globalThis.window;
  }
});

test("a page opened from a sheet takes over the sheet's entry without its mark or its page's scroll", async () => {
  globalThis.window = fakeWindow("#campaigns/story");
  try {
    const { navigate } = await import("../../app/shell/routing.ts");
    window.history.replaceState({ ddbRoute: true, "entry:sagaArcsScroll": 150, paperFuOverlay: "sheet" }, "", "#campaigns/story");
    navigate({ page: "home" });
    assert.equal(window.location.hash, "#home");
    assert.deepEqual(window.history.state, { ddbRoute: true });
  } finally {
    delete globalThis.window;
  }
});

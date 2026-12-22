// One move by the browser (a link, Back, a typed address) fires BOTH popstate and hashchange. The shell heard it twice,
// and the second commit cut short the wait for a lazy page's heading, so the page was never announced (A11Y-D25, the
// #434 review). app/shell/routing.ts tells a browser move once; a navigate() to the current route still tells it.
import test from "node:test";
import assert from "node:assert/strict";
import { navigate, subscribeToRoute } from "../../app/shell/routing.ts";

test("a hash change heard as popstate and hashchange reaches the shell once; a real move each time", () => {
  const handlers = {};
  const location = { hash: "#home" };
  globalThis.window = {
    location,
    history: { state: null, pushState: (_state, _title, hash) => { location.hash = hash; }, replaceState: (_state, _title, hash) => { location.hash = hash; } },
    addEventListener: (type, run) => { handlers[type] = run; },
  };
  try {
    const heard = [];
    subscribeToRoute((route) => heard.push(route.page));
    location.hash = "#collection";
    handlers.popstate();
    handlers.hashchange();
    assert.deepEqual(heard, ["collection"], "one link or Back: one move");
    location.hash = "#cards";
    handlers.hashchange();
    handlers.popstate();
    assert.deepEqual(heard, ["collection", "cards"], "the next move is still heard");
    navigate({ page: "cards" });
    assert.deepEqual(heard, ["collection", "cards", "cards"], "the app asking for the page it is on still tells the shell");
    location.hash = "#collection";
    handlers.popstate();
    assert.deepEqual(heard, ["collection", "cards", "cards", "collection"]);
  } finally {
    delete globalThis.window;
  }
});

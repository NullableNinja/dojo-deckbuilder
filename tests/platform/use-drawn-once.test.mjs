// useDrawnOnce (app/platform/use-drawn-once.ts): a random default drawn once per mounted component and never during a
// render. A render React sets aside draws nothing; StrictMode's second effect run reuses the first draw; a new mount
// draws again.
import "../helpers/tsx-hooks.mjs";
import assert from "node:assert/strict";
import test from "node:test";

const { useDrawnOnce } = await import("../../app/platform/use-drawn-once.ts");

/** A host whose hook state persists across renders; layout effects run when `commit` says so, `twice` like StrictMode. */
function host(render) {
  const slots = [];
  let cursor = 0;
  let effects = [];
  const runtime = {
    useState(initial) { const at = cursor++; if (!(at in slots)) slots[at] = { value: typeof initial === "function" ? initial() : initial }; const slot = slots[at]; return [slot.value, (next) => { slot.value = typeof next === "function" ? next(slot.value) : next; }]; },
    useRef(initial) { const at = cursor++; if (!(at in slots)) slots[at] = { current: initial }; return slots[at]; },
    useLayoutEffect(effect, deps) { const at = cursor++; if (slots[at] && deps?.length === 0) return; slots[at] = { deps }; effects.push(effect); },
  };
  const renderOnce = () => { cursor = 0; globalThis.__hookRuntime = runtime; try { return render(); } finally { globalThis.__hookRuntime = null; } };
  return {
    render: renderOnce,
    commit({ twice = false } = {}) { const due = effects; effects = []; for (const effect of due) { effect(); if (twice) effect(); } return renderOnce(); },
  };
}

function counting() {
  let draws = 0;
  return { draw: () => { draws += 1; return `value-${draws}`; }, get draws() { return draws; } };
}

test("rendering draws nothing: a render React sets aside leaves no draw behind", () => {
  const source = counting();
  const setAside = host(() => useDrawnOnce(source.draw));
  assert.equal(setAside.render(), null, "null until committed");
  assert.equal(setAside.render(), null);
  assert.equal(source.draws, 0);
});

test("a committed component draws once, keeps it, and StrictMode's second effect run reuses it", () => {
  const source = counting();
  const mounted = host(() => useDrawnOnce(source.draw));
  mounted.render();
  assert.equal(mounted.commit({ twice: true }), "value-1");
  assert.equal(mounted.render(), "value-1", "later renders keep the value");
  assert.equal(source.draws, 1);
});

test("a new mount draws a new value", () => {
  const source = counting();
  const first = host(() => useDrawnOnce(source.draw));
  first.render();
  const second = host(() => useDrawnOnce(source.draw));
  second.render();
  assert.equal(first.commit(), "value-1");
  assert.equal(second.commit(), "value-2");
});

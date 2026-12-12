// A tiny stateful host for one React hook in node:test (no DOM): state and refs that persist across renders, effects
// that run after a render when their deps change (cleaning up the last run first), and re-renders whenever state is
// set. Timers are the caller's (see `fakeTimers`), so a test decides exactly when a pending timeout fires.
// Needs tests/helpers/tsx-hooks.mjs imported first: its "react" reads `globalThis.__hookRuntime` while a render runs.

/** Hosts `render` (a function calling the hook) and returns `{ current, rerender }`; `current` is its latest result. */
export function hostHook(render) {
  const slots = [];
  let cursor = 0;
  let dirty = false;
  let effects = [];
  const runtime = {
    useState(initial) {
      const at = cursor++;
      if (!(at in slots)) slots[at] = { value: typeof initial === "function" ? initial() : initial };
      const slot = slots[at];
      return [slot.value, (next) => { slot.value = typeof next === "function" ? next(slot.value) : next; dirty = true; }];
    },
    useRef(initial) {
      const at = cursor++;
      if (!(at in slots)) slots[at] = { current: initial };
      return slots[at];
    },
    useEffect(effect, deps) {
      const at = cursor++;
      const last = slots[at];
      const changed = !last || !deps || deps.length !== last.deps.length || deps.some((dep, index) => !Object.is(dep, last.deps[index]));
      if (!changed) return;
      effects.push(() => { last?.cleanup?.(); slots[at] = { deps: deps ?? [], cleanup: effect() }; });
    },
  };
  const host = {
    current: undefined,
    /** Renders until nothing more changes: effects run after each render and may set state again. */
    rerender() {
      dirty = true;
      for (let guard = 0; dirty && guard < 50; guard += 1) {
        dirty = false;
        cursor = 0;
        globalThis.__hookRuntime = runtime;
        try { host.current = render(); } finally { globalThis.__hookRuntime = null; }
        const due = effects;
        effects = [];
        due.forEach((run) => run());
      }
    },
  };
  host.rerender();
  return host;
}

/** window.setTimeout and friends, held until `fire()` runs every timer pending at that moment. */
export function fakeTimers() {
  let next = 1;
  const pending = new Map();
  return {
    setTimeout: (callback, ms = 0) => { pending.set(next, { callback, ms }); return next++; },
    clearTimeout: (id) => { pending.delete(id); },
    requestAnimationFrame: (callback) => { pending.set(next, { callback, ms: 0 }); return next++; },
    get count() { return pending.size; },
    fire() {
      const due = [...pending.values()];
      pending.clear();
      due.forEach(({ callback }) => callback());
    },
  };
}

// The floor-cleared plate (Ladder owner-path pass #7): "Floor N cleared · +X Merit" for 1.5 s when the run reaches a new
// floor while the view watches. X is the Merit the run filed since that floor began, and only when the view saw it
// begin; a view opened mid-floor names the floor alone. Brass on paper, tokens only, still under reduced motion.
import "../equivalence/base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";
import { hostHook } from "../helpers/hook-host.mjs";

const { setSaveBackend } = await import("../../app/platform/save-store.ts");
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } }; };
const local = memory();
setSaveBackend("local", () => local);

const { newRun, stopsFor } = await import("../../app/ladder/ladder-run.ts");
const { useFloorPlate, plateWords, PLATE_MS } = await import("../../app/ladder/ladder-floor-plate.tsx");
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

const AT = "2026-12-01T08:00:00Z";
const run0 = newRun("DDB-CHR-CORE-001", 7, AT);
const stops = stopsFor(run0);
/** The run at the first stop of `floor` (0-based), or `offset` stops into it. */
const onFloor = (floor, offset = 0) => ({ ...run0, stop: stops.findIndex((stop) => stop.floor === floor) + offset });

/** Hosts the hook with timers the test fires. */
function host(start, filed) {
  const timers = [];
  const real = { set: globalThis.setTimeout, clear: globalThis.clearTimeout };
  globalThis.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  globalThis.clearTimeout = (id) => { if (timers[id - 1]) timers[id - 1].fn = () => {}; };
  const world = { run: start, filed };
  const hooked = hostHook(() => useFloorPlate(world.run, world.filed));
  hooked.rerender();
  return { hooked, world, timers, restore: () => { globalThis.setTimeout = real.set; globalThis.clearTimeout = real.clear; } };
}

test("a floor reached while the view watches shows its plate with the Merit filed on it, for 1.5 s", () => {
  const { hooked, world, timers, restore } = host(onFloor(0), 40);
  try {
    assert.equal(hooked.current, null, "no plate on first sight");
    world.run = onFloor(0, 3); world.filed = 95; hooked.rerender();
    assert.equal(hooked.current, null, "a stop on the same floor shows nothing");
    world.run = onFloor(1); world.filed = 160; hooked.rerender();
    assert.deepEqual(hooked.current, { floor: 1, merit: 120 }, "Floor 1 cleared, +120 (160 filed now, 40 when it began)");
    assert.equal(plateWords(hooked.current), "Floor 1 cleared · +120 Merit");
    assert.equal(timers.at(-1).ms, PLATE_MS);
    assert.equal(PLATE_MS, 1500);
    timers.at(-1).fn(); hooked.rerender();
    assert.equal(hooked.current, null, "gone after 1.5 s");
    world.run = onFloor(2); world.filed = 230; hooked.rerender();
    assert.deepEqual(hooked.current, { floor: 2, merit: 70 }, "each floor from its own start");
  } finally { restore(); }
});

test("opened mid-floor it names the floor alone; a new run starts over; no plate once the run is over", () => {
  const { hooked, world, timers, restore } = host(onFloor(0, 2), 50);
  try {
    world.run = onFloor(1); world.filed = 90; hooked.rerender();
    assert.deepEqual(hooked.current, { floor: 1, merit: null }, "the view did not see Floor 1 begin: no guessed figure");
    assert.equal(plateWords(hooked.current), "Floor 1 cleared");
    timers.at(-1).fn(); hooked.rerender();
    const next = newRun("DDB-CHR-CORE-001", 8, AT);
    world.run = { ...next, stop: stopsFor(next).findIndex((stop) => stop.floor === 1) }; world.filed = 0; hooked.rerender();
    assert.equal(hooked.current, null, "another run is a fresh start, never a floor cleared");
    world.run = { ...world.run, stop: stopsFor(next).findIndex((stop) => stop.floor === 2), status: "won" }; hooked.rerender();
    assert.equal(hooked.current, null, "a finished run shows no plate: its run end says it");
  } finally { restore(); }
});

test("the plate is a live region under the header, brass on paper, tokens only, still under reduced motion", () => {
  const view = read("app/ladder/ladder-run-view.tsx");
  assert.match(view, /<FloorMap run=\{run\} compact=\{compact\} running=\{chain\.running\} \/>\n\s*<FloorPlate run=\{run\} \/>/);
  const plate = read("app/ladder/ladder-floor-plate.tsx");
  assert.match(plate, /<div className="ladder-floor-plate-slot" role="status" aria-live="polite">/, "always mounted, so it is announced");
  const css = read("app/ladder/ladder-floor-plate.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.ladder-floor-plate \{[^}]*border: 2px solid var\(--pf-brass\);/);
  assert.match(css, /pointer-events: none;/, "never takes a tap");
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\s*:root:not\(\[data-motion="reduced"\]\) \.ladder-floor-plate \{ animation:/, "moves only where motion is welcome");
  assert.doesNotMatch(css, /#[0-9a-f]{3,6}\b|rgb\(|green/i);
});

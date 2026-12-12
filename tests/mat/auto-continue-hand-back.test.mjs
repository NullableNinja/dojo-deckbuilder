// The Corporate Ladder's auto-continue loop (app/mat/use-auto-continue.ts) and its "Fight the next bout myself" switch:
// pressed while a step is already scheduled, the very next step must hand the run back before a fight, not auto-fight
// it with the switch still read as off.
import test from "node:test";
import assert from "node:assert/strict";
import "../helpers/tsx-hooks.mjs";
import { fakeTimers, hostHook } from "../helpers/hook-host.mjs";
import { currentStop, FLOORS, isFight, newRun, STOPS } from "../../app/ladder/ladder-run.ts";
import { defaultOrders } from "../../app/ladder/ladder-orders.ts";
import { nextIsFight, startChain } from "../../app/mat/auto-continue.ts";

const { useAutoContinue } = await import("../../app/mat/use-auto-continue.ts");

/** A run on orders whose token stands in front of a fight. */
function inFrontOfAFight() {
  const fresh = newRun(FIGHTER, 77, "2026-12-11T08:00:00Z");
  const stop = STOPS.findIndex((_, index) => isFight(currentStop({ ...fresh, stop: index })?.kind));
  return startChain({ ...fresh, stop }, defaultOrders());
}

const FIGHTER = "DDB-CHR-CORE-001";
/** Every floor already fought by hand, so the orders let the chain fight any bout. */
const BEST = { floors: 0, wins: 0, runsWon: 0, byFighter: { [FIGHTER]: { runs: 0, bestFloor: 0, passed: 0, wins: 0, handFloor: FLOORS.length } } };

/** Hosts the hook on a run in front of a fight, with timers held; `fought` turns true if the chain plays a bout. */
function hosted() {
  const timers = fakeTimers();
  globalThis.window = timers;
  globalThis.document = { visibilityState: "visible", addEventListener() {}, removeEventListener() {}, activeElement: null, body: null };
  const world = { run: inFrontOfAFight(), fought: false, timers };
  const props = () => ({
    run: world.run, best: BEST, names: (id) => id,
    save: (next) => { world.run = next; }, // the page re-renders after the step, as React batches it (see `fire`)
    table: () => { world.fought = true; throw new Error("the bout was auto-fought"); },
  });
  world.host = hostHook(() => useAutoContinue(props()));
  /** Runs the pending timers, then renders once with what they saved and set. */
  world.fire = () => { timers.fire(); world.host.rerender(); };
  return world;
}
const unhost = () => { delete globalThis.window; delete globalThis.document; };

test("left alone, the pending step fights the bout in front of the token (the loop the switch must interrupt)", () => {
  try {
    const world = hosted();
    assert.ok(nextIsFight(world.run) && world.host.current.running && world.timers.count > 0, "a fight is next and a step is scheduled");
    world.fire();
    assert.equal(world.fought, true);
  } finally { unhost(); }
});

test("pressing Fight the next bout myself while a step is pending stops before that bout instead of auto-fighting it", () => {
  try {
    const world = hosted();
    world.host.current.toggleHandBack();
    world.host.rerender();
    assert.equal(world.host.current.handBack, true);
    world.fire();
    assert.equal(world.fought, false, "no bout was played for the player");
    assert.equal(world.host.current.stop, "you", "the run is handed back before the fight");
    assert.equal(world.run.autoContinue?.on, false);
  } finally { unhost(); }
});

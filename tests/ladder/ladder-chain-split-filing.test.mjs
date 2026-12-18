// The Ladder's auto-continue split stage (docs/briefs/ladder-auto-continue-board.md §7) changes only what renders: each
// bout auto-continue plays still files once, through the one reward door, when its reel closes. These drive the real
// loop (app/mat/use-auto-continue.ts) on a seeded run with held timers and a counting careerStore.fileResult, in Watch
// (the inline reel's close files it) and Brief (filed at once). The non-modal reel makes leaving mid-bout easy, so the
// key case: a reel left before it closes files nothing, and the remounted loop plays the identical bout and files it once.
import test from "node:test";
import assert from "node:assert/strict";
import "../helpers/tsx-hooks.mjs";
import { fakeTimers, hostHook } from "../helpers/hook-host.mjs";
import { currentStop, FLOORS, isFight, newRun, STOPS } from "../../app/ladder/ladder-run.ts";
import { defaultOrders, writeOrdersPreference } from "../../app/ladder/ladder-orders.ts";
import { startChain } from "../../app/mat/auto-continue.ts";
import { resetSaveBackends, saveStorage, setSaveBackend } from "../../app/platform/save-store.ts";

const { useAutoContinue } = await import("../../app/mat/use-auto-continue.ts");
const { careerStore } = await import("../../app/career/career.ts");
const { TABLE } = await import("../../app/ladder/ladder-fighters.ts");

const FIGHTER = "DDB-CHR-CORE-001";
const BEST = { floors: 0, wins: 0, runsWon: 0, byFighter: { [FIGHTER]: { runs: 0, bestFloor: 0, passed: 0, wins: 0, handFloor: FLOORS.length } } };
const filed = [];

test.beforeEach(() => {
  filed.length = 0;
  const data = new Map();
  setSaveBackend("local", () => ({ get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) }));
  careerStore.get = () => ({ status: "career", state: { profileId: "split" } });
  careerStore.timesheet = () => ({ full: false });
  careerStore.fileResult = (receipt, source) => { filed.push({ id: receipt.matchId, source }); return { merit: 7, eligible: true }; };
});
test.afterEach(() => { resetSaveBackends(); delete globalThis.window; delete globalThis.document; });

/** A seeded run on orders in front of its first plain bout. */
function inFrontOfABout() {
  const fresh = newRun(FIGHTER, 77, "2026-12-11T08:00:00Z");
  const stop = STOPS.findIndex((_, index) => { const kind = currentStop({ ...fresh, stop: index })?.kind; return isFight(kind) && kind !== "rival"; });
  return startChain({ ...fresh, stop }, defaultOrders());
}

/** Hosts the loop on `run` with held timers; `fire` runs the pending step and renders what it saved and set. */
function hosted(run, view) {
  writeOrdersPreference(saveStorage, { orders: defaultOrders(), view });
  const timers = fakeTimers();
  globalThis.window = timers;
  globalThis.document = { visibilityState: "visible", addEventListener() {}, removeEventListener() {}, activeElement: null, body: null };
  const world = { run, timers };
  world.host = hostHook(() => useAutoContinue({ run: world.run, best: BEST, names: (id) => id, save: (next) => { world.run = next; }, table: TABLE }));
  world.fire = () => { timers.fire(); world.host.rerender(); };
  return world;
}
const fights = (run) => (run.orderLog ?? []).filter((entry) => entry.kind === "fight");

test("Watch: the bout waits in the reel, files once when the reel closes, and a second close files nothing more", () => {
  const world = hosted(inFrontOfABout(), "watch");
  world.fire();
  assert.ok(world.host.current.reel, "the bout is in the reel");
  assert.equal(filed.length, 0, "nothing is filed while the reel plays");
  world.host.current.reelDone();
  world.host.rerender();
  assert.equal(filed.length, 1);
  assert.equal(filed[0].source, "auto-continue", "through the one reward door, as auto-continue");
  world.host.current.reelDone();
  world.host.rerender();
  assert.equal(filed.length, 1, "closing again files nothing more");
  assert.equal(fights(world.run).length, 1, "one fight line in the log");
  assert.equal(fights(world.run)[0].merit, 7, "the log line carries what the door paid");
});

test("Brief: no reel; the bout files at once, once", () => {
  const world = hosted(inFrontOfABout(), "brief");
  world.fire();
  assert.equal(world.host.current.reel, null);
  assert.equal(filed.length, 1);
  assert.equal(fights(world.run).length, 1);
});

test("a reel left before it closes files nothing; the remounted loop plays the identical bout and files it once", () => {
  const start = inFrontOfABout();
  const first = hosted(start, "watch");
  first.fire();
  const shown = first.host.current.reel;
  assert.ok(shown, "the bout is in the reel");
  // The page is left mid-reel: the hook goes away without the reel closing.
  assert.equal(filed.length, 0, "leaving mid-reel files nothing");
  assert.equal(first.run, start, "and saves nothing: the run still stands in front of the bout");
  const again = hosted(first.run, "watch");
  again.fire();
  const replayed = again.host.current.reel;
  assert.deepEqual(replayed.beats, shown.beats, "the same seeded bout, beat for beat");
  assert.deepEqual([replayed.start, replayed.maxHp, replayed.ids], [shown.start, shown.maxHp, shown.ids]);
  again.host.current.reelDone();
  again.host.rerender();
  assert.equal(filed.length, 1, "filed once, by the remounted loop");
  assert.equal(fights(again.run).length, 1);
});

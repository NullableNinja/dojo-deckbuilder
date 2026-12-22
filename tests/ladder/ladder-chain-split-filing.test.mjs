// The Ladder's auto-continue split stage (docs/briefs/ladder-auto-continue-board.md §7) changes only what renders: each
// bout auto-continue plays still files once, through the one reward door, when its reel closes. These drive the real
// loop (app/mat/use-auto-continue.ts) on a seeded run with held timers and a counting careerStore.fileResult, in Watch
// (the inline reel's close files it) and Brief (filed at once). The non-modal reel makes leaving mid-bout easy, so the
// key case: a reel left before it closes files nothing, and the remounted loop plays the identical bout and files it once.
// A Watch reel played on screen to its last beat files as ladder-watched with its seconds and beats; Brief, Skip, a page
// hidden mid-reel or a reel closed before its last beat file as auto-continue (lead, Dec 18: the auto-Merit fix).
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
let storage = new Map();

test.beforeEach(() => {
  filed.length = 0;
  const data = new Map();
  storage = data;
  setSaveBackend("local", () => ({ get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) }));
  careerStore.get = () => ({ status: "career", state: { profileId: "split" } });
  careerStore.timesheet = () => ({ full: false });
  careerStore.fileResult = (receipt, source, options) => { filed.push({ id: receipt.matchId, source, options }); return { merit: 7, eligible: true }; };
});
test.afterEach(() => { resetSaveBackends(); delete globalThis.window; delete globalThis.document; });

/** A seeded run on orders in front of its first plain bout. */
function inFrontOfABout(seed = 77) {
  const fresh = newRun(FIGHTER, seed, "2026-12-11T08:00:00Z");
  const stop = STOPS.findIndex((_, index) => { const kind = currentStop({ ...fresh, stop: index })?.kind; return isFight(kind) && kind !== "rival"; });
  return startChain({ ...fresh, stop }, defaultOrders());
}

/** Hosts the loop on `run` with held timers; `fire` runs the pending step and renders what it saved and set. */
function hosted(run, view, clock = { now: 0 }) {
  writeOrdersPreference(saveStorage, { orders: defaultOrders(), view });
  const timers = fakeTimers();
  globalThis.window = timers;
  const listeners = [];
  globalThis.document = { visibilityState: "visible", addEventListener(type, listener) { if (type === "visibilitychange") listeners.push(listener); }, removeEventListener() {}, activeElement: null, body: null };
  const world = { run, timers };
  /** The page is hidden (another tab, the phone locked) and shown again. */
  world.hideAndShow = () => { globalThis.document.visibilityState = "hidden"; listeners.forEach((listener) => listener()); globalThis.document.visibilityState = "visible"; listeners.forEach((listener) => listener()); };
  world.host = hostHook(() => useAutoContinue({ run: world.run, best: BEST, names: (id) => id, save: (next) => { world.run = next; }, table: TABLE, now: () => clock.now }));
  world.fire = () => { timers.fire(); world.host.rerender(); };
  return world;
}
const fights = (run) => (run.orderLog ?? []).filter((entry) => entry.kind === "fight");
/** The Watch reel plays to its last beat. */
const playToEnd = (world) => world.host.current.reelBeat(world.host.current.reel.beats.length - 1);

test("Watch: the bout waits in the reel, files once when the reel closes, and a second close files nothing more", () => {
  const world = hosted(inFrontOfABout(), "watch");
  world.fire();
  assert.ok(world.host.current.reel, "the bout is in the reel");
  assert.equal(filed.length, 0, "nothing is filed while the reel plays");
  const beats = world.host.current.reel.beats.length;
  world.host.current.reelPace(2);
  playToEnd(world);
  world.host.current.reelDone();
  world.host.rerender();
  assert.equal(filed.length, 1);
  assert.equal(filed[0].source, "auto-continue-watched", "through the one reward door, as the chain's watched reel");
  assert.equal(filed[0].options.reelBeats, beats, "with its beats");
  assert.equal(filed[0].options.speed, 2, "and the fastest rate it ran at");
  assert.ok(Number.isFinite(filed[0].options.watchedSeconds), "and its seconds on screen");
  assert.equal(world.run.bouts.at(-1).watched, true, "the run's commendation counts it as watched");
  world.host.current.reelDone();
  world.host.rerender();
  assert.equal(filed.length, 1, "closing again files nothing more");
  assert.equal(fights(world.run).length, 1, "one fight line in the log");
  assert.equal(fights(world.run)[0].merit, 7, "the log line carries what the door paid");
});

test("Brief: no reel; the bout files at once, once, as auto-continue", () => {
  const world = hosted(inFrontOfABout(), "brief");
  world.fire();
  assert.equal(world.host.current.reel, null);
  assert.equal(filed.length, 1);
  assert.equal(filed[0].source, "auto-continue");
  assert.equal(fights(world.run).length, 1);
  assert.notEqual(world.run.bouts.at(-1).watched, true);
});

test("Watch: a reel skipped, hidden mid-reel or closed before its last beat files as auto-continue", () => {
  const cases = {
    skipped: (world) => { world.host.current.reelSkip(); playToEnd(world); },
    "hidden mid-reel": (world) => { world.hideAndShow(); playToEnd(world); },
    "closed before its last beat": () => {},
  };
  for (const [name, watch] of Object.entries(cases)) {
    filed.length = 0;
    const world = hosted(inFrontOfABout(), "watch");
    world.fire();
    watch(world);
    world.host.current.reelDone();
    world.host.rerender();
    assert.equal(filed.length, 1, name);
    assert.equal(filed[0].source, "auto-continue", name);
    assert.equal(filed[0].options.reelBeats, undefined, `${name}: no reel credit`);
    assert.notEqual(world.run.bouts.at(-1).watched, true, name);
    delete globalThis.window; delete globalThis.document;
  }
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

test("the run's Merit reads as one total; 'Level progress follows your time' only when every bout on Auto was watched", async () => {
  const { runMeritLine } = await import("../../app/ladder/ladder-orders-ui.tsx");
  const log = [{ kind: "fight", merit: 150 }, { kind: "fight", merit: 250 }];
  const run = (watched) => ({ orderLog: log, bouts: [{ auto: true, watched: true }, { auto: true, ...(watched ? { watched: true } : {}) }] });
  assert.equal(runMeritLine(run(true)), "+400 Merit this run. Level progress follows your time.");
  assert.equal(runMeritLine(run(false)), "+400 Merit this run.", "a bout on Brief counts a share: the line says only the total");
});

test("Watch: the reel's seconds are measured on the hook's clock, exactly, at 1x and at 2x", () => {
  for (const [rate, seconds] of [[1, 34], [2, 17]]) {
    filed.length = 0;
    const clock = { now: 1_000 };
    const world = hosted(inFrontOfABout(), "watch", clock);
    world.fire();
    world.host.current.reelPace(rate);
    clock.now += seconds * 1000;
    playToEnd(world);
    clock.now += 5_000; // after the last beat: the finish frame's wait does not count
    world.host.current.reelDone();
    world.host.rerender();
    assert.equal(filed[0].options.watchedSeconds, seconds, `${rate}x`);
    assert.equal(filed[0].options.speed, rate, `${rate}x`);
    delete globalThis.window; delete globalThis.document;
  }
});

test("Watch: hiding the page after the last beat keeps the bout watched", () => {
  const world = hosted(inFrontOfABout(), "watch");
  world.fire();
  playToEnd(world);
  world.hideAndShow();
  world.host.current.reelDone();
  world.host.rerender();
  assert.equal(filed[0].source, "auto-continue-watched");
});

const { readPersonnel } = await import("../../app/career/personnel.ts");
/** How many matches the Personnel File has filed (it files each match id once, so the count moves by one per bout). */
const personnelFiles = () => readPersonnel().filed.length;

test("Keep going unpaid: a Watch-view bout watched to its end is paid (Personnel, log, tally); a Brief one files 0", () => {
  // The Ladder's room is full and the player chose Keep going unpaid.
  careerStore.timesheet = () => ({ full: true });
  careerStore.fileResult = (receipt, source, options) => { filed.push({ id: receipt.matchId, source, options }); return options.unpaid ? { merit: 0, eligible: false } : { merit: 7, eligible: true }; };
  // Seeds of their own: the Personnel File files each match once, and earlier tests filed seed 77's bout.
  const unpaidChain = (seed) => ({ ...inFrontOfABout(seed), autoContinue: { on: true, unpaid: true } });

  const filedBefore = personnelFiles();
  const watched = hosted(unpaidChain(501), "watch");
  watched.fire();
  assert.ok(watched.host.current.reel, "a full room does not stop the Watch view");
  playToEnd(watched);
  watched.host.current.reelDone();
  watched.host.rerender();
  assert.equal(filed[0].source, "auto-continue-watched");
  assert.ok(!filed[0].options.unpaid, "filed paid");
  assert.equal(fights(watched.run)[0].unpaid, undefined, "the log line is a paid bout");
  assert.equal(fights(watched.run)[0].merit, 7);
  assert.equal(personnelFiles(), filedBefore + 1, "it goes in the Personnel File (Seniority)");
  delete globalThis.window; delete globalThis.document;

  filed.length = 0;
  const briefBefore = personnelFiles();
  const brief = hosted(unpaidChain(502), "brief");
  brief.fire();
  assert.equal(filed[0].source, "auto-continue");
  assert.equal(filed[0].options.unpaid, true, "Brief plays it unpaid");
  assert.equal(fights(brief.run)[0].unpaid, true);
  assert.equal(fights(brief.run)[0].merit, 0);
  assert.equal(personnelFiles(), briefBefore, "no Personnel filing for an unpaid bout");
});

test("a full Ladder room stops the Brief view only; the Watch view keeps going", () => {
  careerStore.timesheet = () => ({ full: true });
  const brief = hosted(inFrontOfABout(), "brief");
  brief.fire();
  assert.equal(filed.length, 0, "Brief stops before the bout");
  assert.equal(brief.host.current.stop, "timesheet-full");
  delete globalThis.window; delete globalThis.document;
  const watch = hosted(inFrontOfABout(), "watch");
  watch.fire();
  assert.ok(watch.host.current.reel, "Watch plays the bout");
});


// Brief or Watch from here (the lead's call on owner-path pass #6): a chain-bar button switches the running chain's view
// for the rest of the run, the player's choice, kept for next time as the Standing Orders sheet keeps it. Driven on the
// real loop (app/mat/use-auto-continue.ts) with held timers and a counting careerStore.fileResult: a reel on screen when
// the player picks Brief closes as Skip closes it, so its bout files exactly once (as an Auto bout, not a watched one)
// and the loop goes on without reels.
import test from "node:test";
import assert from "node:assert/strict";
import "../helpers/tsx-hooks.mjs";
import { fakeTimers, hostHook } from "../helpers/hook-host.mjs";
import { currentStop, FLOORS, isFight, newRun, STOPS } from "../../app/ladder/ladder-run.ts";
import { AUTO_CONTINUE, defaultOrders, readOrdersPreference, writeOrdersPreference } from "../../app/ladder/ladder-orders.ts";
import { startChain } from "../../app/mat/auto-continue.ts";
import { resetSaveBackends, saveStorage, setSaveBackend } from "../../app/platform/save-store.ts";

const { useAutoContinue } = await import("../../app/mat/use-auto-continue.ts");
const { careerStore } = await import("../../app/career/career.ts");
const { TABLE } = await import("../../app/ladder/ladder-fighters.ts");

const FIGHTER = "DDB-CHR-CORE-001";
/** The default orders with the big moments (a floor boss, a rare find) off, so a seeded run plays several bouts on. */
const calm = () => { const orders = defaultOrders(); for (const row of AUTO_CONTINUE.stops) if (row.bigMoment) orders.stops[row.id] = false; return orders; };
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
  return startChain({ ...fresh, stop }, calm());
}

/** Hosts the loop on `run` with held timers; `fire` runs the pending step and renders what it saved and set. */
function hosted(run, view, clock = { now: 0 }) {
  writeOrdersPreference(saveStorage, { orders: calm(), view });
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
/** Steps the chain until a reel is on screen (Watch) or `count` more bouts are logged (Brief). */
function stepUntil(world, done) { for (let tries = 0; tries < 40 && !done(); tries += 1) world.fire(); }

test("Watch, then Brief from here mid-reel: the reel closes, its bout files once as Auto, and no reel follows", () => {
  const world = hosted(inFrontOfABout(), "watch");
  world.fire();
  assert.ok(world.host.current.reel, "the bout is in the reel");
  assert.equal(filed.length, 0);
  world.host.current.viewFromHere("brief");
  world.host.rerender();
  assert.equal(world.host.current.reel, null, "the reel closed");
  assert.equal(filed.length, 1, "its bout filed once");
  assert.equal(filed[0].source, "auto-continue", "as an Auto bout: the reel was not watched to its end");
  assert.equal(world.run.bouts.at(-1).watched, undefined);
  assert.equal(world.host.current.view, "brief");
  assert.equal(readOrdersPreference(saveStorage).view, "brief", "kept for next time, as the sheet keeps it");
  const before = fights(world.run).length;
  stepUntil(world, () => fights(world.run).length > before);
  assert.equal(world.host.current.reel, null, "the next bout plays without a reel");
  assert.equal(fights(world.run).length, before + 1);
  assert.equal(filed.length, 2, "and files at once, once");
});

test("Brief, then Watch from here: the next bout plays in the reel; the current view is a no-op", () => {
  const world = hosted(inFrontOfABout(), "brief");
  world.host.current.viewFromHere("brief");
  world.host.rerender();
  assert.equal(world.host.current.view, "brief", "pressing for the view in play changes nothing");
  world.host.current.viewFromHere("watch");
  world.host.rerender();
  assert.equal(readOrdersPreference(saveStorage).view, "watch");
  stepUntil(world, () => world.host.current.reel);
  assert.ok(world.host.current.reel, "the next bout is in the reel");
  assert.equal(filed.length, 0, "and waits for it to close");
});

test("the bar offers the other view by name, in its line and in the Log drawer", async () => {
  const { readFileSync } = await import("node:fs");
  const split = readFileSync(new URL("../../app/ladder/ladder-chain-split.tsx", import.meta.url), "utf8");
  assert.match(split, /const next = chain\.view === "brief" \? "watch" : "brief";/);
  assert.match(split, /\{next === "brief" \? "Brief from here" : "Watch from here"\}/);
  assert.match(split, /<ViewFromHere chain=\{chain\} className="chain-split__view" \/>/, "in the bar's line");
  assert.match(split, /<ViewFromHere chain=\{chain\} className="button ghost chain-split__log-orders" \/>/, "and in the Log drawer, where the line is hidden");
  const css = readFileSync(new URL("../../app/ladder/ladder-chain-split.css", import.meta.url), "utf8");
  assert.match(css, /\.chain-split__view \{ flex: none; min-height: 44px;/);
});

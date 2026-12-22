// "Ask me on boons" (x-factor proposal 8; docs/decisions/ladder-ask-on-boons.md): a Standing Orders switch that holds
// auto-continue at every boon, as data (content/field-test.json autoContinue.stops, a row with `askAt`) on the orders'
// generic path. Switched on, the chain halts at each boon, the player's pick is the ordinary take, and the chain picks up
// again after it; when the player picks what the orders would have taken, the run ends exactly where it does on Auto.
// Off (the default), nothing changes: the equivalence digests hold that.
import test from "node:test";
import assert from "node:assert/strict";
import "../helpers/tsx-hooks.mjs";
import { fakeTimers, hostHook } from "../helpers/hook-host.mjs";
import { boutSetup, currentStop, FLOORS, newRun, offersFor, STOPS, takeOffer } from "../../app/ladder/ladder-run.ts";
import { afterHandBack, askStopKind, AUTO_CONTINUE, decide, defaultOrders, readOrders, RESUMES_AFTER_ANSWER, STOP_WORDS, validateAutoContinue, writeOrdersPreference } from "../../app/ladder/ladder-orders.ts";
import { startChain } from "../../app/mat/auto-continue.ts";
import { ASK_ON_BOONS, askingRun, measurePair, ordersWith, playOn, played } from "../../scripts/measure/ladder-ask-on-boons.mjs";
import { resetSaveBackends, saveStorage, setSaveBackend } from "../../app/platform/save-store.ts";
import { pinRoster } from "../fixtures/base-roster.mjs";
import { FIGHTERS as RUN_FIGHTERS } from "../../app/ladder/run-kit.ts";

pinRoster(RUN_FIGHTERS);

const { useAutoContinue } = await import("../../app/mat/use-auto-continue.ts");
const { takeByHand } = await import("../../app/ladder/ladder-run.ts");
const { TABLE } = await import("../../app/ladder/ladder-fighters.ts");

const FIGHTER = "DDB-CHR-CORE-001";
const AT = "2026-12-11T08:00:00Z";
const CONTEXT = { handFloor: FLOORS.length, unpaid: false, ack: null };
const SWITCH = ASK_ON_BOONS;
const askOn = () => ordersWith(true);

/** A seeded stand-in for a bout (as tests/ladder/ladder-orders.test.mjs): the same run and stop give the same result. */
function fakeBout(run) {
  const { seed, opponentId } = boutSetup(run);
  const won = seed % 5 !== 0;
  return { won, hpAfter: won ? Math.max(1, run.hp - (seed % 9)) : 0, opponentId };
}
const fight = (run) => ({ ...fakeBout(run), text: "bout", merit: null, unpaid: false });

test("the switch is data: a stops row beside the rare find, off by default like every optional handoff that shapes the run", () => {
  const rows = AUTO_CONTINUE.stops.map((row) => row.id);
  const row = AUTO_CONTINUE.stops.find((entry) => entry.id === SWITCH);
  assert.ok(row, "content/field-test.json autoContinue.stops has the ask-boon row");
  assert.equal(rows.indexOf(SWITCH), rows.indexOf("rare-find") + 1, "next to the rare-find stop");
  assert.equal(row.label, "Ask me on boons");
  assert.equal(row.askAt, "boon");
  assert.equal(row.default, false);
  assert.equal(defaultOrders().stops[SWITCH], false, "pure Auto by default");
  assert.equal(readOrders({ stops: {} }).stops[SWITCH], false, "orders saved before the switch read it as off");
  assert.equal(readOrders({ stops: { [SWITCH]: true } }).stops[SWITCH], true);
  assert.equal(askStopKind(SWITCH), "boon");
  assert.equal(askStopKind("rare-find"), null);
  assert.ok(RESUMES_AFTER_ANSWER.has(SWITCH));
  assert.match(STOP_WORDS[SWITCH].title, /Your call/);
  assert.match(STOP_WORDS[SWITCH].text, /picks up again/);
  assert.deepEqual(validateAutoContinue(), []);
  const withAskAt = (askAt) => ({ ...AUTO_CONTINUE, stops: AUTO_CONTINUE.stops.map((entry) => (entry.id === SWITCH ? { ...entry, askAt } : entry)) });
  for (const kind of ["shop", "bout", "event"]) assert.equal(validateAutoContinue(withAskAt(kind)).length, 1, `${kind} has no free pick to hand back`);
  assert.deepEqual(validateAutoContinue(withAskAt("supply")), [], "any free offer stop can be asked");
});

test("switched on, the orders halt at every boon, even one Auto-continue was pressed on, and nowhere else they would not", () => {
  const boon = STOPS.findIndex((stop) => stop.kind === "boon");
  const at = startChain({ ...newRun(FIGHTER, 5, AT), stop: boon }, askOn());
  assert.deepEqual(decide(at, at.orders, { ...CONTEXT, timesheetFull: false }), { kind: "stop", reason: SWITCH });
  assert.deepEqual(decide(at, at.orders, { ...CONTEXT, timesheetFull: false, ack: boon }), { kind: "stop", reason: SWITCH }, "a Your call stop is the player's pick every time");
  assert.equal(afterHandBack(SWITCH, { id: at.id, stop: boon }, { ...at, stop: boon + 1 }), "resume", "once the player picks, auto-continue picks up again");
  const rareToo = { ...at.orders, stops: { ...at.orders.stops, "rare-find": true } };
  assert.equal(decide(at, rareToo, { ...CONTEXT, timesheetFull: false }).reason, SWITCH, "it covers the rare-find stop at the same boon");
  for (const kind of ["supply", "vending"]) {
    const index = STOPS.findIndex((stop) => stop.kind === kind);
    const other = startChain({ ...newRun(FIGHTER, 5, AT), stop: index }, askOn());
    assert.notEqual(decide(other, other.orders, { ...CONTEXT, timesheetFull: false }).kind, "stop", `${kind}: not a boon, the orders choose`);
  }
});

test("over 60 seeded runs: a halt at every boon walked, a pick each, and the run ends exactly where Auto ends it", () => {
  let boonsWalked = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    const auto = playOn(startChain(newRun(FIGHTER, seed, AT), ordersWith(false)), fight);
    assert.equal(auto.reason, "run-over", `seed ${seed}: Auto plays to the end`);
    const asked = askingRun(newRun(FIGHTER, seed, AT), fight);
    assert.equal(asked.run.status, auto.run.status);
    assert.deepEqual(asked.halts, auto.boons, `seed ${seed}: one halt at each boon the run reached`);
    boonsWalked += auto.boons.length;
    assert.deepEqual(played(asked.run), played(auto.run), `seed ${seed}: the same picks give the same run, so completion is unchanged`);
    assert.equal(measurePair(newRun(FIGHTER, seed, AT), fight).same, true, "the measure script says so too");
  }
  assert.ok(boonsWalked > 60, `the seeds walk plenty of boons (${boonsWalked})`);
});

test("on the page: the loop halts at the boon, the player's take moves the run on, and the loop picks up again by itself", () => {
  const data = new Map();
  setSaveBackend("local", () => ({ get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) }));
  try {
    writeOrdersPreference(saveStorage, { orders: askOn(), view: "brief" });
    const timers = fakeTimers();
    globalThis.window = timers;
    globalThis.document = { visibilityState: "visible", addEventListener() {}, removeEventListener() {}, activeElement: null, body: null };
    const boon = STOPS.findIndex((stop) => stop.kind === "boon");
    const best = { floors: 0, wins: 0, runsWon: 0, byFighter: { [FIGHTER]: { runs: 0, bestFloor: 0, passed: 0, wins: 0, handFloor: FLOORS.length } } };
    // One stop before the first boon, on orders: the event there is the orders' to answer, then the boon is the player's.
    const world = { run: startChain({ ...newRun(FIGHTER, 7, AT), stop: boon - 1 }, askOn()) };
    assert.notEqual(currentStop(world.run).kind, "boon");
    const host = hostHook(() => useAutoContinue({ run: world.run, best, names: String, save: (next) => { world.run = next; }, table: TABLE }));
    for (let tick = 0; tick < 6 && host.current.stop === null; tick += 1) { timers.fire(); host.rerender(); }
    assert.equal(host.current.stop, SWITCH, "handed back at the boon");
    assert.equal(world.run.stop, boon);
    assert.equal(host.current.running, false);
    const offer = offersFor(world.run)[1];
    const before = world.run;
    world.run = takeByHand(world.run, offer);
    assert.deepEqual(played(world.run), played(takeOffer(before, offer)), "the hand pick is the ordinary take");
    assert.deepEqual(world.run.directedStops, [boon], "filed as the player's own choice");
    host.rerender();
    assert.equal(host.current.stop, null, "the stop card goes");
    assert.equal(host.current.running, true, "and auto-continue carries on");
    assert.equal(world.run.stop, boon + 1);
  } finally {
    resetSaveBackends();
    delete globalThis.window;
    delete globalThis.document;
  }
});

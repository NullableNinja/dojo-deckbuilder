// Where a Corporate Ladder run stands, said the same way everywhere (bug hunt 8): the Home/Play band and the Today
// checklist (app/ladder/ladder-status.ts), the after-stop notice, the ladder's rungs on a finished run, the orders log's
// stop numbers, and a stale page that must not write an older run over a newer save.
import test from "node:test";
import assert from "node:assert/strict";
import { chooseCorridor, chooseIncident, corridorFor, chooseInfirmary, chooseLane, currentStop, FLOORS, floorReached, incidentFor, infirmaryFor, isFight, leaveShop, newRun, opponentFor, passStop, readFieldTest, recordBout, stopsFor, walkPlace, writeFieldTest } from "../../app/ladder/ladder-run.ts";
import { FIELD_TEST_KEY, fieldTestStatus } from "../../app/ladder/ladder-status.ts";
import { rungStates } from "../../app/ladder/ladder-rungs.ts";
import { logStopLabel, logStopNumber, defaultOrders } from "../../app/ladder/ladder-orders.ts";
import { chainStep, startChain } from "../../app/mat/auto-continue.ts";
import { boutSetup, floorPlace, placeWords } from "../../app/ladder/ladder-run.ts";
import { resetSaveBackends, setSaveBackend } from "../../app/platform/save-store.ts";

const FIGHTER = "DDB-CHR-CORE-001";
const AT = "2026-12-12T10:00:00.000Z";

/** A fresh in-memory save for each test. */
function memorySave() {
  const mem = new Map();
  setSaveBackend("local", () => ({ getItem: (key) => mem.get(key) ?? null, setItem: (key, value) => mem.set(key, String(value)), removeItem: (key) => mem.delete(key), key: (index) => [...mem.keys()][index] ?? null, get length() { return mem.size; } }));
  return mem;
}

/** Clear one stop by hand on route `lane`, winning every bout: returns the run after it. */
function clearStop(run, lane) {
  const stop = currentStop(run);
  if (isFight(stop.kind)) return recordBout(run, { stop: run.stop, won: true, hpAfter: run.hp, opponentId: opponentFor(run), auto: true });
  if (stop.kind === "fork") return chooseLane(run, lane);
  if (stop.kind === "shop") return leaveShop(run);
  if (stop.kind === "event" && incidentFor(run)) return chooseIncident(run, incidentFor(run).choices.findIndex((choice) => !choice.disabled));
  if (stop.kind === "infirmary" && infirmaryFor(run)) return chooseInfirmary(run, 0);
  if (stop.kind === "corridor") return chooseCorridor(run, corridorFor(run).choices.findIndex((choice) => !choice.disabled));
  return passStop(run);
}

test("Home, Play and the Today checklist name the floor the run stands on, at every stop of the walk", () => {
  memorySave();
  try {
    for (const seed of [7, 77, 4242]) {
      const base = newRun(FIGHTER, seed, AT);
      stopsFor(base).forEach((_, stop) => {
        const run = { ...base, stop };
        writeFieldTest(run);
        const { active } = fieldTestStatus();
        assert.equal(active.floor, floorReached(run), `seed ${seed}, stop ${stop}: the floor the run is on`);
        assert.equal(active.floorName, FLOORS[floorReached(run) - 1].name, `seed ${seed}, stop ${stop}: the floor's name`);
      });
    }
  } finally { resetSaveBackends(); }
});

test("an after-stop notice shows on the stop the run lands on, past the route not taken", () => {
  let checked = 0;
  for (const lane of ["a", "b"]) for (let seed = 1; seed <= 30; seed += 1) {
    let run = newRun(FIGHTER, seed, AT);
    for (let step = 0; step < 200 && run.status === "active"; step += 1) {
      const next = clearStop(run, lane);
      if (next === run) break;
      if (next.status === "active" && next.notice && next.notice !== run.notice && next.stop !== run.stop) {
        assert.equal(next.notice.at, next.stop, `seed ${seed}, route ${lane}: "${next.notice.title}" filed at stop ${run.stop} shows where the run lands`);
        checked += 1;
      }
      run = next;
    }
  }
  assert.ok(checked > 50, "the walk files plenty of notices");
});

test("a stale Ladder page cannot write its older run over a newer save: a lost run stays lost and counts once", () => {
  memorySave();
  try {
    const start = { ...newRun(FIGHTER, 4242, AT), spares: 0 };
    assert.ok(isFight(currentStop(start).kind));
    writeFieldTest(start);
    const tabA = readFieldTest().run;
    const tabB = readFieldTest().run;
    const lost = recordBout(tabA, { stop: tabA.stop, won: false, hpAfter: 0, opponentId: opponentFor(tabA), auto: true });
    assert.equal(writeFieldTest(lost, tabA).run.status, "lost");
    // Tab B still shows the bout, retries it and wins: its write is refused and it gets the saved run back.
    const won = recordBout(tabB, { stop: tabB.stop, won: true, hpAfter: tabB.hp, opponentId: opponentFor(tabB), auto: true });
    const answer = writeFieldTest(won, tabB);
    assert.equal(answer.run.status, "lost", "the page is handed the saved run");
    const saved = readFieldTest();
    assert.equal(saved.run.status, "lost", "the knockout stands");
    assert.equal(saved.best.byFighter[FIGHTER].runs, 1);
    assert.equal(saved.best.runsFinished, 1, "the run is counted as finished once");
    // A page that is up to date keeps saving, step after step.
    const fresh = newRun(FIGHTER, 9, AT);
    let current = writeFieldTest(fresh, saved.run).run;
    assert.equal(readFieldTest().run.id, fresh.id);
    const moved = clearStop(current, "a");
    current = writeFieldTest(moved, current).run;
    assert.equal(readFieldTest().run.stop, moved.stop);
  } finally { resetSaveBackends(); }
});

test("a lost run's ladder shows the floors it cleared, and the floor it fell on, not every floor ahead", () => {
  for (const seed of [99, 1234]) {
    const base = newRun(FIGHTER, seed, AT);
    const stops = stopsFor(base);
    for (let floor = 0; floor < FLOORS.length; floor += 1) {
      const fellAt = stops.findIndex((stop) => stop.floor === floor && stop.kind === "boss");
      const { floors, halves } = rungStates({ ...base, stop: fellAt, status: "lost" });
      assert.deepEqual(floors, FLOORS.map((_, index) => (index < floor ? "done" : "ahead")), `seed ${seed}: lost on Floor ${floor + 1}`);
      for (const [half, state] of halves) assert.equal(state, stops.find((stop) => stop.half === half).floor <= floor ? "done" : "ahead", `seed ${seed}: half floor ${half} below Floor ${floor + 1}`);
    }
    const won = rungStates({ ...base, stop: stops.length, status: "won" });
    assert.ok(won.floors.every((state) => state === "done"));
    const here = rungStates({ ...base, stop: stops.findIndex((stop) => stop.floor === 2 && stop.segment === "floor") });
    assert.deepEqual(here.floors.slice(0, 4), ["done", "done", "here", "ahead"]);
  }
});

test("the orders log numbers each stop as the stage does: Stop N of the stops this run visits", () => {
  const fakeDeps = { timesheetFull: () => false, fight: (run) => ({ won: true, hpAfter: run.hp, opponentId: boutSetup(run).opponentId, text: "bout", merit: null, unpaid: false }) };
  const context = { handFloor: FLOORS.length, unpaid: false, ack: null };
  let run = startChain({ ...newRun(FIGHTER, 99, AT), lanes: {} }, defaultOrders());
  let checked = 0;
  for (let step = 0; step < 300 && run.status === "active"; step += 1) {
    const before = run;
    const result = chainStep(run, { ...context, ack: run.stop }, fakeDeps);
    if (!result.entry) { if (currentStop(run).kind === "fork") { run = chooseLane(run, "b"); continue; } break; }
    assert.equal(logStopNumber(result.entry), walkPlace(before).at, `the log line for walk index ${before.stop}`);
    checked += 1;
    run = result.run;
  }
  assert.ok(checked > 40 && Object.keys(run.lanes ?? {}).length >= 2, "the chain crossed half floors");
  assert.equal(logStopNumber({ stop: 4, kind: "pass", text: "" }), 5, "a line logged before the fix keeps its old number");
});

test("the stage, the orders log and the ticker say a stop the same way: Floor 3 · Stop 3 of 7", () => {
  const fakeDeps = { timesheetFull: () => false, fight: (run) => ({ won: true, hpAfter: run.hp, opponentId: boutSetup(run).opponentId, text: "bout", merit: null, unpaid: false }) };
  const context = { handFloor: FLOORS.length, unpaid: false, ack: null };
  let run = startChain({ ...newRun(FIGHTER, 77, AT), lanes: {} }, defaultOrders());
  const firsts = new Set();
  let halves = 0;
  let checked = 0;
  for (let step = 0; step < 300 && run.status === "active"; step += 1) {
    const before = run;
    const result = chainStep(run, { ...context, ack: run.stop }, fakeDeps);
    if (!result.entry) { if (currentStop(run).kind === "fork") { run = chooseLane(run, "a"); continue; } break; }
    const place = floorPlace(before);
    const words = placeWords(before);
    // The log line (and the ticker and the screen reader line, which read logStopLabel) says what the stage said.
    assert.equal(logStopLabel(result.entry), words, `walk index ${before.stop}`);
    assert.match(words, /^Floor \d½? · Stop \d+ of \d+$/);
    assert.ok(place.at >= 1 && place.at <= place.of && place.of <= 12, words);
    if (place.at === 1) firsts.add(`${place.floor}`);
    if (place.half) halves += 1;
    checked += 1;
    run = result.run;
  }
  assert.ok(checked > 40, "a long stretch of the climb");
  assert.ok(firsts.size >= 4 && halves > 0, "the count starts again on every floor and half floor");
  assert.equal(logStopLabel({ stop: 22, place: 23, kind: "pass", text: "" }), "Stop 23", "a line logged before the floor form keeps its old text");
});

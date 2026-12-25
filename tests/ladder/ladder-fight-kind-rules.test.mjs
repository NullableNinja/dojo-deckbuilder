// A fight kind's rules are data (content/field-test.json stopKinds): which named twist it deals, how far it steps up,
// its extra HP, whether it drops Locker Keys, whether it is the floor's boss, whether it is a grudge match that limps
// on when lost, and the titles over its result. engine/ladder/run.mjs reads those fields and never a stop's name, so a
// new fight kind is a data change.
import "../equivalence/base-roster-pin.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import config from "../../content/field-test.json" with { type: "json" };
import { boutSetup, newRun, stopsFor, twistFor } from "../../engine/ladder/run.mjs";
import { fightRulesOf } from "../../engine/ladder/walk.mjs";

const at = (run, index) => {
  const stop = stopsFor(run)[index];
  return { ...run, stop: index, lanes: stop.half !== undefined ? { [stop.half]: stop.lane } : {} };
};

test("the run module branches on a fight kind's rules, never on its name", () => {
  const source = readFileSync(new URL("../../engine/ladder/run.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /kind === "(bout|elite|boss|rival)"|kind !== "(bout|elite|boss|rival)"/);
  assert.doesNotMatch(source, /eliteHpBonus/);
  assert.equal("eliteHpBonus" in config, false, "the elite's extra HP is stopKinds.elite.hpBonus");
});

test("fightRulesOf is the stop kind's own entry for a fight and nothing for any other stop", () => {
  for (const kind of ["bout", "elite", "boss", "rival"]) assert.equal(fightRulesOf(kind), config.stopKinds[kind], kind);
  for (const kind of ["boon", "shop", "event", "fork", undefined]) assert.deepEqual(fightRulesOf(kind), {}, String(kind));
});

test("the data's fight rules show in each bout: a named twist only where the data deals one, and no step up without stepUp", () => {
  const seen = new Set();
  for (let seed = 1; seed <= 30; seed += 1) {
    const run = newRun("DDB-CHR-CORE-001", seed, "2026-12-14T08:00:00Z");
    stopsFor(run).forEach((stop, index) => {
      const rules = fightRulesOf(stop.kind);
      if (!rules.resolver) return;
      seen.add(stop.kind);
      const setup = boutSetup(at(run, index));
      const twist = twistFor(run, index);
      if (twist) assert.ok(stop.twist ?? rules.namedTwist, `${stop.kind}: a named twist only where the data deals one`);
      if (twist) assert.equal(twist.kind, (stop.twist ?? rules.namedTwist) === "case" ? "case" : "twist");
      if (rules.stepUp === undefined && !run.payGrade) assert.equal(setup.difficulty, config.floors[stop.floor].difficulty, `${stop.kind} plays at its floor`);
    });
  }
  assert.deepEqual([...seen].sort(), ["boss", "bout", "elite", "rival"]);
});

test("Standing Orders hand back before a fight kind by the stop row's beforeKind, never by the stop's name", async () => {
  const { decide, defaultOrders } = await import("../../engine/ladder/orders.mjs");
  const source = readFileSync(new URL("../../engine/ladder/orders.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /kind === "(bout|elite|boss|rival)"|"stop:before-(boss|elite|rival)"/);
  const rows = config.autoContinue.stops.filter((row) => row.beforeKind);
  assert.deepEqual(rows.map((row) => [row.id, row.beforeKind]), [["before-boss", "boss"], ["before-elite", "elite"], ["before-rival", "rival"]]);
  const run = newRun("DDB-CHR-CORE-001", 3, "2026-12-14T08:00:00Z");
  let checked = 0;
  for (const row of rows) {
    const index = stopsFor(run).findIndex((stop) => stop.kind === row.beforeKind);
    if (index < 0) continue;
    const orders = defaultOrders();
    const on = { ...orders, stops: { ...orders.stops, [row.id]: true } };
    const off = { ...orders, stops: { ...orders.stops, [row.id]: false } };
    const context = { handFloor: 99, timesheetFull: false, unpaid: false };
    assert.deepEqual(decide(at(run, index), on, context), { kind: "stop", reason: row.id }, row.id);
    assert.equal(decide(at(run, index), on, { ...context, ack: index }).reason, undefined, `${row.id}: pressing on acknowledges it`);
    assert.notEqual(decide(at(run, index), off, context).reason, row.id, `${row.id} off`);
    checked += 1;
  }
  assert.equal(checked, rows.length, "seed 3 walks a boss, an elite and a grudge match");
});

// The run's big moments on Standing Orders (owner-path pass #1; docs/decisions/ladder-big-moments.md): the floor boss
// and a rare find hand the run back by default, as one-tap choices in the stop card, and one switch, "Let orders decide
// everything" (off by default), skips every optional handoff for fully hands-off play. All of it is data
// (content/field-test.json autoContinue: `bigMoment`, `offersAt`, `decideAll`) read on the orders' generic path.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";
import { FLOORS, newRun, offersFor, STOPS } from "../../app/ladder/ladder-run.ts";
import { AUTO_CONTINUE, askStopKind, decide, defaultOrders, offersHandedBackAt, readOrders, stopOn, validateAutoContinue } from "../../app/ladder/ladder-orders.ts";
import { startChain } from "../../app/mat/auto-continue.ts";

const { offersHandedBack } = await import("../../app/ladder/field-offers.tsx");

const FIGHTER = "DDB-CHR-CORE-001";
const AT = "2026-12-11T08:00:00Z";
const CONTEXT = { handFloor: FLOORS.length, unpaid: false, ack: null, timesheetFull: false };
const bigMoments = () => AUTO_CONTINUE.stops.filter((row) => row.bigMoment).map((row) => row.id);
const atKind = (kind, orders) => startChain({ ...newRun(FIGHTER, 5, AT), stop: STOPS.findIndex((stop) => stop.kind === kind) }, orders);
const everything = () => ({ ...defaultOrders(), decideAll: true });
const readSource = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the big moments are data: the floor boss and a rare find, on by default; the switch is off by default", () => {
  assert.deepEqual(bigMoments(), ["before-boss", "rare-find"]);
  const orders = defaultOrders();
  for (const id of bigMoments()) assert.equal(orders.stops[id], true, `${id} hands back by default`);
  assert.equal(orders.decideAll, false);
  assert.equal(AUTO_CONTINUE.decideAll.label, "Let orders decide everything");
  assert.deepEqual(validateAutoContinue(), []);
  assert.equal(validateAutoContinue({ ...AUTO_CONTINUE, decideAll: { label: "x" } }).length, 1, "the switch needs a boolean default");
  const offersAtShop = { ...AUTO_CONTINUE, stops: AUTO_CONTINUE.stops.map((row) => (row.id === "rare-find" ? { ...row, offersAt: "shop" } : row)) };
  assert.equal(validateAutoContinue(offersAtShop).length, 1, "a rare find's offers must be a free offer stop's");
});

test("saved orders keep their own switch; anything but true or false reads as the default", () => {
  assert.equal(readOrders({ decideAll: true }).decideAll, true);
  assert.equal(readOrders({ decideAll: "yes" }).decideAll, false);
  assert.equal(readOrders(null).decideAll, false);
});

test("on the default orders, a floor boss hands the run back before the bout; deciding everything sends the agent in", () => {
  assert.deepEqual(decide(atKind("boss", defaultOrders()), defaultOrders(), CONTEXT), { kind: "stop", reason: "before-boss" });
  assert.deepEqual(decide(atKind("boss", everything()), everything(), CONTEXT), { kind: "fight" });
  const boss = STOPS.findIndex((stop) => stop.kind === "boss");
  assert.deepEqual(decide(atKind("boss", defaultOrders()), defaultOrders(), { ...CONTEXT, ack: boss }), { kind: "fight" }, "pressing Auto-continue on it sends the agent in");
});

test("a rare find hands back with its offers in the stop card, as a Your call boon does", () => {
  assert.equal(offersHandedBackAt("rare-find"), "boon");
  assert.equal(offersHandedBackAt("ask-boon"), "boon");
  assert.equal(offersHandedBackAt("before-boss"), null);
  assert.equal(askStopKind("rare-find"), null, "a rare find is not a Your call stop: Auto-continue still passes it");
  assert.equal(offersHandedBack("rare-find", "boon"), true);
  assert.equal(offersHandedBack("rare-find", "supply"), false);
  // A seeded boon with a rare offer on it: the default orders hand it back, deciding everything takes a pick.
  const boon = STOPS.findIndex((stop) => stop.kind === "boon");
  let found = 0;
  for (let seed = 1; seed <= 200 && found < 3; seed += 1) {
    const run = startChain({ ...newRun(FIGHTER, seed, AT), stop: boon }, defaultOrders());
    const step = decide(run, run.orders, CONTEXT);
    if (step.kind !== "stop") continue;
    assert.equal(step.reason, "rare-find", `seed ${seed}`);
    assert.ok(offersFor(run).length > 0);
    assert.notEqual(decide(run, everything(), CONTEXT).kind, "stop", `seed ${seed}: deciding everything picks for you`);
    found += 1;
  }
  assert.ok(found > 0, "some seeded boon deals a rare find");
});

test("deciding everything turns every optional handoff off, without forgetting the player's own settings", () => {
  const orders = { ...defaultOrders(), stops: Object.fromEntries(AUTO_CONTINUE.stops.map((row) => [row.id, true])), decideAll: true };
  for (const row of AUTO_CONTINUE.stops) assert.equal(stopOn(orders, row.id), false, row.id);
  assert.equal(orders.stops.fork, true, "the toggles are kept for when the switch goes off");
  for (const row of AUTO_CONTINUE.stops) assert.equal(stopOn({ ...orders, decideAll: false }, row.id), true, row.id);
  // A Your call boon and a fork both pass on to the orders' own pick.
  assert.notEqual(decide(atKind("boon", orders), orders, CONTEXT).kind, "stop");
  // The always-on stops still hold: new ground and a full Timesheet.
  assert.deepEqual(decide(atKind("boss", orders), orders, { ...CONTEXT, handFloor: 0 }), { kind: "stop", reason: "new-ground" });
  assert.deepEqual(decide(atKind("boss", orders), orders, { ...CONTEXT, timesheetFull: true }), { kind: "stop", reason: "timesheet-full" });
});

test("the stop card offers the bout by hand in one tap, and the sheet's switch greys the stop toggles it overrides", () => {
  const card = readSource("app/ladder/ladder-orders-ui.tsx");
  assert.match(card, /onFightYourself && <button type="button" className="button primary" onClick=\{onFightYourself\}>Fight it yourself<\/button>/);
  assert.match(card, /disabled=\{decided\}/);
  assert.match(card, /<DecideAllSwitch on=\{Boolean\(draft\.decideAll\)\}/);
  assert.match(card, /role="switch" checked=\{on\}/);
  const view = readSource("app/ladder/ladder-run-view.tsx");
  assert.match(view, /const boutAhead = isFight\(stop\?\.kind\) && !ladderBoutPaused\(run\);/, "a paused hand bout resumes from its own panel instead");
  assert.match(view, /onFightYourself=\{boutAhead \? onFightYourself : undefined\}/);
});

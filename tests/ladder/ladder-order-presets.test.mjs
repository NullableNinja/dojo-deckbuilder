// Standing Orders presets (lead, Jan 2; content/field-test.json autoContinue.presets; engine/ladder/order-presets.mjs):
// Careful, Steady and Push set where auto-continue hands the run back, and the HP line it stops at, from data. They
// never change a choice the orders make, the pay or the odds: Steady is exactly today's orders, and a whole run on any
// preset, carried on through its stops, plays the same steps. Every stop card says in one line why it stopped.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";
import { installFakeDom } from "../helpers/fake-dom.mjs";
import { FLOORS, newRun, opponentFor, STOPS } from "../../app/ladder/ladder-run.ts";
import { AUTO_CONTINUE, applyStep, decide, defaultOrders, PRESETS, presetById, presetIntact, readOrders, STOP_WORDS, stopLine, validatePresets, whyStopped, withPreset } from "../../app/ladder/ladder-orders.ts";
import { startChain } from "../../app/mat/auto-continue.ts";

installFakeDom();
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = await import("react");
const { createRoot } = await import("react-dom/client");
const { StopCard } = await import("../../app/ladder/ladder-orders-ui.tsx");
const h = React.createElement;

const FIGHTER = "DDB-CHR-CORE-001";
const AT = "2026-12-11T08:00:00Z";
const CONTEXT = { handFloor: FLOORS.length, unpaid: false, ack: null, timesheetFull: false };
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const preset = (id) => withPreset(defaultOrders(), id);
const atBout = (hpShare, orders) => {
  const run = startChain({ ...newRun(FIGHTER, 5, AT), stop: STOPS.findIndex((stop) => stop.kind === "bout") }, orders);
  return { ...run, hp: Math.floor(hpShare * run.maxHp) };
};

test("the presets are data: three of them, Steady by default and exactly today's orders", () => {
  assert.deepEqual(validatePresets(), []);
  assert.deepEqual(PRESETS.list.map((entry) => entry.label), ["Careful", "Steady", "Push"]);
  assert.equal(defaultOrders().preset, PRESETS.default);
  assert.equal(presetById(PRESETS.default).label, "Steady");
  assert.deepEqual(preset(PRESETS.default), defaultOrders(), "picking Steady changes nothing about today's orders");
  assert.equal(stopLine(defaultOrders()), AUTO_CONTINUE.hpLine, "Steady stops at today's HP line");
  // The data guards Steady: it must keep each row's default and the orders' HP line.
  const drifted = { ...AUTO_CONTINUE, presets: { ...PRESETS, list: PRESETS.list.map((entry) => (entry.id === PRESETS.default ? { ...entry, hpLine: 0.3 } : entry)) } };
  assert.equal(validatePresets(drifted).length, 1);
  const missing = { ...AUTO_CONTINUE, presets: { ...PRESETS, list: PRESETS.list.map((entry) => ({ ...entry, stops: {} })) } };
  assert.ok(validatePresets(missing).length >= AUTO_CONTINUE.stops.length, "every preset says on or off for every stop row");
});

test("Careful adds the elite and every ask at half HP; Push keeps bosses and forks at a quarter", () => {
  const careful = preset("careful");
  for (const row of AUTO_CONTINUE.stops) assert.equal(careful.stops[row.id], true, `Careful: ${row.id}`);
  assert.equal(stopLine(careful), 0.5);
  const push = preset("push");
  assert.deepEqual(Object.keys(push.stops).filter((id) => push.stops[id]).sort(), ["before-boss", "fork", "hp-line"]);
  assert.equal(stopLine(push), 0.25);
});

test("the HP handoff stops at the preset's line, and only there", () => {
  const at = (share, id) => decide(atBout(share, preset(id)), preset(id), CONTEXT);
  assert.deepEqual(at(0.45, "careful"), { kind: "stop", reason: "hp-line" }, "under half on Careful");
  assert.deepEqual(at(0.45, "steady"), { kind: "fight" }, "above 40% on Steady");
  assert.deepEqual(at(0.3, "steady"), { kind: "stop", reason: "hp-line" });
  assert.deepEqual(at(0.3, "push"), { kind: "fight" }, "above a quarter on Push");
  assert.deepEqual(at(0.2, "push"), { kind: "stop", reason: "hp-line" });
});

/** Auto-continue with every bout won at four fifths of the HP it started on; each stop is carried on through by pressing Auto-continue. */
function autoRun(orders, seed) {
  let run = startChain(newRun(FIGHTER, seed, AT), orders);
  let ack = null;
  const steps = [];
  for (let guard = 0; guard < 800 && run.status === "active"; guard += 1) {
    const step = decide(run, orders, { ...CONTEXT, ack });
    if (step.kind === "stop") { assert.notEqual(ack, run.stop, `stuck on "${step.reason}"`); ack = run.stop; continue; }
    steps.push(step);
    run = applyStep(run, step, step.kind === "fight" ? { won: true, hpAfter: Math.max(1, Math.floor(run.hp * 0.8)), opponentId: opponentFor(run) } : undefined);
  }
  return steps;
}

test("a preset changes only where it stops: carried on through its stops, a run plays the same steps on every preset", () => {
  for (const seed of [3, 17, 2026]) {
    const steady = autoRun(preset("steady"), seed);
    assert.deepEqual(autoRun(preset("push"), seed), steady, `Push, seed ${seed}`);
    // Careful's "Your call" stop holds every boon for the player; with the orders deciding everything it plays the same run.
    assert.deepEqual(autoRun({ ...preset("careful"), decideAll: true }, seed), autoRun({ ...preset("steady"), decideAll: true }, seed), `Careful, seed ${seed}`);
  }
});

test("the preset is saved with the orders; an unknown or missing one reads as Steady; a stop switched by hand marks it edited", () => {
  assert.equal(readOrders({ preset: "push", stops: preset("push").stops }).preset, "push");
  assert.equal(readOrders({ preset: "turbo" }).preset, PRESETS.default);
  assert.equal(readOrders({ stops: {} }).preset, PRESETS.default, "orders saved before presets read as Steady");
  const push = preset("push");
  assert.equal(presetIntact(push), true);
  assert.equal(presetIntact({ ...push, stops: { ...push.stops, "before-elite": true } }), false);
  assert.equal(stopLine({ ...push, stops: { ...push.stops, "before-elite": true } }), 0.25, "an edited set keeps its preset's line");
});

test("every stop says in one line why it stopped, the HP line in its preset's words", () => {
  for (const [reason, words] of Object.entries(STOP_WORDS)) assert.match(words.why, /^Stopped: \S/, reason);
  assert.equal(whyStopped("before-elite", defaultOrders()), "Stopped: an elite ahead");
  assert.equal(whyStopped("hp-line", preset("careful")), "Stopped: HP under half");
  assert.equal(whyStopped("hp-line", preset("steady")), "Stopped: HP under 40%");
  assert.equal(whyStopped("hp-line", preset("push")), "Stopped: HP under a quarter");
});

test("the stop card shows the reason over its heading, and screen readers hear it with the heading", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  React.act(() => root.render(h(StopCard, { reason: "before-elite", why: "Stopped: an elite ahead", headingRef: { current: null }, onResume() {}, onUnpaid() {}, onDismiss() {} })));
  const heading = host.querySelector("h2");
  const why = host.querySelector(".chain-stop__why");
  assert.equal(why.textContent, "Stopped: an elite ahead");
  assert.equal(heading.getAttribute("aria-describedby"), why.getAttribute("id"));
  React.act(() => root.unmount());
});

test("no preset, stop or fighter is named in code: the engine reads the rows", () => {
  const engine = read("engine/ladder/order-presets.mjs");
  for (const entry of PRESETS.list) assert.doesNotMatch(engine, new RegExp(`["']${entry.id}["']`), entry.id);
  assert.doesNotMatch(engine, /DDB-/);
  assert.match(read("app/ladder/ladder-orders-ui.tsx"), /PRESETS\.list\.map/, "the sheet lists the presets from data");
});

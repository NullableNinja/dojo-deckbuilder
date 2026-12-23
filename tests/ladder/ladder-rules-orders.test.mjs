// The Ladder's rules audit (lead's backlog item 4), Standing Orders, rerolls and Spare Uniforms: one test per rule, each
// pinning what content/field-test.json says should happen, on the real engine over seeded runs. Every optional stop row
// in every combination, with and without "Let orders decide everything"; the stops that always hold; the fork and the
// grudge match; the Spare Uniform; rerolls; and the sheet's "Next handoff" preview against the chain it predicts.
import "../equivalence/base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import test from "node:test";
import assert from "node:assert/strict";
import "../helpers/tsx-hooks.mjs";
import { BOONS, boutSetup, chooseLane, currentStop, FLOORS, forkFor, grantReroll, newRun, offersFor, placeWords as placeWordsOf, recordBout, rerollOffers, rerollsLeft, STOPS, stopsFor } from "../../app/ladder/ladder-run.ts";
import { applyStep, AUTO_CONTINUE, decide, defaultOrders, nextOrderCheckpoint, stopOn } from "../../app/ladder/ladder-orders.ts";
import { chainStep, startChain } from "../../app/mat/auto-continue.ts";
import config from "../../content/field-test.json" with { type: "json" };

const FIGHTER = "DDB-CHR-CORE-001";
const AT = "2026-12-11T08:00:00Z";
const STOP_IDS = AUTO_CONTINUE.stops.map((row) => row.id);
const CONTEXT = { handFloor: FLOORS.length, unpaid: false, timesheetFull: false, ack: null };
const fresh = (seed = 5) => newRun(FIGHTER, seed, AT);
const at = (kind, seed = 5) => ({ ...fresh(seed), stop: STOPS.findIndex((stop) => stop.kind === kind) });
const ordersWith = (on, decideAll = false) => ({ ...defaultOrders(), stops: Object.fromEntries(STOP_IDS.map((id) => [id, on.includes(id)])), decideAll });
const belowLine = (run) => ({ ...run, hp: Math.max(1, Math.floor(run.maxHp * AUTO_CONTINUE.hpLine) - 1) });
const winning = (run) => ({ won: true, hpAfter: run.hp, opponentId: boutSetup(run).opponentId, text: "won", merit: null, unpaid: false });
const losing = (run) => ({ won: false, hpAfter: 0, opponentId: boutSetup(run).opponentId, text: "lost", merit: null, unpaid: false });

/** A seeded boon whose offers hold a rare find (dealt at autoContinue.rareWeight or below), and one whose offers do not. */
function boons() {
  const rare = new Set(BOONS.filter((boon) => boon.weight <= AUTO_CONTINUE.rareWeight).map((boon) => boon.id));
  let rareBoon = null, plainBoon = null;
  for (let seed = 1; seed < 500 && !(rareBoon && plainBoon); seed += 1) {
    const run = at("boon", seed);
    if (offersFor(run).some((offer) => rare.has(offer.boon))) rareBoon ??= run; else plainBoon ??= run;
  }
  return { rareBoon, plainBoon };
}

/** A seeded run standing on its first fork, and one standing on a grudge match reached through it. */
function forkAndRival() {
  let fork = null, rival = null;
  for (let seed = 1; seed < 300 && !(fork && rival); seed += 1) {
    const run = fresh(seed);
    const index = stopsFor(run).findIndex((stop) => stop.kind === "fork");
    if (index < 0) continue;
    fork ??= { ...run, stop: index };
    for (const lane of forkFor({ ...run, stop: index }).lanes) {
      const next = chooseLane({ ...run, stop: index }, lane.id);
      if (!rival && currentStop(next)?.kind === "rival") rival = next;
    }
  }
  return { fork, rival };
}

test("every optional stop, in every combination, hands back exactly when it applies; decide-everything turns them all off", () => {
  const { rareBoon, plainBoon } = boons();
  // What each stop row is for, by its label: the stops each kind of place can hand back for.
  const places = [
    { name: "a floor boss", run: at("boss"), applies: ["before-boss"] },
    { name: "a floor boss below the HP line", run: belowLine(at("boss")), applies: ["before-boss", "hp-line"] },
    { name: "an elite", run: at("elite"), applies: ["before-elite"] },
    { name: "a bout", run: at("bout"), applies: [] },
    { name: "a bout below the HP line", run: belowLine(at("bout")), applies: ["hp-line"] },
    { name: "a boon with a rare find", run: rareBoon, applies: ["rare-find", "ask-boon"] },
    { name: "a boon without one", run: plainBoon, applies: ["ask-boon"] },
  ];
  for (let mask = 0; mask < 1 << STOP_IDS.length; mask += 1) for (const decideAll of [false, true]) {
    const orders = ordersWith(STOP_IDS.filter((_, index) => mask & (1 << index)), decideAll);
    for (const place of places) for (const ack of [null, place.run.stop]) {
      const step = decide(place.run, orders, { ...CONTEXT, ack });
      // Pressing Auto-continue on a stop acknowledges it; a "Your call" stop (askAt) asks every time.
      const live = place.applies.filter((id) => stopOn(orders, id) && (ack === null || AUTO_CONTINUE.stops.find((row) => row.id === id).askAt));
      const label = `${place.name}, stops ${mask.toString(2)}, decide-everything ${decideAll}, acknowledged ${ack !== null}`;
      if (live.length) assert.ok(step.kind === "stop" && live.includes(step.reason), `${label}: ${JSON.stringify(step)}`);
      else assert.notEqual(step.kind, "stop", `${label}: ${JSON.stringify(step)}`);
    }
  }
});

test("the stops marked always still hold when the orders decide everything; Keep going unpaid passes a full Timesheet", () => {
  const bout = at("bout");
  const all = ordersWith(STOP_IDS, true);
  assert.deepEqual(decide(bout, all, { ...CONTEXT, timesheetFull: true }), { kind: "stop", reason: "timesheet-full" });
  assert.deepEqual(decide(bout, all, { ...CONTEXT, handFloor: 0 }), { kind: "stop", reason: "new-ground" });
  assert.deepEqual(decide({ ...bout, status: "lost" }, all, CONTEXT), { kind: "stop", reason: "run-over" });
  assert.deepEqual(decide(bout, all, { ...CONTEXT, timesheetFull: true, unpaid: true }), { kind: "fight" });
});

test("a fork hands back only on its own stop; the grudge match only on its own stop, off the clock and past the HP line", () => {
  const { fork, rival } = forkAndRival();
  assert.ok(fork && rival, "seeds reach a fork and a grudge match");
  assert.deepEqual(decide(fork, ordersWith(["fork"]), CONTEXT), { kind: "stop", reason: "fork" });
  assert.equal(decide(fork, ordersWith(["fork"]), { ...CONTEXT, ack: fork.stop }).kind, "lane", "Auto-continue on the fork lets the orders pick");
  assert.equal(decide(fork, ordersWith(["fork"], true), CONTEXT).kind, "lane");
  assert.deepEqual(decide(rival, ordersWith(["before-rival"]), CONTEXT), { kind: "stop", reason: "before-rival" });
  assert.deepEqual(decide(rival, ordersWith(["before-rival"], true), CONTEXT), { kind: "fight" });
  assert.deepEqual(decide(rival, ordersWith([]), { ...CONTEXT, timesheetFull: true }), { kind: "fight" }, "off the clock: no Timesheet");
  assert.deepEqual(decide({ ...rival, hp: 1 }, ordersWith(["hp-line"]), CONTEXT), { kind: "fight" }, "only its own toggle");
});

test("a Spare Uniform: a lost bout retries at half HP on the same stop against the damaged opponent; the next loss ends the run", () => {
  const bout = at("bout");
  assert.equal(bout.spares, config.spareUniforms);
  const opening = boutSetup(bout);
  const retry = recordBout(bout, { stop: bout.stop, won: false, hpAfter: 0, opponentId: opening.opponentId, auto: true, opponentHpAfter: 3 });
  assert.equal(retry.stop, bout.stop);
  assert.equal(retry.hp, Math.ceil(bout.maxHp / 2));
  assert.equal(retry.spares, config.spareUniforms - 1);
  assert.equal(boutSetup(retry).opponentId, opening.opponentId);
  assert.equal(boutSetup(retry).position.seats[1].hp, 3, "the opponent keeps the damage from the last try");
  for (const [orders, handsBack] of [[ordersWith(["spare-used"]), "spare-used"], [ordersWith([]), null], [ordersWith(["spare-used"], true), null]]) {
    const step = chainStep(startChain(bout, orders), { ...CONTEXT }, { timesheetFull: () => false, fight: losing });
    assert.equal(step.stop, handsBack);
  }
  const last = chainStep(startChain({ ...bout, spares: 0 }, ordersWith([])), { ...CONTEXT }, { timesheetFull: () => false, fight: losing });
  assert.equal(last.run.status, "lost");
  assert.equal(last.stop, "run-over");
});

test("rerolls: rerollsPerRun to start, three new offers for one, never past maxRerollsPerRun, and the orders use it only when nothing scores", () => {
  const boon = at("boon");
  assert.equal(rerollsLeft(boon), config.rerollsPerRun);
  const rerolled = rerollOffers(boon);
  assert.equal(offersFor(rerolled).length, config.offers);
  assert.notDeepEqual(offersFor(rerolled), offersFor(boon));
  assert.equal(rerollsLeft(rerolled), config.rerollsPerRun - 1);
  assert.equal(rerollOffers({ ...rerolled, rerolls: 0 }).rerolls, 0, "none left: nothing changes");
  assert.equal(rerollOffers(at("bout")).rerolls, config.rerollsPerRun, "a bout has nothing to reroll");
  const spent = Object.values(grantReroll(rerolled).rerolled).reduce((sum, count) => sum + count, 0);
  assert.ok(spent + rerollsLeft(grantReroll(rerolled)) <= config.maxRerollsPerRun);
  // Whole runs on "Use it when nothing scores above 0": a reroll only with one left, and some runs use it.
  let used = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    const orders = ordersWith([]);
    orders.choices.reroll = "nothing-scores";
    let run = startChain(fresh(seed), orders);
    let reason = null;
    for (let step = 0; step < 400 && reason !== "run-over"; step += 1) {
      const before = run;
      const next = chainStep(run, CONTEXT, { timesheetFull: () => false, fight: winning });
      if (next.step.kind === "reroll") { used += 1; assert.ok(rerollsLeft(before) > 0, `seed ${seed}: a reroll with none left`); }
      ({ run, stop: reason } = next);
    }
  }
  assert.ok(used > 0, "the orders' reroll fires in whole runs");
  for (let seed = 1; seed <= 60; seed += 1) assert.notEqual(decide(at("boon", seed), ordersWith([]), CONTEXT).kind, "reroll", "Keep it for me: never");
});

test("the sheet's Next handoff names the stop and reason the chain really stops at, from anywhere in a run", () => {
  for (let seed = 1; seed <= 120; seed += 1) {
    const orders = defaultOrders();
    orders.stops.fork = seed % 2 === 0;
    orders.stops["ask-boon"] = seed % 3 === 0;
    let run = startChain(fresh(seed), orders);
    for (let step = 0; step < seed % 40 && run.status === "active"; step += 1) run = chainStep(run, CONTEXT, { timesheetFull: () => false, fight: winning }).run;
    if (run.status !== "active") continue;
    const context = { ...CONTEXT, ack: run.stop };
    const predicted = nextOrderCheckpoint(run, orders, context);
    let cursor = run, acknowledged = run.stop, actual = null;
    for (let step = 0; step < 60 && !actual; step += 1) {
      const next = decide(cursor, orders, { ...context, ack: acknowledged });
      if (next.kind === "stop" || next.kind === "fight") actual = { where: placeWordsOf(cursor), reason: next.kind === "stop" ? next.reason : null };
      else { cursor = applyStep(cursor, next); acknowledged = null; }
    }
    assert.deepEqual(predicted, actual, `seed ${seed}`);
  }
});

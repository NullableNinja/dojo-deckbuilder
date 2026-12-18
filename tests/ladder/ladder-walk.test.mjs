// Ladder v2 (plan 3, docs/ladder-v2/contract.md "Phase 2 API"): half floors on the walk, richer stops, grudge matches
// off the clock, the merchant, the Infirmary's choice, the Building Notice and Standing Orders for every new stop.
// Bouts are stubbed (won at the HP they started on) so whole runs stay fast; tests/ladder/ladder-run.test.mjs plays real ones.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { boutSetup, buyOffer, careerFacts, chooseCorridor, chooseIncident, chooseInfirmary, chooseLane, currentStop, FLOORS, forkFor, GRUDGE_EVENT_KIND, halfFloorFor, incidentFor, infirmaryFor, isFight, leaveShop, newRun, nextBest, opponentFor, passStop, pettyCash, readFieldTest, recordBout, rivalFor, shopFor, stopsFor, todaysNotice, twistFor, bossTitle, STOPS } from "../../app/ladder/ladder-run.ts";
import { applyStep, decide, defaultOrders, stepWords, validateAutoContinue } from "../../app/ladder/ladder-orders.ts";
import { fileChainBout } from "../../app/mat/auto-continue.ts";
import { createCareerStore } from "../../app/career/career.ts";
import { FIELD_TEST_KEY } from "../../app/ladder/ladder-status.ts";
import { resetSaveBackends, saveStorage, setSaveBackend } from "../../app/platform/save-store.ts";

const FIGHTER = "DDB-CHR-CORE-001";
const AT = "2026-12-12T10:00:00.000Z";
const CONTEXT = { handFloor: FLOORS.length, timesheetFull: false, unpaid: false };
const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const CONFIG = readJson("../../content/field-test.json");
const EVENTS = readJson("../../content/ladder-events.json").events;

/** Auto-continue on default orders with every bout won at the HP it started on; stop cards are carried on through. */
function autoRun(run, orders = defaultOrders()) {
  const visited = [];
  let ack = null;
  for (let guard = 0; guard < 800 && run.status === "active"; guard += 1) {
    const step = decide(run, orders, { ...CONTEXT, ack });
    if (step.kind === "stop") { assert.notEqual(ack, run.stop, `stuck on "${step.reason}" at stop ${run.stop}`); ack = run.stop; continue; }
    visited.push(run.stop);
    const words = step.kind === "fight" ? null : stepWords(run, step);
    const next = applyStep(run, step, step.kind === "fight" ? { won: true, hpAfter: run.hp, opponentId: opponentFor(run) } : undefined);
    assert.notEqual(next, run, `step ${JSON.stringify(step)} (${words}) moved nothing at stop ${run.stop}`);
    run = next;
  }
  return { run, visited };
}

// Every run deals the Second Printing (cut-over M12 step 4a); a run recorded on the First Printing walks the same.
test("a seeded run climbs every floor and every half floor on Standing Orders, and replays exactly, whatever printing it recorded", () => {
  for (const edition of ["first-printing", "second-printing"]) {
    for (const seed of [3, 17, 2026]) {
      const start = { ...newRun(FIGHTER, seed, AT), edition };
      const { run, visited } = autoRun(start);
      assert.equal(run.status, "won", `${edition} seed ${seed}`);
      const stops = stopsFor(run);
      const halves = new Set(visited.map((index) => stops[index]).filter((stop) => stop.segment === "half").map((stop) => stop.half));
      assert.deepEqual([...halves].sort(), [0, 1, 2, 3, 4, 5], "every half floor visited");
      assert.equal(Object.keys(run.lanes).length, 6, "a route chosen at every fork");
      for (const index of visited) { const stop = stops[index]; if (stop.lane) assert.equal(run.lanes[stop.half], stop.lane, "the route not taken is skipped"); }
      assert.ok(run.eventsSeen.length > 20 && new Set(run.eventsSeen).size === run.eventsSeen.length, "no event repeats inside a run");
      const again = autoRun({ ...newRun(FIGHTER, seed, AT), edition });
      assert.deepEqual(again.visited, visited, "the same seed and choices walk the same stops");
      assert.deepEqual(again.run, run, "and end in the same run");
      if (edition === "first-printing") assert.deepEqual({ ...run, edition: "second-printing" }, autoRun(newRun(FIGHTER, seed, AT)).run, "the recorded printing changes nothing");
    }
  }
});

test("the walk: one skeleton length, half floors count as the floor above, a new floor heals on entering its half floor", () => {
  const run = newRun(FIGHTER, 11, AT);
  const stops = stopsFor(run);
  assert.equal(stops.length, STOPS.length);
  assert.equal(stops.filter((stop) => stop.segment === "half").length, 6 * 10);
  const head = stops.findIndex((stop) => stop.segment === "half");
  assert.equal(stops[head].floor, stops[head - 1].floor + 1, "a half floor counts as the floor above it");
  assert.equal(halfFloorFor(run, head).number, "1½");
  // Clearing the floor boss enters the half floor at full HP; HP spent on the half floor carries into the floor.
  const boss = head - 1;
  const entered = recordBout({ ...run, stop: boss, hp: 5 }, { stop: boss, won: true, hpAfter: 3, opponentId: "x", auto: true });
  assert.equal(entered.stop, head);
  assert.equal(entered.hp, entered.maxHp);
  const tail = stops.findIndex((stop, index) => index > head && stop.segment === "floor") - 1;
  const hurt = { ...entered, stop: tail, hp: 9, lanes: { 0: "a" } };
  assert.equal(stops[tail].kind, "corridor", "the corridor is the half floor's last stop");
  // Keep the first die; a corridor event is walked away from.
  const kept = chooseCorridor(hurt, 0);
  const climbed = kept.stop === hurt.stop ? chooseCorridor(kept, 1) : kept;
  assert.equal(stops[climbed.stop].segment, "floor");
  assert.ok(climbed.hp < climbed.maxHp, "no second heal on the floor itself");
});

test("both routes at every fork are reachable, and the fork's words come from the data", () => {
  const run = newRun(FIGHTER, 5, AT);
  const stops = stopsFor(run);
  stops.forEach((stop, index) => {
    if (stop.kind !== "fork") return;
    const here = { ...run, stop: index };
    const fork = forkFor(here);
    assert.equal(fork.lanes.length, 2);
    assert.ok(fork.trade && fork.lanes.every((lane) => lane.stops.length === 2 && lane.name && lane.prize));
    for (const lane of ["a", "b"]) {
      const next = chooseLane(here, lane);
      assert.equal(stopsFor(next)[next.stop].lane, lane);
      assert.equal(next.lanes[stop.half], lane);
    }
  });
  const trades = new Set(stops.filter((stop) => stop.kind === "fork").map((stop) => stop.trade));
  assert.ok(trades.size >= 3, "a run's forks vary what they trade");
});

test("a grudge match is off the clock: a loss limps on and spends no Spare Uniform; a win pays Petty Cash", () => {
  let found = null;
  for (let seed = 1; seed < 400 && !found; seed += 1) {
    const run = newRun(FIGHTER, seed, AT);
    const index = stopsFor(run).findIndex((stop) => stop.kind === "rival");
    if (index >= 0) found = { ...run, stop: index, lanes: { [stopsFor(run)[index].half]: stopsFor(run)[index].lane } };
  }
  assert.ok(found, "a run deals a grudge match");
  const rival = rivalFor(found);
  assert.ok(rival.title && rival.text && rival.stakes && rival.opponentId !== FIGHTER);
  const setup = boutSetup(found);
  assert.equal(setup.event.kind, GRUDGE_EVENT_KIND, "a distinct match kind: no Merit, no Timesheet");
  assert.equal(setup.opponentId, rival.opponentId);
  const skipped = passStop(found);
  assert.ok(skipped.stop > found.stop, "declining a grudge moves to the next stop");
  assert.deepEqual([skipped.hp, skipped.spares, skipped.cash, skipped.bouts], [found.hp, found.spares, found.cash, found.bouts], "no fight, reward or penalty is filed");
  const lost = recordBout(found, { stop: found.stop, won: false, hpAfter: 0, opponentId: rival.opponentId, auto: true });
  assert.equal(lost.status, "active", "a grudge loss never ends the run");
  assert.equal(lost.spares, found.spares, "and spends no Spare Uniform");
  assert.equal(lost.hp, Math.min(found.hp, Math.ceil(found.maxHp * CONFIG.rival.lossHpShare)));
  assert.ok(lost.stop > found.stop);
  const won = recordBout(found, { stop: found.stop, won: true, hpAfter: found.hp, opponentId: rival.opponentId, auto: true });
  assert.equal(pettyCash(won), pettyCash(found) + CONFIG.pettyCash.perWin.rival + (won.cash - found.cash - CONFIG.pettyCash.perWin.rival));
  assert.ok(pettyCash(won) >= CONFIG.pettyCash.perWin.rival);
});

test("a grudge match files 0 Merit and is never charged to the Timesheet, on auto or by hand", () => {
  let filed = 0;
  const filers = { fileResult: () => { filed += 1; return { merit: 99 }; }, recordPersonnel: () => {} };
  const session = { save: () => ({ decisions: [] }), setup: { mode: "quick-duel", seed: 1, fighters: ["a", "b"] }, game: { events: [], winner: 0, round: 6 } };
  const receipt = { matchId: "grudge-1", mode: "quick-duel", table: "auto-battle", result: "win", rounds: 6, difficulty: "certified", promotions: 0, opponents: 1, event: GRUDGE_EVENT_KIND };
  assert.equal(fileChainBout({ receipt, session }, false, filers, AT), 0);
  assert.equal(filed, 0, "auto-continue files nothing for it");
  const map = new Map();
  const storage = { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
  const store = createCareerStore({ storage: () => storage, now: () => new Date(AT), random: () => 0.42 });
  const before = store.get().state;
  const payroll = store.recordMatch({ ...receipt, table: "vs-bots" });
  assert.equal(payroll.merit, 0);
  assert.equal(payroll.reason, "off-the-clock");
  assert.deepEqual(store.get().state.timesheet, before.timesheet, "the Timesheet is untouched");
  assert.equal(store.recordMatch({ ...receipt, matchId: "plain-1", table: "vs-bots", event: "field-test" }).eligible, true, "a floor bout still pays");
});

test("the merchant sells for Petty Cash and stays open; the Infirmary is a choice; a second beat stays on its stop", () => {
  const run = newRun(FIGHTER, 9, AT);
  const shopAt = stopsFor(run).findIndex((stop) => stop.kind === "shop" && stop.part === "tail");
  const shop = { ...run, stop: shopAt, cash: 20 };
  const stall = shopFor(shop);
  assert.ok(stall.name && stall.keeper && stall.offers.length >= 3);
  assert.deepEqual(shopFor({ ...shop }), stall, "seeded per stop");
  const bought = buyOffer(shop, 0);
  assert.equal(bought.stop, shopAt, "buying keeps you at the counter");
  assert.equal(pettyCash(bought), 20 - stall.offers[0].price);
  assert.equal(shopFor(bought).offers[0].sold, true);
  assert.equal(buyOffer(bought, 0), bought, "sold once");
  assert.equal(buyOffer({ ...shop, cash: 0 }, 0).cash, 0, "no credit");
  assert.ok(leaveShop(bought).stop > shopAt);
  const infirmaryAt = stopsFor(run).findIndex((stop) => stop.kind === "infirmary");
  const ward = { ...run, stop: infirmaryAt, hp: 5 };
  const choices = infirmaryFor(ward).choices;
  assert.equal(choices.length, CONFIG.infirmary.choices.length);
  assert.ok(chooseInfirmary(ward, 0).hp > 5 && chooseInfirmary(ward, 0).stop > infirmaryAt);
  // A second beat: find a dealt incident with a `then` option.
  for (let seed = 1; seed < 300; seed += 1) {
    const base = newRun(FIGHTER, seed, AT);
    for (let index = 0; index < stopsFor(base).length; index += 1) {
      const here = { ...base, stop: index };
      const incident = incidentFor(here);
      const beat = incident?.choices.findIndex((choice) => choice.then);
      if (incident && beat >= 0) {
        const first = chooseIncident(here, beat);
        assert.equal(first.stop, index, "a second beat stays on the stop");
        const second = incidentFor(first);
        assert.equal(second.beat, 2);
        assert.equal(second.id, incident.id);
        const done = chooseIncident(first, 0);
        assert.ok(done.stop > index && done.eventsSeen.includes(incident.id) && !done.beat);
        return;
      }
    }
  }
  assert.fail("no second beat dealt");
});

test("errands pay off at their door; the Building Notice is today's and twists every bout; elites and bosses carry twists", () => {
  const run = newRun(FIGHTER, 21, AT);
  const errand = EVENTS.find((event) => event.deck === "errand" && event.payoff === "door");
  const door = stopsFor(run).findIndex((stop) => stop.payoffs === "door");
  const flagged = { ...run, stop: door, flags: [errand.sets] };
  assert.equal(incidentFor(flagged).deck, "payoff", "a due payoff comes first");
  assert.notEqual(incidentFor({ ...flagged, flags: [] }).deck, "payoff");
  // The Notice: the same for a date, copied on at start, a seat-only twist in every bout.
  const notice = todaysNotice(new Date(AT));
  assert.deepEqual(run.buildingNotice, notice);
  assert.ok(notice.line.length < 80);
  const withTwist = EVENTS.find((event) => event.deck === "notice" && event.twist?.you?.hp);
  const boutAt = stopsFor(run).findIndex((stop) => stop.kind === "bout");
  const plain = boutSetup({ ...run, stop: boutAt, buildingNotice: undefined });
  const twisted = boutSetup({ ...run, stop: boutAt, buildingNotice: { id: withTwist.id, title: withTwist.title, line: withTwist.line } });
  assert.equal(twisted.position.seats[0].hp, Math.max(1, plain.position.seats[0].hp + withTwist.twist.you.hp));
  // An edge from an incident applies to the next bout once.
  const edged = { ...run, stop: boutAt, buildingNotice: undefined, edges: { next: { them: { hp: -3 } } } };
  assert.equal(boutSetup(edged).position.seats[1].hp, plain.position.seats[1].hp - 3);
  assert.deepEqual(recordBout(edged, { stop: boutAt, won: true, hpAfter: run.hp, opponentId: "x", auto: true }).edges, {});
  // Elite twists, boss Cases from bossCasesFrom, boss titles.
  const stops = stopsFor(run);
  stops.forEach((stop, index) => {
    if (stop.kind === "elite") assert.equal(twistFor(run, index).kind, "twist");
    if (stop.kind === "boss") assert.equal(twistFor(run, index)?.kind, stop.floor >= CONFIG.bossCasesFrom ? "case" : undefined);
  });
  FLOORS.forEach((_, floor) => assert.ok(bossTitle(floor)));
  // Petty Cash on a floor win.
  const won = recordBout({ ...run, stop: boutAt }, { stop: boutAt, won: true, hpAfter: run.hp, opponentId: "x", auto: true });
  assert.equal(pettyCash(won), CONFIG.pettyCash.perWin.bout);
});

test("Standing Orders: forks, the merchant, the Infirmary, grudge stops and safe-above-line, all from data", () => {
  assert.deepEqual(validateAutoContinue(), []);
  const orders = defaultOrders();
  const run = newRun(FIGHTER, 33, AT);
  const stops = stopsFor(run);
  const forkAt = stops.findIndex((stop) => stop.kind === "fork");
  const fork = { ...run, stop: forkAt };
  const fight = forkFor(fork).lanes.find((lane) => lane.tags.includes("fight"));
  const quiet = forkFor(fork).lanes.find((lane) => lane.tags.includes("quiet"));
  const step = decide(fork, orders, { ...CONTEXT, ack: null });
  assert.equal(step.kind, "lane");
  if (fight) assert.equal(step.lane, fight.id, "the fight route above the line");
  if (quiet) assert.equal(decide({ ...fork, hp: 1 }, orders, { ...CONTEXT, ack: null }).lane, quiet.id, "the quiet one below it");
  assert.match(stepWords(fork, step), /^Took /);
  assert.deepEqual(decide(fork, { ...orders, choices: { ...orders.choices, fork: "ask" } }, { ...CONTEXT, ack: null }), { kind: "stop", reason: "fork" });
  assert.deepEqual(decide(fork, { ...orders, stops: { ...orders.stops, fork: true } }, { ...CONTEXT, ack: null }), { kind: "stop", reason: "fork" });
  assert.equal(decide(fork, { ...orders, stops: { ...orders.stops, fork: true } }, { ...CONTEXT, ack: forkAt }).kind, "lane", "asked once");
  // A grudge match: its own stop toggle, and no Timesheet stop.
  const rivalAt = stops.findIndex((stop) => stop.kind === "rival");
  if (rivalAt >= 0) {
    const rival = { ...run, stop: rivalAt };
    assert.deepEqual(decide(rival, { ...orders, stops: { ...orders.stops, "before-rival": true } }, { ...CONTEXT, ack: null }), { kind: "stop", reason: "before-rival" });
    assert.equal(decide(rival, orders, { ...CONTEXT, timesheetFull: true, ack: null }).kind, "fight", "off the clock: a full Timesheet does not stop it");
  }
  // The merchant: buys best value per Petty Cash, or saves.
  const shop = { ...run, stop: stops.findIndex((stop) => stop.kind === "shop"), cash: 30 };
  const buy = decide(shop, orders, { ...CONTEXT, ack: null });
  assert.equal(buy.kind, "buy");
  assert.match(stepWords(shop, buy), /^Bought .+ for \d+ Petty Cash\.$/);
  assert.equal(decide(shop, { ...orders, choices: { ...orders.choices, shop: "save" } }, { ...CONTEXT, ack: null }).kind, "leave");
  assert.equal(decide({ ...shop, cash: 0 }, orders, { ...CONTEXT, ack: null }).kind, "leave");
  // The Infirmary: the biggest heal below the rest line, else the best value.
  const ward = { ...run, stop: stops.findIndex((stop) => stop.kind === "infirmary") };
  const heals = infirmaryFor(ward).choices.map((choice) => choice.effects.filter((effect) => effect.kind === "hp").reduce((sum, effect) => sum + effect.amount, 0));
  const hurt = decide({ ...ward, hp: 3 }, orders, { ...CONTEXT, ack: null });
  assert.equal(hurt.kind, "infirmary");
  assert.equal(heals[hurt.index], Math.max(...heals));
  assert.equal(decide({ ...ward, hp: 3 }, { ...orders, choices: { ...orders.choices, infirmary: "rest" } }, { ...CONTEXT, ack: null }).index, hurt.index);
  // Safe above the line: never a choice whose worst case falls below the line while a safe one exists.
  for (let seed = 1; seed <= 60; seed += 1) {
    const base = newRun(FIGHTER, seed, AT);
    stopsFor(base).forEach((stop, index) => {
      if (stop.kind !== "event") return;
      const here = { ...base, stop: index, hp: Math.ceil(base.maxHp * 0.6) };
      const incident = incidentFor(here);
      if (!incident) return;
      const step = decide(here, orders, { ...CONTEXT, ack: null });
      assert.equal(step.kind, "incident");
      assert.ok(!incident.choices[step.index].disabled, "never a choice the run cannot pay for");
    });
  }
});

test("saves: a plan-2 run in progress is set aside, old records still read, and the career counts events and runs", () => {
  const store = new Map();
  setSaveBackend("local", () => ({ getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: (key) => store.delete(key), key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; } }));
  try {
    const old = { ...newRun(FIGHTER, 4, AT), plan: 2, layouts: undefined, stop: 9 };
    const oldBest = { floors: 3, wins: 5, runsWon: 0, byFighter: { [FIGHTER]: { runs: 2, bestFloor: 3, passed: 0, wins: 5 } } };
    saveStorage.setItem(FIELD_TEST_KEY, JSON.stringify({ run: old, best: oldBest }));
    const read = readFieldTest();
    assert.equal(read.run, null, "an older plan cannot continue");
    assert.equal(read.best.floors, 3);
    assert.equal(read.best.byFighter[FIGHTER].handFloor, 3, "grandfathered");
    assert.equal(careerFacts(read.best).runsFinished, 0);
    const finished = { ...newRun(FIGHTER, 4, AT), status: "lost", eventsSeen: ["a", "b"] };
    const best = nextBest(read.best, null, finished);
    assert.equal(best.runsFinished, 1);
    assert.deepEqual(best.eventsSeen, { a: 1, b: 1 });
    const facts = careerFacts({ eventsSeen: { [EVENTS[0].id]: 1 }, runsFinished: 4 });
    assert.ok(!facts.fresh.includes(EVENTS[0].id) && facts.fresh.length > 50);
    const fresh = newRun(FIGHTER, 4, AT, 0, null, [], facts);
    assert.deepEqual([fresh.fresh.length, fresh.runsFinished], [facts.fresh.length, 4]);
  } finally { resetSaveBackends(); }
});

test("no ID branches: the run model and the run engine name no event, card, fighter or layout", () => {
  const ids = new Set([
    ...EVENTS.map((event) => event.id),
    ...CONFIG.halfFloorShape.layouts.map((layout) => layout.id),
    ...readJson("../../app/data/cards.json").cards.map((card) => card.catalogId),
    ...readJson("../../content/editions/second-printing/runtime.json").cards.map((card) => card.catalogId),
  ]);
  const engine = readdirSync(new URL("../../engine/run/", import.meta.url)).filter((name) => name.endsWith(".mjs")).map((name) => `../../engine/run/${name}`);
  for (const path of ["../../app/ladder/ladder-run.ts", "../../app/ladder/ladder-orders.ts", ...engine]) {
    const source = readFileSync(new URL(path, import.meta.url), "utf8");
    const literals = [...source.matchAll(/["'`]([A-Za-z0-9-]+)["'`]/g)].map((match) => match[1]);
    const named = literals.filter((literal) => ids.has(literal));
    assert.deepEqual(named, [], `${path} names ${named.join(", ")}`);
  }
});

test("every Phase 2 stop kind is cleared by a step, and a fight stop is still a fight", () => {
  const run = newRun(FIGHTER, 8, AT);
  const kinds = new Set(stopsFor(run).map((stop) => stop.kind));
  for (const kind of ["fork", "shop", "infirmary", "event", "bout", "elite", "boss", "boon", "supply", "vending"]) assert.ok(kinds.has(kind), kind);
  assert.ok(isFight("rival"));
  assert.equal(currentStop({ ...run, stop: stopsFor(run).length }), null);
});

test("the Run Report can tell an errand that paid off from one turned down, and an Off the Clock elite drops no key", async () => {
  const { errandOutcome, eliteDrops } = await import("../../app/ladder/ladder-run.ts");
  /** Walk on default orders, taking a route with an errand at each fork and answering the errand with `pick`. */
  const walk = (seed, pick) => {
    let run = newRun(FIGHTER, seed, AT);
    let ack = null;
    for (let guard = 0; guard < 800 && run.status === "active"; guard += 1) {
      const stop = currentStop(run);
      if (stop.kind === "fork") {
        const lanes = stopsFor(run).filter((item) => item.half === stop.half && item.lane);
        const errandLane = lanes.find((item) => item.deck === "errand")?.lane;
        run = chooseLane(run, errandLane ?? "a");
        continue;
      }
      if (stop.deck === "errand" && incidentFor(run)) { run = chooseIncident(run, pick); continue; }
      const step = decide(run, defaultOrders(), { ...CONTEXT, ack });
      if (step.kind === "stop") { ack = run.stop; continue; }
      run = applyStep(run, step, step.kind === "fight" ? { won: true, hpAfter: run.hp, opponentId: opponentFor(run) } : undefined);
    }
    return run;
  };
  const errandStops = (run) => stopsFor(run).flatMap((stop, at) => (stop.deck === "errand" && (!stop.lane || run.lanes?.[stop.half] === stop.lane) ? [at] : []));
  const taken = walk(5, 0);
  const outcomes = errandStops(taken).map((at) => errandOutcome(taken, at));
  assert.ok(outcomes.length > 0, "the walk met an errand");
  assert.ok(outcomes.includes("paid"), `a taken errand pays off by its door (${outcomes})`);
  const declined = walk(5, 1);
  assert.deepEqual([...new Set(errandStops(declined).map((at) => errandOutcome(declined, at)))], ["declined"]);
  // Off the Clock: the elite's line and spoils carry no Locker Key.
  for (let seed = 1; seed < 400; seed += 1) {
    const run = newRun(FIGHTER, seed, AT);
    const at = stopsFor(run).findIndex((stop, index) => stop.kind === "elite" && twistFor(run, index)?.noReward);
    if (at < 0) continue;
    assert.deepEqual(eliteDrops(run, at), []);
    const won = recordBout({ ...run, stop: at }, { stop: at, won: true, hpAfter: run.hp, opponentId: "x", auto: true });
    assert.equal(won.equipment.length, run.equipment.length);
    return;
  }
  assert.fail("no seed dealt Off the Clock");
});

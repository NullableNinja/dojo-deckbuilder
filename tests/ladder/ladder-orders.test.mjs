// Standing Orders and auto-continue on the Corporate Ladder (docs/proposals/progression-plan.md §3.3, milestone M4):
// a run on orders equals the same choices made by hand, every stop fires, the orders keep their own rules, the
// Timesheet is never exceeded, and bouts played unpaid pay no Merit and earn no Seniority.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BOONS, boutSetup, buyOffer, canAfford, readFieldTest, chooseCorridor, chooseIncident, chooseInfirmary, chooseLane, currentStop, leaveShop, outcomesOf, FLOORS, handFloorOf, handShare, incidentFor, isFight, newRun, nextBest, offersFor, passStop, recordBout, rerollOffers, STOPS, takeOffer } from "../../app/ladder/ladder-run.ts";
import { afterHandBack, AUTO_CONTINUE, decide, defaultOrders, nextOrderCheckpoint, RESUMES_AFTER_ANSWER, STOP_WORDS, readOrders, readOrdersPreference, validateAutoContinue, writeOrdersPreference, ORDERS_KEY } from "../../app/ladder/ladder-orders.ts";
import { chainStep, chainTally, fileChainBout, logBeforeReel, startChain, stopChain } from "../../app/mat/auto-continue.ts";
import { autoBattle } from "../../app/ladder/ladder-bout.ts";
import { withEdition } from "../../app/play/editions.ts";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { takeOfferInto } from "../../app/ladder/run-kit.ts";
import { FIELD_TEST_KEY } from "../../app/ladder/ladder-status.ts";
import { resetSaveBackends, saveStorage, setSaveBackend } from "../../app/platform/save-store.ts";
import { FIGHTERS as RUN_FIGHTERS } from "../../app/ladder/run-kit.ts";
import { pinRoster } from "../fixtures/base-roster.mjs";

// The fixture roster (the base 41): seeded Ladder runs deal opponents from it, so a fighter dropped in
// content/additions/ never moves a recorded run. Real play deals every fighter.
pinRoster(RUN_FIGHTERS);

const FIGHTER = "DDB-CHR-CORE-001";
const ALL_FLOORS = FLOORS.length;
const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const packs = readJson("../../content/packs.json");
const economy = loadEconomy({ packs, stamps: null });
const DAY = "2026-12-11";
const AT = `${DAY}T08:00:00Z`;

/** A seeded stand-in for a bout, so 200 whole runs stay fast: the same run and stop always give the same result. */
function fakeBout(run) {
  const { seed, opponentId } = boutSetup(run);
  const won = seed % 5 !== 0;
  return { won, hpAfter: won ? Math.max(1, run.hp - (seed % 9)) : 0, opponentId };
}
const fakeDeps = (overrides = {}) => ({ timesheetFull: () => false, fight: (run) => ({ ...fakeBout(run), text: "bout", merit: null, unpaid: false }), ...overrides });
const CONTEXT = { handFloor: ALL_FLOORS, unpaid: false, ack: null };

/** Run auto-continue until it stops (carrying on after a Spare Uniform, as pressing Auto-continue again does). */
function runChain(run, { context = CONTEXT, deps = fakeDeps(), limit = 400 } = {}) {
  let reason = null;
  for (let step = 0; step < limit && (!reason || reason === "spare-used"); step += 1) ({ run, stop: reason } = chainStep(run, context, deps));
  return { run, reason };
}
const strip = ({ orders, orderLog, autoContinue, ...rest }) => rest;
/** Orders with the run's big moments (a floor boss, a rare find; on by default) off: whole runs that play on through them. */
const withoutBigMoments = (orders) => ({ ...orders, stops: { ...orders.stops, ...Object.fromEntries(AUTO_CONTINUE.stops.filter((row) => row.bigMoment).map((row) => [row.id, false])) } });
/** A logged step made by hand, through the calls the page's buttons make. */
function byHand(hand, entry) {
  if (entry.kind === "take") return takeOffer(hand, offersFor(hand)[entry.index]);
  if (entry.kind === "incident") return chooseIncident(hand, entry.index);
  if (entry.kind === "reroll") return rerollOffers(hand);
  if (entry.kind === "lane") return chooseLane(hand, entry.lane);
  if (entry.kind === "buy") return buyOffer(hand, entry.index);
  if (entry.kind === "leave") return leaveShop(hand);
  if (entry.kind === "infirmary") return chooseInfirmary(hand, entry.index);
  if (entry.kind === "corridor") return chooseCorridor(hand, entry.index);
  return passStop(hand);
}
/** The orders' own choices, varied by seed so every option is walked. */
function ordersFor(seed) {
  const orders = defaultOrders();
  for (const row of AUTO_CONTINUE.orders) orders.choices[row.id] = row.options[seed % row.options.length].id;
  if (orders.choices.incident === "ask") orders.choices.incident = "safe";
  if (orders.choices.fork === "ask") orders.choices.fork = "quiet";
  orders.stops = Object.fromEntries(Object.keys(orders.stops).map((id) => [id, false]));
  orders.style = ["balanced", "offensive", "defensive", "tempo", "combo-hunter"][seed % 5];
  return orders;
}

test("the orders are data: every row has its default among its options, and a stored set falls back row by row", () => {
  assert.deepEqual(validateAutoContinue(), []);
  const orders = defaultOrders();
  assert.equal(orders.choices.find, "heal-below-line");
  assert.equal(orders.choices.incident, "safe");
  assert.equal(orders.stops["hp-line"], true);
  assert.equal(orders.stops["spare-used"], true);
  assert.equal(orders.stops["before-boss"], true, "a big moment hands back by default (docs/decisions/ladder-big-moments.md)");
  assert.equal(orders.stops["before-elite"], false);
  assert.equal(AUTO_CONTINUE.hpLine, 0.4);
  assert.deepEqual(readOrders({ style: "nope", choices: { find: "cards", supply: "steal" }, stops: { "before-boss": false, "rare-find": "yes" } }), { ...orders, choices: { ...orders.choices, find: "cards" }, stops: { ...orders.stops, "before-boss": false } });
  assert.ok(validateAutoContinue({ ...AUTO_CONTINUE, hpLine: 2, orders: AUTO_CONTINUE.orders.filter((row) => row.id !== "reroll") }).length >= 2);
  const store = new Map();
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  assert.equal(readOrdersPreference(storage).view, "watch");
  writeOrdersPreference(storage, { orders: { ...orders, style: "tempo" }, view: "brief" });
  assert.ok(store.has(ORDERS_KEY));
  assert.deepEqual(readOrdersPreference(storage), { orders: { ...orders, style: "tempo" }, view: "brief" });
});

test("the Standing Orders preview follows the run's hands-off steps without simulating a bout", () => {
  const run = newRun(FIGHTER, 701, AT);
  const orders = defaultOrders();
  const start = { ...CONTEXT, timesheetFull: false, ack: run.stop };
  assert.equal(nextOrderCheckpoint(run, orders, { ...start, handFloor: 0 }).reason, "new-ground");
  assert.equal(nextOrderCheckpoint(run, orders, { ...start, timesheetFull: true }).reason, "timesheet-full");
  assert.equal(nextOrderCheckpoint(run, orders, start).reason, null);
  const fork = { ...run, stop: STOPS.findIndex((stop) => stop.kind === "fork") };
  orders.choices.fork = "ask";
  assert.equal(nextOrderCheckpoint(fork, orders, { ...start, ack: fork.stop }).reason, "fork");
  assert.deepEqual(fork, { ...run, stop: fork.stop });
});

test("200 seeds: a run on orders equals the same choices made by hand, and every choice is a pure function of the run and orders", () => {
  for (let seed = 1; seed <= 200; seed += 1) {
    const orders = ordersFor(seed);
    const { run: auto, reason } = runChain(startChain(newRun(FIGHTER, seed * 7919, AT), orders));
    assert.equal(reason, "run-over", `seed ${seed} runs to the end`);
    assert.notEqual(auto.status, "active");
    // By hand: the same taps, read from the log, through the calls the page's buttons make.
    let hand = newRun(FIGHTER, seed * 7919, AT);
    for (const entry of auto.orderLog) {
      assert.equal(entry.stop, hand.stop, `seed ${seed}: the log follows the run stop by stop`);
      const kind = currentStop(hand).kind;
      if (entry.kind === "fight") { assert.ok(isFight(kind)); hand = recordBout(hand, { stop: hand.stop, auto: true, chain: true, ...fakeBout(hand) }); }
      else hand = byHand(hand, entry);
    }
    assert.deepEqual(strip(auto), strip(hand), `seed ${seed}`);
    assert.equal(auto.orderLog.filter((entry) => entry.kind === "fight").length, auto.bouts.length);
    assert.ok(auto.bouts.every((bout) => bout.chain === true), `seed ${seed}: every bout the orders played says so`);
  }
  // Pure: the same run and orders decide the same step, however often and on a copy.
  const run = startChain({ ...newRun(FIGHTER, 77, AT), stop: STOPS.findIndex((stop) => stop.kind === "boon") }, defaultOrders("offensive"));
  assert.deepEqual(decide(run, run.orders, { ...CONTEXT, timesheetFull: false }), decide(structuredClone(run), structuredClone(run.orders), { ...CONTEXT, timesheetFull: false }));
});

test("on the real engine, a run on orders equals the same bouts and choices by hand (a floor, its half floor and on)", () => {
  for (const seed of [5]) {
    const orders = withoutBigMoments(defaultOrders("defensive"));
    const fight = (run, { style }) => { const bout = autoBattle(run, { table: TABLE, style, names: String }); return { won: bout.won, hpAfter: bout.hpAfter, opponentId: bout.setup.opponentId, text: "bout", merit: null, unpaid: false }; };
    const { run: auto } = runChain(startChain(newRun(FIGHTER, seed, AT), orders), { deps: fakeDeps({ fight }), limit: 28 });
    assert.ok(auto.orderLog.filter((entry) => entry.kind === "fight").length >= 5);
    let hand = newRun(FIGHTER, seed, AT);
    for (const entry of auto.orderLog) {
      if (entry.kind === "fight") { const bout = autoBattle(hand, { table: TABLE, style: "defensive", names: String }); hand = recordBout(hand, { stop: hand.stop, won: bout.won, hpAfter: bout.hpAfter, opponentId: bout.setup.opponentId, auto: true, chain: true }); }
      else hand = byHand(hand, entry);
    }
    assert.deepEqual(strip(auto), strip(hand));
  }
});

test("the orders keep their rules on 200 seeds: vending above the line, a skipped closet, safe incidents, healing below the line", () => {
  for (let seed = 1; seed <= 200; seed += 1) {
    const orders = ordersFor(seed);
    let run = startChain(newRun(FIGHTER, seed * 104729, AT), orders);
    for (let step = 0; step < 400 && run.status === "active"; step += 1) {
      const stop = currentStop(run);
      const decision = decide(run, orders, { ...CONTEXT, timesheetFull: false });
      if (stop.kind === "vending" && decision.kind === "take") {
        assert.equal(orders.choices.vending, "above");
        const after = takeOfferInto(run, offersFor(run)[decision.index]);
        assert.ok(after.hp >= AUTO_CONTINUE.vendingAbove * run.maxHp, `seed ${seed}: vending keeps HP at or above the line`);
      }
      if (stop.kind === "supply" && orders.choices.supply === "skip") assert.notEqual(decision.kind, "take");
      if (decision.kind === "take") assert.ok(canAfford(run, offersFor(run)[decision.index]));
      if (stop.kind === "event" && orders.choices.incident === "safe" && decision.kind === "incident") {
        // Safe above my line: a choice whose worst case stays above the HP line whenever one exists, else the best worst case.
        const worstHp = (effects) => Math.min(...outcomesOf(run, effects).map((outcome) => outcome.after.hp));
        const choices = incidentFor(run).choices.filter((choice) => !choice.disabled);
        const line = AUTO_CONTINUE.hpLine * run.maxHp;
        const chosen = worstHp(incidentFor(run).choices[decision.index].effects);
        if (choices.some((choice) => worstHp(choice.effects) >= line)) assert.ok(chosen >= line, `seed ${seed}: a safe incident stays above the line`);
        else assert.equal(chosen, Math.max(...choices.map((choice) => worstHp(choice.effects))), `seed ${seed}: with no safe choice, the best worst case`);
      }
      if (stop.kind === "boon" && orders.choices.find === "heal-below-line" && run.hp < AUTO_CONTINUE.hpLine * run.maxHp && decision.kind === "take") {
        const heals = offersFor(run).map((offer) => takeOfferInto(run, offer).hp - run.hp);
        assert.equal(heals[decision.index], Math.max(...heals), `seed ${seed}: below the line the find heals first`);
      }
      ({ run } = chainStep(run, CONTEXT, fakeDeps()));
    }
  }
});

test("every stop fires: run over, new ground, Timesheet full, an incident to ask, HP below the line, a Spare Uniform, before a boss or an elite, a rare find", () => {
  const orders = defaultOrders();
  const at = (kind, extra = {}) => startChain({ ...newRun(FIGHTER, 404, AT), stop: STOPS.findIndex((stop) => stop.kind === kind), ...extra }, orders);
  const step = (run, context = {}, deps = fakeDeps()) => chainStep(run, { ...CONTEXT, ...context }, deps).stop;

  assert.equal(step({ ...at("bout"), status: "won" }), "run-over");
  assert.equal(step(at("bout"), { handFloor: 0 }), "new-ground", "a floor never reached by hand stops the chain");
  const secondFloor = startChain({ ...newRun(FIGHTER, 404, AT), stop: STOPS.findIndex((stop) => stop.floor === 1) }, orders);
  assert.equal(step(secondFloor, { handFloor: 1 }), "new-ground");
  assert.equal(step(at("bout"), {}, fakeDeps({ timesheetFull: () => true })), "timesheet-full");
  assert.notEqual(step(at("bout"), { unpaid: true }, fakeDeps({ timesheetFull: () => true })), "timesheet-full", "Keep going unpaid carries on");
  assert.equal(step(startChain(at("event"), { ...orders, choices: { ...orders.choices, incident: "ask" } })), "ask");
  const low = at("bout", { hp: 5, maxHp: 25 });
  assert.equal(step(low), "hp-line");
  assert.equal(chainStep(low, { ...CONTEXT, ack: low.stop }, fakeDeps()).step.kind, "fight", "pressing Auto-continue again carries on through the stop");
  assert.equal(chainStep(startChain(low, { ...orders, stops: { ...orders.stops, "hp-line": false } }), CONTEXT, fakeDeps()).step.kind, "fight");
  // A lost bout with a Spare Uniform left keeps the run on the same stop.
  const lose = fakeDeps({ fight: (run) => ({ won: false, hpAfter: 0, opponentId: boutSetup(run).opponentId, text: "lost", merit: null, unpaid: false }) });
  assert.equal(step(at("bout"), {}, lose), "spare-used");
  assert.equal(step(at("bout", { spares: 0 }), {}, lose), "run-over");
  const stopsOn = { ...orders, stops: { ...orders.stops, "before-boss": true, "before-elite": true, "rare-find": true } };
  assert.equal(step(startChain(at("boss"), stopsOn)), "before-boss");
  assert.equal(step(startChain(at("elite"), stopsOn)), "before-elite");
  assert.equal(step(at("boss")), "before-boss", "a floor boss is a big moment: it hands back by default");
  assert.notEqual(step(at("elite")), "before-elite", "an elite's stop is off by default");
  const rareKinds = new Set(BOONS.filter((boon) => boon.weight <= AUTO_CONTINUE.rareWeight).map((boon) => boon.id));
  assert.ok(rareKinds.size > 0);
  let rare = null;
  for (let seed = 1; seed < 400 && !rare; seed += 1) {
    const run = startChain({ ...newRun(FIGHTER, seed, AT), stop: STOPS.findIndex((stop) => stop.kind === "boon") }, stopsOn);
    if (offersFor(run).some((offer) => rareKinds.has(offer.boon))) rare = run;
  }
  assert.ok(rare, "some seed deals a rare find");
  assert.equal(step(rare), "rare-find");
  // Stop (the player's button) switches the chain off and keeps the orders and the log.
  const stopped = stopChain({ ...at("bout"), orderLog: [{ stop: 0, kind: "pass", text: "x" }] });
  assert.equal(stopped.autoContinue.on, false);
  assert.ok(stopped.orders && stopped.orderLog.length === 1);
});

test("handFloor: auto-continue climbs only floors this fighter reached in a run fought at least half by hand; old records are grandfathered", () => {
  const empty = { floors: 0, wins: 0, runsWon: 0, byFighter: {} };
  const onFloor = (floor, bouts) => ({ ...newRun(FIGHTER, 3, AT), stop: STOPS.findIndex((stop) => stop.floor === floor - 1), bouts });
  const byHand = [{ stop: 0, won: true, auto: false }, { stop: 1, won: true, auto: true }];
  const mostlyAuto = [{ stop: 0, won: true, auto: false }, { stop: 1, won: true, auto: true }, { stop: 2, won: true, auto: true }];
  assert.equal(handShare({ bouts: byHand }), 0.5);
  assert.equal(handShare({ bouts: [] }), 0);
  assert.equal(handFloorOf(nextBest(empty, null, onFloor(3, byHand)), FIGHTER), 3);
  assert.equal(handFloorOf(nextBest(empty, null, onFloor(3, mostlyAuto)), FIGHTER), 0, "a run fought mostly on Auto opens nothing");
  const raised = nextBest(nextBest(empty, null, onFloor(2, byHand)), null, onFloor(5, mostlyAuto));
  assert.equal(handFloorOf(raised, FIGHTER), 2, "never lowered, never raised by Auto");
  assert.equal(raised.byFighter[FIGHTER].bestFloor, 5);
});

test("an old Ladder record is grandfathered: its best floor counts as reached by hand", () => {
  const store = new Map();
  setSaveBackend("local", () => ({ getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: (key) => store.delete(key), key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; } }));
  try {
    saveStorage.setItem(FIELD_TEST_KEY, JSON.stringify({ run: null, best: { floors: 4, wins: 9, runsWon: 0, byFighter: { [FIGHTER]: { runs: 2, bestFloor: 4, passed: 0, wins: 9 }, other: { runs: 1, bestFloor: 6, passed: 0, wins: 3, handFloor: 2 } } } }));
    assert.equal(handFloorOf(readFieldTest().best, FIGHTER), 4);
    assert.equal(handFloorOf(readFieldTest().best, "other"), 2, "a record that has its handFloor keeps it");
  } finally { resetSaveBackends(); }
});

/** A receipt for a bout played on orders, as the page files it. */
const receiptFor = (run, n) => ({ matchId: `orders-${run.id}-${n}`, mode: "quick-duel", table: "auto-battle", result: "win", rounds: 6, difficulty: "master", promotions: 0, opponents: 1, played: {} });

// Brief view (and any bout whose reel was not watched to its end) files as auto-continue, charged to the Timesheet; a
// Watch-view reel played to its end files as ladder-watched instead (tests/ladder/ladder-chain-split-filing.test.mjs).
test("Brief view: the Timesheet is never exceeded: orders runs on one day pay at most the allowance, then stop or keep going unpaid", () => {
  let state = economy.newCareer({ profileId: "orders", createdAt: `${DAY}T09:00:00Z`, rngSeed: 3 });
  // Auto-continue's room, shared with the Ladder's auto-battle (owner, Dec 17).
  const allowance = economy.timesheet(state, DAY, "auto-continue").allowance;
  const merit = () => state.merit;
  const start = merit();
  const full = () => economy.timesheet(state, DAY, "auto-continue").full;
  let filed = 0;
  const deps = (unpaid) => fakeDeps({
    timesheetFull: full,
    fight: (run, options) => {
      const bout = fakeBout(run);
      filed += 1;
      const paid = economy.applyMatchResult(state, { ...receiptFor(run, filed), result: bout.won ? "win" : "loss", day: DAY, at: `${DAY}T10:00:00Z`, timesheet: { source: "auto-continue", ...(options.unpaid ? { unpaid: true } : {}) } });
      state = paid.state;
      if (!unpaid) assert.equal(options.unpaid, false, "without Keep going unpaid nothing files unpaid");
      return { ...bout, text: "bout", merit: paid.payroll.merit, unpaid: options.unpaid };
    },
  });
  let stoppedFull = false;
  for (let seed = 1; seed <= 400 && !stoppedFull; seed += 1) stoppedFull = runChain(startChain(newRun(FIGHTER, seed, AT), withoutBigMoments(defaultOrders())), { deps: deps(false) }).reason === "timesheet-full";
  assert.ok(stoppedFull, "the chain stops when the Timesheet fills");
  assert.ok(merit() - start <= allowance, `paid ${merit() - start} of ${allowance}`);
  assert.equal(economy.timesheet(state, DAY, "auto-continue").used, allowance);
  // Keep going unpaid: the run goes on, every bout files 0 Merit.
  const before = merit();
  const { run, reason } = runChain(startChain(newRun(FIGHTER, 99, AT), withoutBigMoments(defaultOrders()), true), { context: { ...CONTEXT, unpaid: true }, deps: deps(true) });
  assert.equal(reason, "run-over");
  assert.equal(merit(), before);
  const tally = chainTally(run);
  assert.ok(tally.bouts > 0 && tally.unpaid === tally.bouts && tally.merit === 0);
});

test("Brief view: a bout played unpaid pays 0 Merit and earns 0 Seniority (no Personnel filing); a paid one files both", () => {
  const run = newRun(FIGHTER, 12, AT);
  const bout = autoBattle(run, { table: TABLE, style: "balanced", names: String });
  for (const unpaid of [true, false]) {
    // Partway into Level 20, short of its next quarter milestone, so the bout's Merit pays no milestone of its own.
    const career = economy.newCareer({ profileId: "unpaid", createdAt: `${DAY}T09:00:00Z`, rngSeed: 4 });
    let state = economy.settle({ ...career, merit: economy.levels.find((entry) => entry.level === 20).meritTotal + 100, levelFloor: 20 }).state;
    const start = state.wallet;
    const startMerit = state.merit;
    const personnel = [];
    let receipt = null;
    const merit = fileChainBout(bout, unpaid, {
      // careerStore.fileResult stamps the Timesheet source on the receipt (app/career/career.ts).
      fileResult: (given, source, options) => { const filed = { ...given, timesheet: { source, ...(options.unpaid ? { unpaid: true } : {}) } }; receipt = filed; const paid = economy.applyMatchResult(state, { ...filed, day: DAY, at: `${DAY}T10:00:00Z` }); state = paid.state; return paid.payroll; },
      recordPersonnel: (entry) => personnel.push(entry),
    }, `${DAY}T10:00:00Z`);
    assert.equal(receipt.timesheet.source, "auto-continue");
    assert.equal(receipt.table, "auto-battle");
    if (unpaid) {
      assert.equal(merit, 0);
      assert.equal(state.merit, startMerit, "no Merit filed");
      assert.equal(personnel.length, 0, "no Personnel filing, so no Seniority");
      assert.equal(state.receipts.at(-1).source, "auto-continue");
    } else {
      assert.ok(merit > 0);
      assert.equal(personnel.length, 1);
      const ticketsAndStubs = (wallet) => [wallet["booster-ticket"] ?? 0, wallet["ticket-stub"] ?? 0];
      assert.deepEqual(ticketsAndStubs(state.wallet), ticketsAndStubs(start), "never tickets or stubs");
    }
  }
});

test("a stop card after the player moves the run on: a one-choice stop (ask, rare find, a boon asked) picks the chain up again, any other clears", () => {
  const at = { id: "run-1", stop: 4 };
  const run = (stop, extra = {}) => ({ id: "run-1", stop, status: "active", ...extra });
  assert.equal(afterHandBack("ask", at, run(4)), "keep", "still on the stop it asked about");
  assert.equal(afterHandBack("ask", at, run(5)), "resume", "answered by hand: auto-continue picks up again, as its card says");
  assert.equal(afterHandBack("rare-find", at, run(5)), "resume");
  for (const reason of ["hp-line", "spare-used", "before-boss", "before-elite", "new-ground", "timesheet-full", "you"]) {
    assert.equal(afterHandBack(reason, at, run(4)), "keep");
    assert.equal(afterHandBack(reason, at, run(5)), "clear", `${reason}: the card spoke of a stop that has gone`);
  }
  assert.equal(afterHandBack("ask", at, run(5, { status: "lost" })), "clear", "a run that ended never resumes");
  assert.equal(afterHandBack("ask", at, { ...run(5), id: "run-2" }), "clear", "a new run never resumes");
  assert.equal(afterHandBack("ask", at, null), "clear");
  assert.deepEqual([...RESUMES_AFTER_ANSWER].sort(), ["ask", "ask-boon", "fork", "rare-find"]);
  for (const reason of RESUMES_AFTER_ANSWER) assert.match(STOP_WORDS[reason].text, /picks up again/);
});

test("the Watch reel's ticker never tells the bout's result before the reel does", () => {
  const choice = { stop: 1, kind: "take", text: "Took Vitamins." };
  const bout = { stop: 2, kind: "fight", text: "Beat X in 4 rounds.", won: true, merit: 45 };
  assert.deepEqual(logBeforeReel([choice, bout]), [choice]);
  assert.deepEqual(logBeforeReel([bout, choice]), [bout, choice], "a choice after a bout is not hidden");
  assert.deepEqual(logBeforeReel([]), []);
});

test("the orders' words match their numbers: the vending line names vendingAbove", () => {
  const vending = AUTO_CONTINUE.orders.find((row) => row.id === "vending");
  assert.ok(vending.options.some((option) => option.label.includes(`${Math.round(AUTO_CONTINUE.vendingAbove * 100)}%`)));
});

test("the bout reel names its place as the strip and stage do: the floor's name, then Floor N (Floor N½ on a half floor)", () => {
  const run = newRun(RUN_FIGHTERS[0], 11, "2026-12-12T10:00:00.000Z");
  const bout = autoBattle(run, { table: TABLE, names: String });
  assert.equal(bout.reel.place, `${FLOORS[0].name}, Floor 1`);
  assert.doesNotMatch(bout.reel.place, / of \d/, "no floor count that reads like the stop count");
});

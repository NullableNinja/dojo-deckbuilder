// The Field Test run (app/ladder/ladder-run.ts): seeded stops and offers, boons that carry, bouts on the real engine
// through positions (engine/positions.mjs), and a run that ends on a loss or after the last boss.
import test from "node:test";
import assert from "node:assert/strict";
import { boutSetup, chooseCorridor, chooseIncident, corridorFor, chooseLane, currentStop, eliteReward, incidentFor, isFight, canAfford, endingFor, floorsCleared, FLOORS, flavorFor, newRun as dealRun, nextBest, offersFor, rerollOffers, rerollsLeft, grantReroll, opponentFor, passStop, recordBout, references, runForgeFive, shreddable, STOPS, takeOffer } from "../../app/ladder/ladder-run.ts";
import { boutStory } from "../../app/ladder/ladder-bout-lines.ts";
import { reelBeats } from "../../app/mat/bout-reel.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { matchReceipt } from "../../app/career/career-match.ts";
import { withEdition } from "../../app/play/editions.ts";

const FIGHTER = "DDB-CHR-CORE-001";
/** The day every run here starts on, so nothing a run reads from its date changes with the day the tests run. */
const RUN_DAY = "2026-12-14T12:00:00.000Z";
/** A run without the day's Building Notice, so a bout's numbers do not depend on the date the tests run. */
const newRun = (fighterId, seed, startedAt = RUN_DAY, ...rest) => { const { buildingNotice: _notice, ...run } = dealRun(fighterId, seed, startedAt, ...rest); return run; };

/** Clear one stop that is not a fight: take the first offer you can afford, make the last choice, or pass. */
const clearStop = (run) => {
  const kind = currentStop(run).kind;
  if (kind === "fork") return chooseLane(run, "a");
  if (kind === "corridor") { const corridor = corridorFor(run); return chooseCorridor(run, corridor.choices.findLastIndex((choice) => !choice.disabled)); }
  if (kind === "event") { const incident = incidentFor(run); if (!incident) return passStop(run); const index = incident.choices.findLastIndex((choice) => !choice.disabled); return chooseIncident(run, index); }
  const offer = offersFor(run).find((entry) => canAfford(run, entry));
  return offer ? takeOffer(run, offer) : passStop(run);
};

test("the Corporate Ladder is seven floors of stops, each ending in a boss, and replays the same offers from its seed", () => {
  assert.equal(FLOORS.length, 7);
  assert.ok(FLOORS.every((floor) => floor.stops.at(-1) === "boss"));
  assert.equal(STOPS.filter((stop) => stop.segment === "floor" && isFight(stop.kind)).length, 27, "27 floor bouts; grudge matches on the half floors are optional");
  assert.ok(["event", "elite", "vending"].every((kind) => STOPS.some((stop) => stop.kind === kind)), "incidents, elites and vending machines are on the plan");
  const run = { ...newRun(FIGHTER, 42), stop: STOPS.findIndex((stop) => stop.kind === "boon") };
  assert.deepEqual(offersFor(run), offersFor({ ...run }));
  assert.equal(offersFor(run).length, 3);
  assert.notEqual(opponentFor({ ...run, stop: 0 }), FIGHTER);
});

test("boons carry: cards added and shredded, Max HP, Focus and Equipment reach the next bout", () => {
  let run = newRun(FIGHTER, 7);
  // Each find is taken at the run's first boon (an offer stop: takeOffer refuses any other).
  const boon = STOPS.findIndex((stop) => stop.kind === "boon");
  const take = (find, catalogId) => { run = takeOffer({ ...run, stop: boon }, { boon: find, catalogId, label: find, text: "" }); };
  take("requisition", "DDB-ATK-CORE-001");
  const shred = shreddable(run)[0];
  take("shred", shred);
  take("vitamins");
  take("pep-talk");
  take("gear-up", "DDB-WPN-CORE-001");
  assert.equal(run.maxHp, 31);
  run = { ...run, stop: 0, hp: 20 };
  const setup = boutSetup(run);
  const session = new EngineSession({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], humanSeats: [0], rulesVersion: "test", difficulty: setup.difficulty, position: setup.position, table: { cardPool: null } });
  const me = session.game.players[0];
  assert.equal(me.maxHp, 31);
  assert.equal(me.hp, 20);
  assert.equal(me.focus, 1);
  assert.ok(me.equipment.some((card) => card.catalogId === "DDB-WPN-CORE-001"));
  const everything = [...me.deck, ...me.hand].map((card) => card.catalogId);
  assert.ok(everything.includes("DDB-ATK-CORE-001"));
  const starterCopies = (ids) => ids.filter((id) => id === shred).length;
  const plain = new EngineSession({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], humanSeats: [0], rulesVersion: "test", table: { cardPool: null } });
  assert.equal(starterCopies(everything), starterCopies([...plain.game.players[0].deck, ...plain.game.players[0].hand].map((card) => card.catalogId)) - 1);
});

test("a bout is filed once: a win heals a little and moves on, a loss ends the run", () => {
  const run = newRun(FIGHTER, 9);
  assert.equal(currentStop(run).kind, "bout");
  const won = recordBout(run, { stop: 0, won: true, hpAfter: 11, opponentId: "x", auto: true });
  assert.equal(won.stop, 1);
  assert.equal(won.hp, 20, "half of the 17 HP lost comes back (rounded up)");
  assert.equal(recordBout(won, { stop: 0, won: false, hpAfter: 0, opponentId: "x", auto: true }), won, "the same bout is never filed twice");
  const spared = recordBout(run, { stop: 0, won: false, hpAfter: 0, opponentId: "x", auto: false, attempt: 0 });
  assert.equal(spared.status, "active", "the Spare Uniform: the first knockout is not the end");
  assert.deepEqual([spared.stop, spared.spares, spared.hp], [0, 0, 14], "same bout again, at half HP");
  assert.equal(recordBout(spared, { stop: 0, won: false, hpAfter: 0, opponentId: "x", auto: false, attempt: 0 }), spared, "the same attempt is never filed twice");
  assert.notEqual(boutSetup(spared).seed, boutSetup(run).seed, "a retry is a fresh shuffle");
  const lost = recordBout(spared, { stop: 0, won: false, hpAfter: 0, opponentId: "x", auto: false, attempt: 1 });
  assert.equal(lost.status, "lost");
});

test("the infirmary heals; passing the last stop wins the run", () => {
  const infirmary = STOPS.findIndex((stop) => stop.kind === "infirmary");
  const healed = passStop({ ...newRun(FIGHTER, 3), stop: infirmary, hp: 5 });
  assert.equal(healed.hp, 17);
  const floorEnd = STOPS.findIndex((stop, index) => STOPS[index + 1] && STOPS[index + 1].floor !== stop.floor);
  assert.equal(recordBout({ ...newRun(FIGHTER, 3), stop: floorEnd, hp: 9 }, { stop: floorEnd, won: true, hpAfter: 3, opponentId: "x", auto: true }).hp, 28, "a new floor starts at full HP");
  const last = recordBout({ ...newRun(FIGHTER, 3), stop: STOPS.length - 1 }, { stop: STOPS.length - 1, won: true, hpAfter: 3, opponentId: "x", auto: true });
  assert.equal(last.status, "won");
});

test("an auto-battle plays the whole bout on the engine, both seats by the computer", () => {
  const setup = boutSetup(newRun(FIGHTER, 11));
  const session = new EngineSession({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], humanSeats: [], rulesVersion: "test", difficulty: setup.difficulty, position: setup.position, table: { cardPool: null } });
  for (let guard = 0; guard < 400 && session.game.winner === null; guard += 1) session.stepBots(200);
  assert.notEqual(session.game.winner, null);
});

test("a run with finds plays on the First Printing table the Field Test uses, and its auto receipt pays on the auto-battle table", () => {
  let run = newRun(FIGHTER, 21);
  // Walk to the first bout after a find, taking every offer, so the deck and Locker carry First Printing cards.
  while (run.status === "active" && !(run.added.length + run.equipment.length > 0 && isFight(currentStop(run).kind))) {
    if (isFight(currentStop(run).kind)) run = recordBout(run, { stop: run.stop, won: true, hpAfter: run.hp, opponentId: opponentFor(run), auto: true });
    else run = clearStop(run);
  }
  const setup = boutSetup(run);
  const table = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "first-printing");
  const session = new EngineSession({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], humanSeats: [], rulesVersion: "test", difficulty: setup.difficulty, position: setup.position, event: setup.event, table });
  for (let guard = 0; guard < 400 && session.game.winner === null; guard += 1) session.stepBots(200);
  const receipt = matchReceipt(session, { auto: true });
  assert.equal(receipt.table, "auto-battle");
  assert.deepEqual(receipt.played, {}, "the computer's plays stamp no cards");
  assert.equal(receipt.result, session.game.winner === 0 ? "win" : "loss");
});

test("a bout won above its starting HP heals nothing extra, and a bout cannot be passed", () => {
  let run = newRun(FIGHTER, 31);
  while (!isFight(currentStop(run).kind)) run = clearStop(run);
  assert.equal(passStop(run), run, "passing a bout is refused");
  const hurt = { ...run, hp: 10 };
  const won = recordBout(hurt, { stop: hurt.stop, won: true, hpAfter: 14, opponentId: opponentFor(hurt), auto: true });
  assert.equal(won.hp, 14, "ended above where it started: keeps what it has, no negative patch-up");
  const lost = recordBout(hurt, { stop: hurt.stop, won: true, hpAfter: 4, opponentId: opponentFor(hurt), auto: true });
  assert.ok(lost.hp > 4 && lost.hp <= 10, "a win still patches up part of what was lost");
});

test("each fighter keeps a Field Test record; a run counts as finished once", () => {
  const empty = { floors: 0, wins: 0, runsWon: 0, byFighter: {} };
  const active = { ...newRun(FIGHTER, 5), stop: STOPS.findIndex((stop) => stop.floor === 2) };
  const midway = nextBest(empty, null, active);
  assert.deepEqual(midway.byFighter[FIGHTER], { runs: 0, bestFloor: 3, passed: 0, wins: 0, handFloor: 0 }, "no bouts fought by hand: no floor opened for auto-continue");
  const won = { ...active, status: "won", stop: STOPS.length };
  const passed = nextBest(midway, active, won);
  assert.deepEqual(passed.byFighter[FIGHTER], { runs: 1, bestFloor: FLOORS.length, passed: 1, wins: 0, handFloor: 0 });
  assert.equal(passed.runsWon, 1);
  assert.deepEqual(nextBest(passed, won, { ...won, commended: true }), passed, "saving a finished run again changes nothing");
  assert.equal(floorsCleared(won), FLOORS.length);
  assert.equal(floorsCleared(active), 2);
  assert.ok(endingFor(won).length > 0 && endingFor(won) === endingFor({ ...won }));
});

test("Department references: every different fighter who reached the references floor adds Max HP to new runs, capped", () => {
  const record = (bestFloor) => ({ runs: 1, bestFloor, passed: 0, wins: 0 });
  const best = { floors: 6, wins: 0, runsWon: 0, byFighter: { a: record(3), b: record(2), c: record(6) } };
  assert.deepEqual(references(best).fighters, ["a", "c"]);
  assert.equal(references(best).bonusHp, 2);
  const crowd = { ...best, byFighter: Object.fromEntries(Array.from({ length: 9 }, (_, index) => [`f${index}`, record(4)])) };
  assert.equal(references(crowd).bonusHp, references(crowd).cap);
  const run = newRun(FIGHTER, 9, undefined, 2);
  assert.equal(run.maxHp, newRun(FIGHTER, 9).maxHp + 2);
  assert.equal(run.hp, run.maxHp);
});

test("an auto-battled bout reads as a story: the bell, its biggest hits in order, the knockout and the fighters' lines", () => {
  const events = [
    { type: "attack", round: 1, attacker: 0, defender: 1, card: "X", damage: 2 },
    { type: "attack", round: 2, attacker: 1, defender: 0, card: "Y", damage: 6 },
    { type: "promotion", round: 3, player: 0, belt: "Yellow" },
    { type: "attack", round: 4, attacker: 0, defender: 1, card: "X", damage: 5 },
    { type: "attack", round: 4, attacker: 0, defender: 1, card: "X", damage: 1 },
    { type: "attack", round: 5, attacker: 0, defender: 1, card: "Z", damage: 7, reversal: true },
    { type: "knockout", round: 5, player: 1 },
  ];
  const story = boutStory({ events, ids: [FIGHTER, "DDB-CHR-CORE-002"], names: ["Ana", "Bo"], cardName: (id) => `card ${id}`, place: "The Mailroom", winner: 0, seed: 7 });
  assert.deepEqual(story.beats.map((beat) => beat.kind), ["bell", "hit", "promotion", "hit", "reversal", "knockout"]);
  assert.match(story.beats[0].text, /The Mailroom/);
  assert.equal(story.beats[1].round, 2);
  assert.deepEqual(story, boutStory({ events, ids: [FIGHTER, "DDB-CHR-CORE-002"], names: ["Ana", "Bo"], cardName: (id) => `card ${id}`, place: "The Mailroom", winner: 0, seed: 7 }), "deterministic");
  assert.ok(story.quotes.every((quote) => quote.text.length > 0));
  const onPaper = boutStory({ events: events.slice(0, 4), ids: [FIGHTER, "DDB-CHR-CORE-002"], names: ["Ana", "Bo"], cardName: String, place: "The Mailroom", winner: 0, reason: "black-belt", seed: 1 });
  assert.match(onPaper.beats.at(-1).text, /Ana certifies Black Belt/, "a bout without a knockout event still gets its finish");
});

test("one free reroll per run swaps a stop's three offers for new ones, the same way every time, and never more", () => {
  const run = { ...newRun(FIGHTER, 77), stop: STOPS.findIndex((stop) => stop.kind === "boon") };
  assert.equal(rerollsLeft(run), 1);
  const rerolled = rerollOffers(run);
  assert.equal(rerollsLeft(rerolled), 0);
  assert.notDeepEqual(offersFor(rerolled), offersFor(run), "new offers");
  assert.deepEqual(offersFor(rerolled), offersFor(rerollOffers({ ...run })), "seeded: a reload cannot reroll the reroll");
  assert.equal(rerollOffers(rerolled), rerolled, "no second reroll");
  assert.equal(grantReroll(rerolled), rerolled, "and no way past the one-per-run limit");
  const atBout = { ...run, stop: STOPS.findIndex((stop) => stop.kind === "bout") };
  assert.equal(rerollOffers(atBout), atBout, "only finds can be rerolled");
  assert.equal(rerollsLeft({ ...run, rerolls: undefined }), 1, "a run saved before rerolls gets its free one");
});

test("the bout reel replays an auto-battled bout beat by beat, with HP after each beat and a finish", () => {
  const events = [
    { type: "attack", round: 1, attacker: 0, defender: 1, card: "X", damage: 4, zone: "High", defense: null },
    { type: "attack", round: 1, attacker: 1, defender: 0, card: "Y", damage: 0, zone: "Low", defense: "Z" },
    { type: "promotion", round: 2, player: 0, belt: "Gold" },
    { type: "attack", round: 3, attacker: 0, defender: 1, card: "X", damage: 9, zone: "Mid", defense: null },
  ];
  const snapshots = [{ events: 1, hp: [20, 10] }, { events: 3, hp: [20, 10] }, { events: 4, hp: [20, 1] }];
  const beats = reelBeats({ events, snapshots, start: [20, 14], winner: 0, reason: "round-limit", fold: false });
  assert.deepEqual(beats.map((beat) => beat.kind), ["attack", "attack", "promotion", "attack", "finish"]);
  // As a reel shows it, the promotion rides on the next strike (app/mat/reel-fold.ts).
  const folded = reelBeats({ events, snapshots, start: [20, 14], winner: 0, reason: "round-limit" });
  assert.deepEqual(folded.map((beat) => beat.kind), ["attack", "attack", "attack", "finish"]);
  assert.deepEqual(folded[2].folded?.map((beat) => beat.kind), ["promotion"]);
  assert.deepEqual(beats[0].hp, [20, 10]);
  assert.equal(beats[1].blocked, true);
  assert.deepEqual(beats[3].hp, [20, 1]);
  assert.deepEqual(beats.at(-1), { kind: "finish", round: 3, winner: 0, reason: "round-limit", hp: [20, 1] });
});

test("the bout reel of a real auto-battle ends at the bout's real final HP", () => {
  const run = newRun(FIGHTER, 31);
  const setup = boutSetup(run);
  const session = new EngineSession({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], humanSeats: [], rulesVersion: "test", difficulty: setup.difficulty, position: setup.position, table: withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "first-printing") });
  const game = session.game;
  const start = [game.players[0].hp, game.players[1].hp];
  const snapshots = [];
  for (let guard = 0; guard < 3000 && game.winner === null; guard += 1) { session.stepBots(200); snapshots.push({ events: game.events.length, hp: [game.players[0].hp, game.players[1].hp] }); }
  assert.notEqual(game.winner, null);
  const beats = reelBeats({ events: game.events, snapshots, start, winner: game.winner, reason: game.reason });
  assert.deepEqual(beats.at(-1).hp, [game.players[0].hp, game.players[1].hp]);
  assert.ok(beats.filter((beat) => beat.kind === "attack").length > 0);
  assert.ok(beats.every((beat) => beat.hp.every((value) => Number.isFinite(value))));
});

test("Office Incidents: a choice applies its dealt effects, never knocks you out, happens once a run, and cannot be skipped", () => {
  const at = STOPS.findIndex((stop) => stop.kind === "event");
  const run = { ...newRun(FIGHTER, 12), stop: at };
  const incident = incidentFor(run);
  assert.ok(incident && incident.choices.length >= 2);
  assert.deepEqual(incidentFor({ ...run }), incident, "seeded");
  assert.equal(passStop(run), run, "an incident needs a choice");
  for (let index = 0; index < incident.choices.length; index += 1) {
    if (incident.choices[index].disabled) continue;
    let after = chooseIncident({ ...run, hp: 2 }, index);
    // A choice with a second beat stays on the stop until the beat is answered.
    if (after.beat) { assert.equal(after.stop, at); assert.equal(incidentFor(after).beat, 2); after = chooseIncident(after, 0); }
    assert.equal(after.stop, at + 1);
    assert.ok(after.hp >= 1, "never knocked out by an incident");
    assert.ok(after.eventsSeen.includes(incident.id));
    assert.equal(after.notice.at, after.stop);
  }
  const later = STOPS.findIndex((stop, index) => index > at && stop.kind === "event");
  assert.notEqual(incidentFor({ ...run, stop: later, eventsSeen: [incident.id] }).id, incident.id, "an incident is met once a run");
});

test("an elite plays harder and drops its Locker Key; a vending machine charges HP and never your last", () => {
  const at = STOPS.findIndex((stop) => stop.kind === "elite");
  const run = { ...newRun(FIGHTER, 8), stop: at };
  const floor = FLOORS[STOPS[at].floor];
  assert.ok(boutSetup(run).position.seats[1].hp > floor.opponentHp);
  const reward = eliteReward(run);
  const won = recordBout(run, { stop: at, won: true, hpAfter: run.hp, opponentId: opponentFor(run), auto: true });
  assert.ok(won.equipment.includes(reward));
  assert.match(won.notice.text, /Locker Key/);
  const vend = { ...newRun(FIGHTER, 8), stop: STOPS.findIndex((stop) => stop.kind === "vending") };
  const [offer] = offersFor(vend);
  assert.ok(offer.cost > 0);
  assert.equal(takeOffer(vend, offer).hp, vend.hp - offer.cost);
  assert.equal(takeOffer({ ...vend, hp: offer.cost }, offer).stop, vend.stop, "not with your last HP");
});

test("a run copies the Forge Five when it starts: editing the binder afterwards changes no bout's Market", () => {
  const specs = [{ catalogId: "FORGE-RUNCOPY1", name: "Stapler Parry", kind: "Defense", zone: "Mid", power: 3, effects: [{ id: "counter", amount: 2 }] }];
  const run = newRun(FIGHTER, 51, undefined, 0, { specs, on: true });
  specs[0].name = "Renamed later";
  specs.push({ ...specs[0], catalogId: "FORGE-RUNCOPY2" });
  assert.deepEqual(runForgeFive(run).specs.map((spec) => [spec.catalogId, spec.name]), [["FORGE-RUNCOPY1", "Stapler Parry"]]);
  assert.equal(runForgeFive(run).on, true);
  assert.equal(newRun(FIGHTER, 52, undefined, 0, { specs, on: false }).forge, null, "the Play switch off: the run brings none");
  assert.deepEqual(runForgeFive(newRun(FIGHTER, 53)), { specs: [], on: false }, "an older run or no Forge Five");
});

// Cut-over M12 (step 4a): every run deals the Second Printing. Its finds, Locker Keys, elite rewards, shredder and
// incidents draw from the Second Printing by data rule, its bouts play in it, and its cards are named from it. A run
// started on the First Printing (recorded, or from before runs recorded a printing) simply continues on the Second.
test("a whole seeded run draws its finds from the Second Printing, with Second Printing bouts", async () => {
  const { RUN_EQUIPMENT, RUN_MARKET, cardName } = await import("../../app/ladder/run-kit.ts");
  let run = newRun(FIGHTER, 909, "2026-12-12T00:00:00.000Z");
  assert.equal(run.edition, "second-printing", "a new run records the printing it is dealt");
  const market = new Set(RUN_MARKET.map((card) => card.catalogId));
  const lockers = new Set(RUN_EQUIPMENT.map((card) => card.catalogId));
  const table = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
  let bouts = 0;
  for (let guard = 0; guard < 400 && run.status === "active"; guard += 1) {
    const stop = currentStop(run);
    if (!isFight(stop.kind)) { run = clearStop(run); continue; }
    const setup = boutSetup(run);
    const session = new EngineSession({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], humanSeats: [], rulesVersion: "test", difficulty: setup.difficulty, position: setup.position, event: setup.event, table });
    for (let step = 0; step < 3000 && session.game.winner === null; step += 1) session.stepBots(200);
    assert.notEqual(session.game.winner, null, `the bout at stop ${run.stop} finished`);
    assert.equal(session.setup.edition, "second-printing", "every bout is dealt in the Second Printing");
    bouts += 1;
    // Filed as a win, so the whole Ladder is walked whatever the bots did.
    run = recordBout(run, { stop: run.stop, won: true, hpAfter: Math.max(1, Math.min(run.hp, session.game.players[0].hp || run.hp)), opponentId: opponentFor(run), auto: true });
  }
  assert.equal(run.status, "won", "the run reaches the top");
  assert.ok(bouts >= FLOORS.length, `${bouts} bouts`);
  for (const id of run.added) assert.ok(market.has(id), `added ${id} is a Second Printing Market card`);
  for (const id of run.equipment) assert.ok(lockers.has(id), `Locker ${id} is Second Printing Equipment`);
  assert.ok(run.added.length + run.equipment.length > 0, "the run took finds");
  for (const id of [...run.added, ...run.equipment]) assert.notEqual(cardName(id), id, `${id} is named`);
});

test("a run started on the First Printing continues on the Second Printing: the same finds as a Second Printing run", async () => {
  const { RUN_EQUIPMENT, RUN_MARKET } = await import("../../app/ladder/run-kit.ts");
  const market = new Set(RUN_MARKET.map((card) => card.catalogId));
  const fresh = newRun(FIGHTER, 77, "2026-12-01T00:00:00.000Z");
  const { edition: _edition, ...unrecorded } = fresh;
  const recorded = { ...fresh, edition: "first-printing" };
  for (const [name, old] of Object.entries({ unrecorded, recorded })) {
    assert.ok(RUN_EQUIPMENT.some((card) => card.catalogId === eliteReward(old)), `${name}: an elite drops Second Printing Equipment`);
    assert.equal(eliteReward(old), eliteReward(fresh), `${name}: the recorded printing is ignored`);
    let dealt = 0;
    for (let stop = 0; stop < STOPS.length; stop += 1) {
      const offers = offersFor({ ...old, stop });
      assert.deepEqual(offers, offersFor({ ...fresh, stop }), `${name}: stop ${stop} deals as a Second Printing run does`);
      for (const offer of offers) if (offer.catalogId && offer.boon !== "shred") { dealt += 1; assert.ok(market.has(offer.catalogId), `${offer.catalogId} is a Second Printing card`); }
    }
    assert.ok(dealt > 0, `${name}: the old run's stops dealt cards`);
  }
});

test("an old run's kit keeps the Second Printing card of each catalog ID and drops, by data, an ID it does not deal there", async () => {
  const { RUN_EQUIPMENT, RUN_MARKET, secondPrintingKit } = await import("../../app/ladder/run-kit.ts");
  const { readFieldTest } = await import("../../app/ladder/ladder-run.ts");
  const { FIELD_TEST_KEY } = await import("../../app/ladder/ladder-status.ts");
  const { resetSaveBackends, setSaveBackend } = await import("../../app/platform/save-store.ts");
  const cards = JSON.parse((await import("node:fs")).readFileSync(new URL("../../app/data/cards.json", import.meta.url), "utf8")).cards;
  const market = new Set(RUN_MARKET.map((card) => card.catalogId));
  const lockers = new Set(RUN_EQUIPMENT.map((card) => card.catalogId));
  // Picked by data: a Second Printing Market card, its Equipment, a catalog card the Second Printing Market does not
  // deal (every First Printing Technique and Item ID is dealt there, so a card of another type), and a Second Printing
  // Market card that is not its Equipment.
  const kept = RUN_MARKET[0].catalogId;
  const keptLocker = RUN_EQUIPMENT[0].catalogId;
  const notDealt = cards.find((card) => card.cardType !== "Character" && !market.has(card.catalogId)).catalogId;
  const notEquipment = RUN_MARKET.find((card) => !lockers.has(card.catalogId)).catalogId;
  const old = { ...newRun(FIGHTER, 61, "2026-12-01T00:00:00.000Z"), edition: "first-printing", added: [kept, notDealt, kept], equipment: [keptLocker, notEquipment] };
  assert.deepEqual(secondPrintingKit(old).added, [kept, kept]);
  assert.deepEqual(secondPrintingKit(old).equipment, [keptLocker]);
  const fresh = newRun(FIGHTER, 61);
  assert.equal(secondPrintingKit(fresh), fresh, "a Second Printing kit is unchanged");
  // Read back from the device, and carried into a bout.
  const data = new Map([[FIELD_TEST_KEY, JSON.stringify({ run: old, best: {} })]]);
  setSaveBackend("local", () => ({ get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, String(value)); }, removeItem: (key) => { data.delete(key); } }));
  try {
    const { run } = readFieldTest();
    assert.deepEqual(run.added, [kept, kept]);
    assert.deepEqual(run.equipment, [keptLocker]);
    assert.equal(run.edition, "first-printing", "the recorded printing stays readable");
  } finally { resetSaveBackends(); }
  const bout = boutSetup({ ...old, stop: STOPS.findIndex((stop) => stop.kind === "bout") });
  assert.ok(!bout.position.seats[0].deck.includes(notDealt), "a bout never deals an ID the Second Printing Market does not");
  assert.ok(!bout.position.seats[0].equipment.includes(notEquipment), "nor equips a card that is not its Equipment");
});

// ---- Reconciled from the sp-cutover-2 branch ---------------------------------------------------------------------------

test("the run market never offers the starter deck (the rewritten starters joined the Second Printing pack in M1)", async () => {
  const { RUN_MARKET } = await import("../../app/ladder/run-kit.ts");
  const starters = new Set(JSON.parse((await import("node:fs")).readFileSync(new URL("../../app/data/game-definition.json", import.meta.url), "utf8")).starterDeck.map((entry) => entry.catalogId));
  assert.ok(RUN_MARKET.every((card) => !starters.has(card.catalogId)));
  for (let seed = 1; seed <= 60; seed += 1) for (const kind of ["boon", "supply", "vending"]) {
    const run = { ...newRun(FIGHTER, seed), stop: STOPS.findIndex((stop) => stop.kind === kind) };
    for (const offer of offersFor(run)) if (offer.boon !== "shred") assert.ok(!starters.has(offer.catalogId), `${offer.label} is not a starter`);
  }
});

test("a run names its shredder offers and gamble outcomes in the Second Printing", async () => {
  const { cardName } = await import("../../app/ladder/run-kit.ts");
  const spNames = new Map(JSON.parse((await import("node:fs")).readFileSync(new URL("../../content/editions/second-printing/runtime.json", import.meta.url), "utf8")).cards.map((card) => [card.catalogId, card.name]));
  let shredSeen = false;
  for (let seed = 1; seed <= 200 && !shredSeen; seed += 1) {
    const offer = offersFor({ ...newRun(FIGHTER, seed), stop: STOPS.findIndex((stop) => stop.kind === "boon") }).find((entry) => entry.boon === "shred");
    if (offer) { assert.equal(offer.label, `Shredder: ${spNames.get(offer.catalogId)}`); shredSeen = true; }
  }
  assert.ok(shredSeen);
  for (let seed = 1; seed <= 80; seed += 1) {
    const run = { ...newRun(FIGHTER, seed), stop: STOPS.findIndex((stop) => stop.kind === "event") };
    const incident = incidentFor(run);
    const index = incident.choices.findIndex((choice) => choice.effects.gamble && (choice.effects.gamble.win.card || choice.effects.gamble.win.equipment || choice.effects.gamble.lose.card || choice.effects.gamble.lose.equipment));
    if (index < 0) continue;
    const after = chooseIncident(run, index);
    for (const id of [...after.added, ...after.equipment]) assert.ok(after.notice.text.includes(cardName(id)), after.notice.text);
    return;
  }
});

test("Standing Orders value a card as the Second Printing prints it; a card it does not print is worth nothing", async () => {
  const { styleCardScore } = await import("../../app/ladder/ladder-orders.ts");
  const { RUN_MARKET } = await import("../../app/ladder/run-kit.ts");
  const { cardScore } = await import("../../engine/bots/bots.mjs");
  const { readFileSync } = await import("node:fs");
  const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
  const sp = new Set(read("../../content/editions/second-printing/runtime.json").cards.map((card) => card.catalogId));
  // A retired First Printing card the Second Printing does not print (its ID is only in the migration's lists).
  const retired = read("../../content/editions/second-printing/migration.json").retiredSeries.flatMap((entry) => entry.cards).find((id) => !sp.has(id));
  assert.ok(retired, "a retired ID the Second Printing does not print");
  assert.equal(styleCardScore(retired, "balanced"), 0);
  // The balanced style tilts nothing, so its score is the printed card's own: the Second Printing card's.
  for (const card of RUN_MARKET.slice(0, 40)) assert.equal(styleCardScore(card.catalogId, "balanced"), cardScore(card, "balanced"), card.catalogId);
});

test("the Ladder deals the Second Printing to everyone now the switch is on", async () => {
  const { EDITION_POLICY, editionFor } = await import("../../app/play/edition-policy.ts");
  assert.equal(EDITION_POLICY.activities["field-test"].rule, "player");
  assert.equal(editionFor("field-test", { pick: "second-printing", firstPrintingCleared: false }), "second-printing");
  assert.equal(editionFor("field-test", { pick: null, firstPrintingCleared: false }), "second-printing");
  assert.equal(editionFor("field-test", { pick: "first-printing", firstPrintingCleared: true }), "second-printing", "an older First Printing pick is ignored");
});

test("the Forge Five sits at a run's Second Printing table, and never at a First Printing one (cut-over M12)", async () => {
  const { forgeFiveSitsOut, withForgeFive } = await import("../../app/forge/forge-five.ts");
  const hand = { specs: [{ catalogId: "FORGE-X1", name: "Stapler Parry", kind: "Defense", zone: "Mid", power: 3, effects: [] }], on: true };
  assert.equal(forgeFiveSitsOut("field-test", withEdition({}, "second-printing"), hand), null);
  assert.equal(forgeFiveSitsOut("field-test", withEdition({}, "first-printing"), hand), "printing");
  assert.equal(withForgeFive("field-test", withEdition({}, "second-printing"), hand).customCards.length, 1);
});

test("bout flavor: a floor's own lines replace the shared list; other stops keep the shared list", async () => {
  const config = (await import("../../content/field-test.json", { with: { type: "json" } })).default;
  for (const [index, floor] of FLOORS.entries()) {
    const stop = STOPS.findIndex((entry) => entry.kind === "bout" && entry.floor === index && entry.segment === "floor");
    const own = config.floorFlavor.floors[floor.id].bout;
    assert.equal(own.length, 6, floor.id);
    for (const seed of [1, 2, 3]) assert.ok(own.includes(flavorFor({ ...newRun(FIGHTER, seed), stop })), floor.id);
  }
  const boon = STOPS.findIndex((stop) => stop.kind === "boon");
  assert.ok(config.flavor.boon.includes(flavorFor({ ...newRun(FIGHTER, 4), stop: boon })));
});

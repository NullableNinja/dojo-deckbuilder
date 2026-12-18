// The shared scoring vocabulary (engine/scoring.mjs, content/scoring.json): the file fits its schema, seeded games
// score the same twice, caps bound farming, and clauses judge a finished match from its log.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { SecondPrintingGame } from "../../engine/game.mjs";
import { eventKinds, judgeClause, matchingEvents, scoreEvents, scoreRule, scoringFileProblems } from "../../engine/scoring.mjs";

const readJson = async (path) => JSON.parse(await readFile(new URL(`../../${path}`, import.meta.url), "utf8"));
const scoring = await readJson("content/scoring.json");
const schema = await readJson("content/scoring.schema.json");
const data = await loadSecondPrintingGameData({ starters: "canonical" });
const playSeeded = (seed) => new SecondPrintingGame(data, { seed }).run();
const SEEDS = [7, 101, 2024];

const attack = (round, attacker, damage, extra = {}) => ({ type: "attack", attacker, defender: 1 - attacker, card: "X", defense: null, damage, zone: "Mid", round, ...extra });

test("content/scoring.json fits its schema and the engine's event kinds", () => {
  assert.deepEqual(scoringFileProblems(scoring, schema), []);
});

test("the schema rejects an unknown event kind, and the engine refuses one too", () => {
  const broken = structuredClone(scoring);
  broken.rules[0].on = "taunt";
  assert.ok(scoringFileProblems(broken, schema).some((problem) => problem.includes("taunt")));
  assert.throws(() => matchingEvents([], "taunt"), /Unknown scoring event kind "taunt"/);
});

test("the file check catches what the schema cannot: duplicate ids, empty rules, clauses with no test", () => {
  const broken = structuredClone(scoring);
  broken.rules.push({ ...broken.rules[0] });
  broken.rules.push({ id: "nothing", on: "attack", add: { floor: true } });
  broken.clauses.push({ id: "empty", label: "Empty" });
  const problems = scoringFileProblems(broken, schema).join("\n");
  assert.match(problems, /Rule id "clean-hit" is used twice/);
  assert.match(problems, /Rule "nothing" adds nothing/);
  assert.match(problems, /Clause "empty" has no test/);
});

test("the schema's kind words stay in step with the engine", () => {
  assert.deepEqual([...schema.properties.rules.items.properties.on.enum].sort(), [...eventKinds()].sort());
});

test("seeded games scored twice give identical totals", () => {
  for (const seed of SEEDS) {
    const first = playSeeded(seed);
    const second = playSeeded(seed);
    for (const seat of [0, 1]) {
      const options = { seat, quarterRounds: scoring.quarterRounds };
      const a = scoreEvents(scoring.rules, first.events, options);
      const b = scoreEvents(scoring.rules, second.events, options);
      assert.deepEqual(a, b, `seed ${seed} seat ${seat}`);
      assert.ok(a.total > 0, `seed ${seed} seat ${seat} scores something`);
      assert.deepEqual(scoring.clauses.map((clause) => judgeClause(clause, first, seat)), scoring.clauses.map((clause) => judgeClause(clause, second, seat)));
    }
  }
});

test("scoring only reads the log: it never changes it", () => {
  const result = playSeeded(SEEDS[0]);
  const before = JSON.stringify(result.events);
  scoreEvents(scoring.rules, result.events, { seat: 0 });
  for (const clause of scoring.clauses) judgeClause(clause, result, 0);
  assert.equal(JSON.stringify(result.events), before);
});

test("a perQuarter cap bounds farming within each quarter", () => {
  const farm = Array.from({ length: 20 }, (_, index) => attack(1 + (index % 4), 0, 1));
  const rule = { id: "farm", on: "attack", add: { perEvent: 1 }, cap: { perQuarter: 3 } };
  const scored = scoreRule(rule, farm, { seat: 0, quarterRounds: 2 });
  assert.equal(scored.count, 20);
  assert.equal(scored.points, 6, "two quarters, three points each");
  assert.equal(scored.capped, 14);
  assert.deepEqual(scored.quarters, { 1: 3, 2: 3 });
});

test("a perDay cap holds across the day's matches", () => {
  const knockouts = Array.from({ length: 4 }, (_, round) => ({ type: "knockout", player: 1, by: 0, round: round + 1 }));
  const rule = { id: "ko", on: "knockout", add: { perEvent: 1 }, cap: { perDay: 5 } };
  assert.equal(scoreRule(rule, knockouts, { seat: 0 }).points, 4);
  assert.equal(scoreRule(rule, knockouts, { seat: 0, earnedToday: 4 }).points, 1);
  assert.equal(scoreEvents([rule], knockouts, { seat: 0, earnedToday: { ko: 5 } }).total, 0);
});

test("where filters: zone, blocked, minDamage, lastOfRound, and the seat that owns the event", () => {
  const log = [
    attack(1, 0, 3, { zone: "High" }),
    attack(1, 1, 0, { defense: "G" }),
    attack(1, 0, 1, { zone: "Low", defense: "G" }),
    attack(2, 0, 2),
  ];
  assert.equal(matchingEvents(log, "attack", { zone: "High" }, 0).length, 1);
  assert.equal(matchingEvents(log, "attack", { minDamage: 2 }, 0).length, 2);
  assert.equal(matchingEvents(log, "attack", {}, 1).length, 1);
  assert.equal(matchingEvents(log, "block", { blocked: true }, 0).length, 1, "seat 0 fully blocked seat 1's attack");
  assert.equal(matchingEvents(log, "block", { blocked: false }, 1).length, 1, "seat 1 blocked part of seat 0's Low attack");
  assert.deepEqual(matchingEvents(log, "attack", { lastOfRound: true }).map((event) => event.round), [1, 2]);
  assert.equal(matchingEvents(log, "attack", { lastOfRound: false }).length, 2);
});

test("add: perEvent plus ofDamage, rounded down per event with floor", () => {
  assert.equal(scoreRule({ id: "a", on: "attack", add: { ofDamage: 0.5 } }, [attack(1, 0, 3)], { seat: 0 }).points, 1.5);
  assert.equal(scoreRule({ id: "a", on: "attack", add: { ofDamage: 0.5, floor: true } }, [attack(1, 0, 3), attack(1, 0, 3)], { seat: 0 }).points, 2);
  assert.equal(scoreRule({ id: "a", on: "attack", add: { perEvent: 1, ofDamage: 1 } }, [attack(1, 0, 4)], { seat: 0 }).points, 5);
});

test("judgeClause: win with 10+ HP, within 6 rounds, without buying from the Market", () => {
  const clause = (id) => scoring.clauses.find((entry) => entry.id === id);
  const record = { winner: 0, rounds: 5, players: [{ id: 0, hp: 12 }, { id: 1, hp: 0 }], events: [attack(5, 0, 4), { type: "purchase", player: 1, round: 2 }] };
  assert.equal(judgeClause(clause("win-with-10-hp"), record, 0).passed, true);
  assert.equal(judgeClause(clause("win-with-10-hp"), { ...record, players: [{ id: 0, hp: 9 }] }, 0).passed, false);
  assert.equal(judgeClause(clause("win-with-10-hp"), record, 1).passed, false, "the loser never passes a win clause");
  assert.equal(judgeClause(clause("win-within-6-rounds"), record, 0).passed, true);
  assert.equal(judgeClause(clause("win-within-6-rounds"), { ...record, rounds: 7 }, 0).passed, false);
  assert.equal(judgeClause(clause("no-market-buys"), record, 0).passed, true, "only the other seat bought");
  const bought = { ...record, events: [...record.events, { type: "purchase", player: 0, round: 3 }] };
  const verdict = judgeClause(clause("no-market-buys"), bought, 0);
  assert.equal(verdict.passed, false);
  assert.deepEqual(verdict.tests.counts.actual, [1]);
});

test("judgeClause reads rounds and the winner from the log when the record has only events", () => {
  const events = [attack(1, 0, 2), attack(4, 0, 2), { type: "victory", player: 0, round: 4 }];
  assert.equal(judgeClause({ id: "c", label: "c", won: true, maxRounds: 4 }, { events }, 0).passed, true);
  assert.equal(judgeClause({ id: "c", label: "c", maxRounds: 3 }, { events }, 0).passed, false);
  assert.equal(judgeClause({ id: "c", label: "c" }, { events }, 0).passed, false, "a clause with no test never passes");
});

test("judgeClause agrees with a real seeded match", () => {
  const result = playSeeded(SEEDS[1]);
  const winner = result.winner;
  const hp = result.players.find((player) => player.id === winner).hp;
  const verdict = judgeClause({ id: "c", label: "c", won: true, minHp: hp, maxRounds: result.rounds }, result, winner);
  assert.equal(verdict.passed, true);
  assert.equal(judgeClause({ id: "c", label: "c", won: true, minHp: hp + 1 }, result, winner).passed, false);
});

// Lane 05 call: a 1v1 Quick Duel ends on its K.O. without a "knockout" log entry (engine/game-base.mjs checkWinner), so
// the K.O. that wins the match was never filed. filedEvents() adds it from the result, once, for every K.O.'d seat the
// log does not already name; nothing else in the log changes.
test("filedEvents adds the closing K.O. a knockout win never logged, and only that", async () => {
  const { filedEvents, scoreRule } = await import("../../engine/scoring.mjs");
  const rule = { id: "ko", on: "knockout", add: { perEvent: 1 } };
  const log = [{ type: "attack", attacker: 0, defender: 1, damage: 4, round: 6 }];
  const duel = { events: log, winner: 0, reason: "knockout", round: 6, players: [{ id: 0, hp: 3 }, { id: 1, hp: 0 }] };
  const filed = filedEvents(duel);
  assert.deepEqual(filed.slice(0, 1), log, "the log itself is kept as it is");
  assert.deepEqual(filed.at(-1), { type: "knockout", player: 1, by: 0, round: 6 });
  assert.equal(scoreRule(rule, filed, { seat: 0 }).points, 1);
  assert.equal(scoreRule(rule, filed, { seat: 1 }).points, 0);
  const logged = { ...duel, events: [...log, { type: "knockout", player: 1, by: 0, round: 6 }] };
  assert.equal(filedEvents(logged).length, 2, "a K.O. the log already names is not added again");
  assert.equal(filedEvents({ ...duel, reason: "round-limit" }), duel.events, "a round-limit win adds nothing");
  assert.equal(filedEvents({ ...duel, winner: null }), duel.events, "an unfinished match adds nothing");
});

test("a rule's autoWeight scales each event's points when the caller says the match was Auto's, inside the same caps", () => {
  const rule = { id: "ko", on: "knockout", add: { perEvent: 1 }, cap: { perDay: 5 }, autoWeight: 0.5 };
  const kos = (count) => Array.from({ length: count }, (_, index) => ({ type: "knockout", player: 1, by: 0, round: index + 1 }));
  assert.equal(scoreRule(rule, kos(3), { seat: 0 }).points, 3, "by hand: in full");
  assert.equal(scoreRule(rule, kos(3), { seat: 0, auto: true }).points, 1.5);
  assert.equal(scoreRule(rule, kos(9), { seat: 0, auto: true, earnedToday: 3.5 }).points, 1.5, "the day's cap holds in weighted points");
  const { autoWeight, ...plain } = rule;
  assert.equal(autoWeight, 0.5);
  assert.equal(scoreRule(plain, kos(3), { seat: 0, auto: true }).points, 3, "a rule without autoWeight counts Auto in full");
});

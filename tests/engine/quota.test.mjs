// Hit Your Numbers (house rule Quota, engine/table-rules/quota.mjs): seeded bouts with the rule on. Every Perk is
// reachable, replays are identical, a missed quota never ends the bout, and a table without the rule is untouched.
import assert from "node:assert/strict";
import test from "node:test";
import scoringDoc from "../../content/scoring.json" with { type: "json" };
import scoringSchema from "../../content/scoring.schema.json" with { type: "json" };
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { SecondPrintingGame } from "../../engine/game.mjs";
import { replayGame, replayMatches } from "../../engine/replay.mjs";
import { scoringFileProblems } from "../../engine/scoring.mjs";
import { PERK_CHOICE, perkOffer, quarterScore, quotaProblems, quotaReceipt, quotaTables } from "../../engine/table-rules/quota.mjs";

const data = await loadSecondPrintingGameData({ starters: "canonical" });
const SEEDS = Array.from({ length: 24 }, (_, index) => index + 1);
const play = (seed, houseRules = ["quota"]) => new SecondPrintingGame(data, { seed, table: { houseRules } }).run();
const results = SEEDS.map((seed) => play(seed));

test("the quota tables are valid: schema, and every rule and Perk names a scoring rule", () => {
  assert.deepEqual(scoringFileProblems(scoringDoc, scoringSchema), []);
  assert.deepEqual(quotaProblems(scoringDoc), []);
  const broken = { ...scoringDoc, quota: { ...scoringDoc.quota, perks: [...scoringDoc.quota.perks, { id: "overhead", rule: "no-such-rule" }] } };
  const problems = quotaProblems(broken).join(" ");
  assert.match(problems, /names rule "no-such-rule"/);
  assert.match(problems, /Perk id "overhead" is used twice/);
});

test("every quarter of every seat is filed against its target, and the bout still plays to the K.O.", () => {
  const { quarterRounds } = quotaTables();
  for (const result of results) {
    assert.notEqual(result.winner, null, `seed ${result.seed} ends with a winner`);
    const quarters = Math.floor(result.rounds / quarterRounds);
    for (const seat of [0, 1]) {
      const filed = result.events.filter((event) => event.type === "quota-filed" && event.player === seat);
      assert.ok(filed.length >= quarters - 1 && filed.length <= quarters, `seed ${result.seed} seat ${seat} files each closed quarter`);
      for (const event of filed) {
        assert.equal(event.met, event.points >= event.target);
        assert.equal(event.points, quarterScore(result.events, seat, event.quarter).points, "the filed score is the log's score");
      }
    }
  }
  assert.ok(results.some((result) => quotaReceipt(result.events, 0).missed > 0 || quotaReceipt(result.events, 1).missed > 0), "a missed quota happens and the bout plays on");
});

test("the Perk offer is a seeded engine choice and every Perk is reachable", () => {
  const taken = new Set();
  for (const result of results) {
    for (const decision of result.decisions.filter((entry) => entry.pendingKind === PERK_CHOICE)) taken.add(decision.choice.optionId);
  }
  assert.deepEqual([...taken].sort(), quotaTables().perks.map((perk) => perk.id).sort(), "every Perk is taken in some seeded bout");
  const game = new SecondPrintingGame(data, { seed: 7, table: { houseRules: ["quota"] } });
  assert.deepEqual(perkOffer(game, 0, 1).map((perk) => perk.id), perkOffer(game, 0, 1).map((perk) => perk.id), "the same seed offers the same Perks");
});

test("a Perk taken scores only in later quarters, never in the quarter it closed", () => {
  for (const result of results) {
    for (const event of result.events.filter((entry) => entry.type === "quota-perk")) {
      const before = quarterScore(result.events, event.player, event.quarter);
      assert.ok(!before.lines.some((line) => line.id === quotaTables().perks.find((perk) => perk.id === event.perk).rule));
    }
  }
});

test("replays of Quota bouts are identical", () => {
  for (const result of results.slice(0, 8)) assert.ok(replayMatches(result, replayGame(data, result)), `seed ${result.seed} replays`);
});

test("a table without Quota files nothing and offers no Perk", () => {
  const plain = play(3, []);
  assert.equal(plain.events.filter((event) => event.type.startsWith("quota")).length, 0);
  assert.equal(plain.decisions.filter((entry) => entry.pendingKind === PERK_CHOICE).length, 0);
});

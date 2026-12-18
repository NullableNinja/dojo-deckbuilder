// The Office Pool (app/home/office-pool.ts, office-pool-bouts.ts): the week decides the field, the bouts and the staff
// picks; the bracket scores 1/2/4 a round; a perfect bracket pays once (the career's receipt id is the week's).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  emptyBracket, entryFor, freshEntry, isOut, isPerfect, MAX_POINTS, parseEntry, pickWinner, poolFor, poolPayout, poolReceiptId,
  poolScore, roundsPlayed, staffEntries, standings,
} from "../../app/home/office-pool.ts";
import { settleRound } from "../../app/home/office-pool-bouts.ts";
import { FIGHTER_CARDS } from "../../app/cards/card-index.ts";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";

const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));
const ROSTER = FIGHTER_CARDS.map((card) => card.catalogId);
const TABLE = { tempo: true, locations: true, balancedMarket: true, houseRules: [] };

function settleAll(pool) {
  let results = emptyBracket();
  for (let round = 0; round < 3; round += 1) results = settleRound(pool, results, round, TABLE).results;
  return results;
}
/** A bracket that picks exactly the results. */
function picksOf(results) {
  let picks = emptyBracket();
  results.forEach((winners, round) => winners.forEach((winner, match) => { picks = pickWinner(picks, round, match, winner); }));
  return picks;
}

test("same week -> same bracket: the field, every bout's winner and the staff picks", () => {
  const a = poolFor(5, ROSTER);
  assert.deepEqual(a, poolFor(5, [...ROSTER].reverse()), "the roster's order does not matter");
  assert.equal(new Set(a.field).size, 8, "eight different fighters");
  assert.notDeepEqual(a.field, poolFor(6, ROSTER).field, "a new week draws a new field");
  assert.deepEqual(settleAll(a), settleAll(poolFor(5, ROSTER)), "the engine plays the same bouts");
  assert.deepEqual(staffEntries(a), staffEntries(poolFor(5, ROSTER)));
});

test("results fill round by round from the winners; scores are 1, 2 and 4 a pick", () => {
  const pool = poolFor(5, ROSTER);
  const results = settleAll(pool);
  assert.equal(roundsPlayed(results), 3);
  assert.ok(results[1].every((winner, match) => results[0].slice(match * 2, match * 2 + 2).includes(winner)), "semifinalists won their quarterfinal");
  assert.ok(results[0].slice(0, 4).includes(results[2][0]) || results[1].includes(results[2][0]));
  const perfect = picksOf(results);
  assert.equal(poolScore(perfect, results), MAX_POINTS);
  assert.equal(MAX_POINTS, 12);
  assert.ok(isPerfect(perfect, results));
  assert.equal(poolScore(emptyBracket(), results), 0);
  const board = standings(pool, perfect, results);
  assert.equal(board[0].handle, "You", "a perfect bracket tops the floor");
  assert.equal(board.length, 4);
});

test("changing a pick clears the fighter it replaced from later rounds", () => {
  const pool = poolFor(5, ROSTER);
  let picks = pickWinner(emptyBracket(), 0, 0, pool.field[0]);
  picks = pickWinner(picks, 1, 0, pool.field[0]);
  picks = pickWinner(picks, 2, 0, pool.field[0]);
  picks = pickWinner(picks, 0, 0, pool.field[1]);
  assert.equal(picks[1][0], null);
  assert.equal(picks[2][0], null);
});

/** The packs' earn rules with the Office Pool switched on at `merit`. */
const withPool = (merit, enabled = true) => ({ ...packs.earnRules, ideas: { ...packs.earnRules.ideas, rules: packs.earnRules.ideas.rules.map((rule) => (rule.id === "office-pool" ? { ...rule, enabled, grants: { merit } } : rule)) } });

test("a perfect bracket pays once; nothing pays while the rule is off", () => {
  const pool = poolFor(5, ROSTER);
  const results = settleAll(pool);
  const perfect = picksOf(results);
  assert.ok(packs.earnRules.ideas.rules.some((rule) => rule.id === "office-pool"), "lane 21's rule is in content/packs.json");
  assert.deepEqual(poolPayout(undefined, perfect, results), [], "no rules pay nothing");
  assert.deepEqual(poolPayout(withPool(150, false), perfect, results), [], "a rule that is off pays nothing");
  assert.deepEqual(poolPayout(withPool(0), perfect, results), [], "a zero rule pays nothing");
  const near = pickWinner(perfect, 2, 0, results[1].find((id) => id !== results[2][0]));
  const oneWrong = packs.earnRules.ideas.rules.find((rule) => rule.id === "office-pool-one-wrong").grants.merit;
  assert.deepEqual(poolPayout(withPool(150), near, results), [{ kind: "merit", count: oneWrong }], "one wrong pick pays the small prize (owner, Dec 17)");
  const rewards = poolPayout(withPool(150), perfect, results);
  assert.deepEqual(rewards, [{ kind: "merit", count: 150 }]);

  const economy = loadEconomy({ packs, stamps: null });
  const state = economy.newCareer({ profileId: "pool", createdAt: "2026-12-05T00:00:00Z", rngSeed: 2 });
  const first = economy.grantRewards(state, { receiptId: poolReceiptId(pool), mode: "office-pool", rewards });
  assert.equal(first.payroll.merit, 150);
  const again = economy.grantRewards(first.state, { receiptId: poolReceiptId(pool), mode: "office-pool", rewards });
  assert.equal(again.payroll.reason, "already-paid");
  assert.equal(again.payroll.merit, 0);
  const nextWeek = economy.grantRewards(first.state, { receiptId: poolReceiptId(poolFor(6, ROSTER)), mode: "office-pool", rewards });
  assert.equal(nextWeek.payroll.merit, 150, "a new week pays again");
});

test("the saved entry: a stored week is kept, another week starts fresh, junk is ignored", () => {
  const entry = { ...freshEntry(5), picks: pickWinner(emptyBracket(), 0, 0, "X") };
  assert.deepEqual(parseEntry(JSON.parse(JSON.stringify(entry))), entry);
  assert.equal(entryFor(entry, 5), entry);
  assert.deepEqual(entryFor(entry, 6), freshEntry(6));
  assert.equal(parseEntry({ week: 5, picks: [[1]], results: [] }), null);
  assert.equal(parseEntry(null), null);
});

test("a fighter who lost a settled bout is out; the winners and unplayed fighters are not", () => {
  const pool = poolFor(5, ROSTER);
  const results = settleAll(pool);
  const champion = results[2][0];
  assert.equal(isOut(pool.field, results, champion), false);
  const losers = pool.field.filter((id) => id !== champion);
  assert.ok(losers.every((id) => isOut(pool.field, results, id)), "everyone else lost a bout");
  assert.ok(pool.field.every((id) => !isOut(pool.field, emptyBracket(), id)), "nothing is settled yet");
});

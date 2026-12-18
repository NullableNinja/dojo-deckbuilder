// Idea prizes through the one door for idea pay (careerStore.fileIdeaPay, app/career/career.ts): the Office Pool's
// perfect bracket (app/home/office-pool.ts filePoolPrize, receipt office-pool:<week>) and a Pay Grade's first clear
// (app/career/personnel.ts payFirstClear, receipt pay-grade:<fighter>:<grade>, 15 Merit x grade). The amount is always
// the rule's; each receipt pays once; both rules ship switched on (owner, Dec 13), and a rule switched off pays nothing.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createCareerStore, economy } from "../../app/career/career.ts";
import { PAY_GRADES_RULE, payFirstClear, payGradeReceiptId, recordPayGrade } from "../../app/career/personnel.ts";
import { emptyBracket, filePoolPrize, pickWinner, poolFor, poolPrizeRule, wrongPicks } from "../../app/home/office-pool.ts";
import { settleRound } from "../../app/home/office-pool-bouts.ts";
import { FIGHTER_CARDS } from "../../app/cards/card-index.ts";

const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) }; };
const switchedOff = { ...packs.earnRules, ideas: { ...packs.earnRules.ideas, rules: packs.earnRules.ideas.rules.map((rule) => ({ ...rule, enabled: false })) } };
const switchedOn = (id) => ({ ...packs.earnRules, ideas: { ...packs.earnRules.ideas, rules: packs.earnRules.ideas.rules.map((rule) => (rule.id === id ? { ...rule, enabled: true } : rule)) } });
const storeWith = (earnRules) => createCareerStore({ storage: () => memory(), now: () => new Date("2026-12-13T10:00:00Z"), random: () => 0.5, earnRules });
const merit = (store) => economy.lifetimeMerit(store.get().state);
const TABLE = { tempo: true, locations: true, balancedMarket: true, houseRules: [] };

function settledWeek(week) {
  const pool = poolFor(week, FIGHTER_CARDS.map((card) => card.catalogId));
  let results = emptyBracket();
  for (let round = 0; round < 3; round += 1) results = settleRound(pool, results, round, TABLE).results;
  let picks = emptyBracket();
  results.forEach((round, index) => round.forEach((winner, match) => { picks = pickWinner(picks, index, match, winner); }));
  return { pool, picks, results };
}

test("both idea prizes ship switched on (owner, Dec 13): the Office Pool's 300 Merit and 15 Merit a Pay Grade", () => {
  for (const id of ["office-pool", PAY_GRADES_RULE]) assert.equal(packs.earnRules.ideas.rules.find((rule) => rule.id === id)?.enabled, true, id);
  const store = storeWith(packs.earnRules);
  const before = merit(store);
  const { pool, picks, results } = settledWeek(5);
  assert.equal(filePoolPrize(store, pool, { picks, results }).eligible, true);
  assert.equal(merit(store) - before, 300);
  assert.equal(payFirstClear("F1", 3, store).eligible, true);
  assert.equal(merit(store) - before, 300 + 45);
});

test("a prize rule switched off pays nothing", () => {
  const store = storeWith(switchedOff);
  const before = merit(store);
  const { pool, picks, results } = settledWeek(5);
  assert.equal(filePoolPrize(store, pool, { picks, results }).reason, "rule-off");
  assert.equal(payFirstClear("F1", 3, store).reason, "rule-off");
  assert.equal(merit(store), before);
});

test("the Office Pool pays a perfect bracket once a week, the rule's 300 Merit, and only when the Final is settled", () => {
  const store = storeWith(switchedOn("office-pool"));
  const before = merit(store);
  const { pool, picks, results } = settledWeek(5);
  assert.equal(filePoolPrize(store, pool, { picks, results: [results[0], results[1], [null]] }), null, "not before the Final");
  assert.equal(filePoolPrize(store, pool, { picks, results }).reason, null);
  assert.equal(merit(store) - before, 300);
  assert.equal(filePoolPrize(store, pool, { picks, results }).reason, "already-paid", "one prize per week");
  assert.equal(merit(store) - before, 300);
});

test("a Pay Grade's first clear pays 15 Merit x grade once per fighter and grade", () => {
  const store = storeWith(switchedOn(PAY_GRADES_RULE));
  const before = merit(store);
  assert.equal(payGradeReceiptId("F1", 3), "pay-grade:F1:3");
  assert.equal(payFirstClear("F1", 3, store).reason, null);
  assert.equal(merit(store) - before, 45);
  assert.equal(payFirstClear("F1", 3, store).reason, "already-paid");
  payFirstClear("F2", 3, store);
  assert.equal(merit(store) - before, 90, "another fighter's clear pays");
});

test("recordPayGrade pays only a grade higher than the fighter had cleared", () => {
  const calls = [];
  const door = { fileIdeaPay: (...args) => { calls.push(args); return null; } };
  recordPayGrade("idea-prize-fighter", 2, door);
  recordPayGrade("idea-prize-fighter", 2, door);
  recordPayGrade("idea-prize-fighter", 1, door);
  recordPayGrade("idea-prize-fighter", 0, door);
  assert.deepEqual(calls, [[PAY_GRADES_RULE, "pay-grade:idea-prize-fighter:2", { units: 2 }]]);
});

test("one wrong pick pays the small prize (owner, Dec 17), two or more pay nothing, and a week pays one prize", () => {
  const rule = packs.earnRules.ideas.rules.find((entry) => entry.id === "office-pool-one-wrong");
  assert.ok(rule?.enabled && rule.grants.merit > 0 && rule.grants.merit < packs.earnRules.ideas.rules.find((entry) => entry.id === "office-pool").grants.merit, "smaller than the perfect prize");
  const { pool, picks, results } = settledWeek(5);
  // The Final picked wrong: one wrong pick out of seven.
  const oneWrong = pickWinner(picks, 2, 0, results[1].find((id) => id !== results[2][0]));
  assert.equal(wrongPicks(oneWrong, results), 1);
  assert.equal(poolPrizeRule(oneWrong, results), "office-pool-one-wrong");
  const store = storeWith(packs.earnRules);
  const before = merit(store);
  assert.equal(filePoolPrize(store, pool, { picks: oneWrong, results }).eligible, true);
  assert.equal(merit(store) - before, rule.grants.merit);
  assert.equal(filePoolPrize(store, pool, { picks, results }).reason, "already-paid", "the week's one receipt: never both prizes");
  // A quarterfinal picked wrong whose fighter was also picked on: two wrong picks, no prize.
  const loser = pool.field.find((id) => !results[0].includes(id));
  const match = Math.floor(pool.field.indexOf(loser) / 2);
  let twoWrong = pickWinner(picks, 0, match, loser);
  twoWrong = pickWinner(twoWrong, 1, Math.floor(match / 2), loser);
  assert.ok(wrongPicks(twoWrong, results) >= 2);
  assert.equal(poolPrizeRule(twoWrong, results), null);
  assert.equal(filePoolPrize(storeWith(packs.earnRules), pool, { picks: twoWrong, results }), null);
  assert.equal(poolPrizeRule(picks, results), "office-pool", "a perfect bracket keeps the big prize");
});

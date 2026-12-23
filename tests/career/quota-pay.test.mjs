// Hit Your Numbers' pay (house rule Quota): a played bout's receipt carries the quarters its player met, and the payroll
// pays earnRules.ideas "quota" per quarter met through the one reward door (applyMatchResult, careerStore.fileResult),
// at most unitsPerDay a day. Nothing while the rule is off, nothing for a bout played without its player.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { matchReceipt } from "../../app/career/career-match.ts";
import { quotaReceipt } from "../../engine/table-rules/quota.mjs";
import { spendFullPay } from "../helpers/full-pay.mjs";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const packs = readJson("../../content/packs.json");
const cards = readJson("../../app/data/cards.json").cards;
const quotaRule = packs.earnRules.ideas.rules.find((rule) => rule.id === "quota");
const withRule = (patch) => structuredClone({ ...packs, earnRules: { ...packs.earnRules, ideas: { ...packs.earnRules.ideas, rules: packs.earnRules.ideas.rules.map((rule) => (rule.id === "quota" ? { ...rule, ...patch } : rule)) } } });
const on = loadEconomy({ packs: withRule({ enabled: true, grants: { merit: 20 } }), stamps: null });
const off = loadEconomy({ packs: withRule({ enabled: false }), stamps: null });
const fresh = (economy) => economy.newCareer({ profileId: "quota", createdAt: "2026-12-13T09:00:00Z", rngSeed: 7 });
const DAY = "2026-12-13";
let next = 0;
const receipt = (met, extra = {}) => ({ matchId: `quota-${(next += 1)}`, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 7, difficulty: "certified", promotions: 0, opponents: 1, day: DAY, at: `${DAY}T10:00:00Z`, quota: { quarters: 3, met, missed: 3 - met }, ...extra });
const quotaLine = (payroll) => payroll.lines.find((line) => line.id === "quota");

test("the measured Quota pay is one value in the earn rule, read through the earn-rule reader", () => {
  assert.equal(typeof quotaRule.grants.merit, "number");
  assert.equal(quotaRule.unitsPerDay, 8);
});

test("a quarter met pays the rule's Merit per quarter, as a line of the bout's own pay", () => {
  const paid = on.applyMatchResult(fresh(on), receipt(2));
  const line = quotaLine(paid.payroll);
  assert.equal(line.merit, 40);
  assert.equal(line.times, 2);
  assert.equal(paid.state.receipts.at(-1).quotaPaid, 2, "the stored receipt notes the quarters paid today");
  assert.equal(quotaLine(on.applyMatchResult(fresh(on), receipt(0)).payroll), undefined, "no quarter met, no line");
});

test("Quota pays at most unitsPerDay quarters a day, and a new day pays again", () => {
  let state = fresh(on);
  let total = 0;
  for (let bout = 0; bout < 4; bout += 1) {
    const paid = on.applyMatchResult(state, receipt(3));
    state = paid.state;
    total += quotaLine(paid.payroll)?.times ?? 0;
  }
  assert.equal(total, quotaRule.unitsPerDay);
  const tomorrow = on.applyMatchResult(state, receipt(3, { day: "2026-12-14", at: "2026-12-14T10:00:00Z" }));
  assert.equal(quotaLine(tomorrow.payroll).times, 3);
});

test("nothing while the rule is off; a bout played without its player earns it on full pay, and nothing past it", () => {
  assert.equal(quotaLine(off.applyMatchResult(fresh(off), receipt(3)).payroll), undefined);
  assert.equal(quotaLine(on.applyMatchResult(fresh(on), receipt(3, { table: "auto-battle" })).payroll).times, 3, "full pay keeps the bonuses of Auto's Merit");
  assert.equal(quotaLine(on.applyMatchResult(spendFullPay(fresh(on), receipt(3).day), receipt(3, { table: "auto-battle" })).payroll), undefined);
  assert.equal(fresh(off).receipts.length, 0);
  assert.ok(!("quotaPaid" in off.applyMatchResult(fresh(off), receipt(3)).state.receipts.at(-1)), "no stored field when nothing is paid");
});

test("a real Quota bout's receipt carries its player's quarters; another table's carries none", () => {
  const fighters = cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
  EngineSession.cardPoolSource = () => null;
  EngineSession.careerSource = () => true;
  const play = (houseRules) => {
    const session = new EngineSession({ mode: "quick-duel", seed: 5, fighters: [fighters[2], fighters[6]], humanSeats: [0], rulesVersion: "test", difficulty: "certified", career: true, table: { houseRules } });
    session.setController(0, { kind: "auto", style: "offensive" });
    for (let guard = 0; guard < 5000 && !session.over; guard += 1) session.stepBots({ pace: "decision" });
    assert.ok(session.over);
    return session;
  };
  const quota = play(["quota"]);
  const { quarters, met, missed } = quotaReceipt(quota.game.events, 0);
  assert.ok(quarters > 0);
  assert.deepEqual(matchReceipt(quota).quota, { quarters, met, missed });
  assert.equal(matchReceipt(play([])).quota, undefined);
});

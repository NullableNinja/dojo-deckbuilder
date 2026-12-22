// The one earn-rule reader (engine/economy/earn-rules.mjs) over content/packs.json earnRules.ideas (F5): every idea's
// rule is off by default, the practice gate pays and counts nothing, and the measured numbers match the measurement.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { earnGate, ideaCost, ideaPay, ideaRule, stakeBonus } from "../../engine/economy/earn-rules.mjs";
import { checkPacks, loadPackInputs } from "../../scripts/check/check-packs.mjs";
import { measureEarnRules } from "../../scripts/measure/earn-rules-measure.mjs";

const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));
const earn = packs.earnRules;
const ids = earn.ideas.rules.map((rule) => rule.id);
/** Rules whose idea has shipped, switched on by its lane (lane 24: Job Board Phase 2; lane 34: its bonus clauses; lane 28: the Hiring Round; lane 31: Escalate to HR; Daily Bout v2: its card) or by the owner (Dec 13: Quota, Pay Grades, the Office Pool; Dec 17: the Office Pool's one-wrong prize; Lost and Found is held off, lead, Dec 18; the Ladder's directed awards through the door; Dec 22: the Daily Bout's weekly page, WP-5). */
const SHIPPED = new Set(["job-board-full-board", "job-board-punch-card", "job-board-bonus-clause", "hiring-round", "escalate", "quota", "pay-grades", "office-pool", "daily-bout", "office-pool-one-wrong", "directed-ladder-floor", "directed-ladder-pass", "directed-ladder-repeat", "daily-bout-week"]);
/** The same rules with every idea switched on. */
const switchedOn = { ...earn, ideas: { ...earn.ideas, rules: earn.ideas.rules.map((rule) => ({ ...rule, enabled: true })) } };

test("every idea's rule ships switched off and pays nothing, until its idea ships", () => {
  for (const id of SHIPPED) assert.ok(ideaRule(earn, id), `${id} is on`);
  for (const id of ids.filter((id) => !SHIPPED.has(id))) {
    assert.equal(ideaRule(earn, id), null, id);
    assert.deepEqual(ideaPay(earn, id, { units: 5 }), {}, id);
    assert.equal(stakeBonus(earn, id, { baseMerit: 100 }), 0, id);
    assert.deepEqual(ideaCost(earn, id), {}, id);
  }
});

test("practice: true never changes Merit, stamps, records or runs", () => {
  assert.deepEqual(earnGate({ practice: true }), { pays: false, stamps: false, records: false, runs: false });
  assert.deepEqual(earnGate({}), { pays: true, stamps: true, records: true, runs: true });
  for (const id of ids) {
    assert.deepEqual(ideaPay(switchedOn, id, { units: 3, practice: true }), {}, id);
    assert.equal(stakeBonus(switchedOn, id, { baseMerit: 100, practice: true }), 0, id);
  }
});

test("a switched-on rule pays per unit, within its daily caps", () => {
  assert.deepEqual(ideaPay(switchedOn, "hiring-round", { units: 2 }), { merit: 210 }, "measured: 105 a hire (scripts/measure/earn-rules-measure.mjs)");
  assert.deepEqual(ideaPay(switchedOn, "hiring-round", { units: 2, fullPaidToday: 3 }), { merit: 105 });
  assert.deepEqual(ideaPay(switchedOn, "job-board-full-board"), { "booster-ticket": 1 });
  assert.deepEqual(ideaPay(switchedOn, "job-board-bonus-clause"), { "ticket-stub": 1 });
  assert.deepEqual(ideaPay(switchedOn, "job-board-punch-card"), { "foil-sheet": 1 });
  assert.deepEqual(ideaPay(switchedOn, "quota", { units: 3 }), { merit: 60 }, "measured: 20 a quarter met (scripts/measure/quota-measure.mjs)");
  assert.equal(stakeBonus(switchedOn, "escalate", { baseMerit: 80 }), 80);
  assert.equal(stakeBonus(switchedOn, "escalate", { baseMerit: 250 }), 100, "capped at one win's Merit");
  assert.deepEqual(ideaCost(switchedOn, "lost-and-found"), { "ticket-stub": 1 });
  assert.deepEqual(ideaCost(switchedOn, "lost-and-found", { freeClaimsLeft: 1 }), {});
  const capped = { ...switchedOn, ideas: { ...switchedOn.ideas, rules: [{ id: "quota", enabled: true, summary: "x", grants: { merit: 10 }, unitsPerDay: 8 }] } };
  assert.deepEqual(ideaPay(capped, "quota", { units: 3, unitsToday: 6 }), { merit: 20 });
  assert.deepEqual(ideaPay(capped, "quota", { units: 3, unitsToday: 8 }), {});
});

test("the measured numbers in packs.json match the measurement", () => {
  const measured = measureEarnRules();
  const rule = (id) => earn.ideas.rules.find((entry) => entry.id === id);
  assert.equal(rule("hiring-round").grants.merit, measured.meritPerHire);
  assert.equal(rule("job-board-full-board").grants.merit ?? 0, measured.fullBoardMerit);
});

test("packs:check rejects a missing idea rule and an unknown currency", () => {
  const inputs = loadPackInputs();
  const withRules = (rules) => ({ ...inputs, packs: { ...inputs.packs, earnRules: { ...inputs.packs.earnRules, ideas: { ...earn.ideas, rules } } } });
  assert.deepEqual(checkPacks(inputs).errors, []);
  const missing = checkPacks(withRules(earn.ideas.rules.filter((rule) => rule.id !== "rivalry"))).errors;
  assert.ok(missing.some((error) => error.includes('"rivalry" has no earn rule')), missing.join("\n"));
  const unknown = checkPacks(withRules(earn.ideas.rules.map((rule) => (rule.id === "pay-grades" ? { ...rule, grants: { gems: 1 } } : rule)))).errors;
  assert.ok(unknown.some((error) => error.includes('unknown currency "gems"')), unknown.join("\n"));
  const drifted = checkPacks(withRules(earn.ideas.rules.map((rule) => (rule.id === "job-board-full-board" ? { ...rule, grants: { merit: 400 } } : rule)))).errors;
  assert.ok(drifted.some((error) => error.includes("would pay more than the Ladder")), drifted.join("\n"));
});

test("the Ladder's directed awards pay through the reward door's idea pay: units of 1 Merit, the engine's amount", () => {
  for (const kind of ["floor", "pass", "repeat"]) assert.deepEqual(ideaPay(earn, `directed-ladder-${kind}`, { units: 25 }), { merit: 25 }, kind);
});

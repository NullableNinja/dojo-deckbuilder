// The reward door for idea pay (careerStore.fileIdeaPay, app/career/career.ts): the amount comes from the one earn-rule
// reader (engine/economy/earn-rules.mjs) over content/packs.json earnRules.ideas, never from the caller; each receipt id
// pays once, through the same grant path as every event reward; a switched-off rule, a practice bout and a used-up cap
// pay nothing. Lanes after lane 28 (Office Pool, Quota, Pay Grades, ...) pay through it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createCareerStore, economy } from "../../app/career/career.ts";

const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) }; };
const rulesWith = (rule) => ({ ...packs.earnRules, ideas: { ...packs.earnRules.ideas, rules: [rule] } });
const storeWith = (earnRules, storage = memory()) => createCareerStore({ storage: () => storage, now: () => new Date("2026-12-13T10:00:00Z"), random: () => 0.5, earnRules });
const paid = (store) => economy.lifetimeMerit(store.get().state);

test("fileIdeaPay pays the rule's grants once per receipt id, and survives a reload", () => {
  const storage = memory();
  const store = storeWith(rulesWith({ id: "hiring-round", enabled: true, summary: "x", grants: { merit: 85 }, fullPayPerDay: 3, afterFullPayShare: 0.5 }), storage);
  const before = paid(store);
  const first = store.fileIdeaPay("hiring-round", "temp-contract:tc-1:0");
  assert.equal(first.reason, null);
  assert.equal(paid(store) - before, 85);
  const again = store.fileIdeaPay("hiring-round", "temp-contract:tc-1:0");
  assert.equal(again.reason, "already-paid", "a second filing of the same receipt pays nothing");
  assert.equal(paid(store) - before, 85);
  const reloaded = storeWith(rulesWith({ id: "hiring-round", enabled: true, summary: "x", grants: { merit: 85 } }), storage);
  assert.equal(reloaded.fileIdeaPay("hiring-round", "temp-contract:tc-1:0").reason, "already-paid", "deduped by receipt id after a reload");
  store.fileIdeaPay("hiring-round", "temp-contract:tc-1:1");
  assert.equal(paid(store) - before, 170, "a new receipt id pays");
});

test("a switched-off or missing rule and a practice bout pay nothing", () => {
  const off = storeWith(rulesWith({ id: "hiring-round", enabled: false, summary: "x", grants: { merit: 85 } }));
  const before = paid(off);
  assert.equal(off.fileIdeaPay("hiring-round", "r1").reason, "rule-off");
  assert.equal(off.fileIdeaPay("no-such-idea", "r2").reason, "rule-off");
  assert.equal(paid(off), before);
  const on = storeWith(rulesWith({ id: "hiring-round", enabled: true, summary: "x", grants: { merit: 85 } }));
  assert.equal(on.fileIdeaPay("hiring-round", "r3", { practice: true }).reason, "rule-off");
  assert.equal(paid(on), before);
});

test("the rule's caps hold: past fullPayPerDay at afterFullPayShare, past unitsPerDay nothing", () => {
  const store = storeWith(rulesWith({ id: "hiring-round", enabled: true, summary: "x", grants: { merit: 85 }, fullPayPerDay: 3, afterFullPayShare: 0.5 }));
  const before = paid(store);
  store.fileIdeaPay("hiring-round", "late", { fullPaidToday: 3 });
  assert.equal(paid(store) - before, 42, "half of 85, rounded down");
  const quota = storeWith(rulesWith({ id: "quota", enabled: true, summary: "x", grants: { merit: 10 }, unitsPerDay: 8 }));
  const start = paid(quota);
  quota.fileIdeaPay("quota", "q1", { units: 3, unitsToday: 6 });
  assert.equal(paid(quota) - start, 20, "only the room left under the cap");
  assert.equal(quota.fileIdeaPay("quota", "q2", { units: 3, unitsToday: 8 }).reason, "rule-off", "a used-up cap pays nothing");
});

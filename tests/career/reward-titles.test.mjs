// The reward history's titles (app/career/reward-titles.ts): every idea rule's receipt reads as where it came from,
// never as the Quick Duel its match-mode fallback would give (lead review of #126, item 8).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rewardTitle } from "../../app/career/reward-titles.ts";

const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));
const ideaModes = packs.earnRules.ideas.rules.map((rule) => `idea:${rule.id}`);

test("no idea rule's receipt is titled as a match", () => {
  const quickDuel = rewardTitle({ mode: "quick-duel" });
  for (const mode of ideaModes) assert.notEqual(rewardTitle({ mode }), quickDuel, `${mode} has a title of its own`);
});

test("the rules that file receipts today are titled by name", () => {
  assert.equal(rewardTitle({ mode: "idea:office-pool-one-wrong" }), "Office Pool, one wrong pick");
  assert.equal(rewardTitle({ mode: "idea:directed-ladder-repeat" }), "Corporate Ladder repeat objective");
  assert.equal(rewardTitle({ mode: "idea:hiring-round" }), "Hiring Round hire");
  assert.equal(rewardTitle({ mode: "idea:a-rule-not-titled-yet" }), "Office bonus");
});

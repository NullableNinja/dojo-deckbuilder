// Hit Your Numbers on Today (app/today/quota-contract.ts): Quota as a Job Board contract kind. A quota contract only
// chooses the Quota table, which the engine plays and files quarter by quarter. The Daily Bout plays it as one of its
// challenge types (content/daily-bout.json).
import test from "node:test";
import assert from "node:assert/strict";
import board from "../../content/job-board.json" with { type: "json" };
import { contractById, dayBoard, shiftDay, TIERS } from "../../app/today/job-board.ts";
import { contractSetup } from "../../app/today/job-bout.ts";
import daily from "../../content/daily-bout.json" with { type: "json" };
import { contractHouseRules, isQuotaContract } from "../../app/today/quota-contract.ts";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { SecondPrintingGame } from "../../engine/game.mjs";
import { quotaReceipt } from "../../engine/table-rules/quota.mjs";

test("the Contract of the Day's weekly Quota format is gone: Hit Your Numbers is a Daily Bout challenge type now", () => {
  assert.equal(board.quota.contractOfTheDay, undefined);
  assert.ok(daily.types.some((type) => type.id === "hit-your-numbers" && type.setup.houseRules?.includes("quota")));
});

test("quota contracts: one per tier in content/job-board.json, posted by the rotation, set up at a Quota table", () => {
  const quota = board.contracts.filter(isQuotaContract);
  assert.deepEqual(quota.map((contract) => contract.tier).sort(), [...TIERS].sort());
  for (const contract of quota) {
    assert.equal(contract.bonus, null, `${contract.id}: the quota is the objective, so it carries no second bonus clause`);
    assert.deepEqual(contractSetup("2026-12-14", contract, "DDB-CHR-CORE-001").houseRules, ["quota"]);
  }
  const ordinary = contractById("job-01");
  assert.equal(isQuotaContract(ordinary), false);
  assert.deepEqual(contractHouseRules(ordinary), []);
  assert.deepEqual(contractSetup("2026-12-14", ordinary, "DDB-CHR-CORE-002").houseRules, []);
  const posted = new Set();
  for (let offset = 0; offset < 120; offset += 1) for (const contract of dayBoard(shiftDay("2027-01-04", offset))) if (isQuotaContract(contract)) posted.add(contract.id);
  assert.deepEqual([...posted].sort(), quota.map((contract) => contract.id).sort(), "every quota contract comes up in its tier's rotation");
});

test("a quota contract's bout runs at a Quota table: its quarters are filed on the receipt, and it plays to the K.O.", async () => {
  const data = await loadSecondPrintingGameData({ starters: "canonical" });
  const contract = board.contracts.find((entry) => isQuotaContract(entry) && entry.tier === "routine");
  const setup = contractSetup("2026-12-14", contract, "DDB-CHR-CORE-001");
  const result = new SecondPrintingGame(data, { seed: setup.seed, table: { houseRules: setup.houseRules } }).run();
  assert.notEqual(result.winner, null);
  assert.ok(quotaReceipt(result.events, 0).quarters > 0, "the player's quarters are filed");
  const plain = new SecondPrintingGame(data, { seed: setup.seed, table: { houseRules: contractHouseRules(contractById("job-01")) } }).run();
  assert.equal(quotaReceipt(plain.events, 0).quarters, 0, "an ordinary contract files no quarters");
});

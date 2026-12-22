// The Job Board floor, on every contract (the auto-floors CI job; docs/decisions/job-board-floor.md): each contract
// played by the floor's base fighters on its days, on the real engine at the board's table, with your agent on
// Balanced. A contract under its tier's floor that content/job-board-floor-known.json does not name fails here, and a
// listed contract that now passes must come off that list (npm run jobs:floor -- --shrink): the list only shrinks.
import assert from "node:assert/strict";
import test from "node:test";
import { describeRate, runJobFloorCheck } from "../../scripts/today/check-job-floor.mjs";
import { KNOWN_FILE } from "../../scripts/today/job-floor.mjs";

test("every Job Board contract meets its tier's floor, or is on the known list, which only shrinks", { timeout: 20 * 60_000 }, async (t) => {
  const { fresh, cleared, rates, minutes, workers } = await runJobFloorCheck();
  t.diagnostic(`${rates.length} contracts on ${workers} workers in ${minutes.toFixed(1)} min`);
  assert.ok(rates.length >= 50 && rates.every((rate) => rate.bouts >= 24), "every contract was played by the floor's fighters");
  assert.deepEqual(fresh.map(describeRate), [], "new contracts under their floor (retune the contract; never add it to the list)");
  assert.deepEqual(cleared, [], `listed contracts that pass now: remove them from ${KNOWN_FILE} (npm run jobs:floor -- --shrink)`);
});

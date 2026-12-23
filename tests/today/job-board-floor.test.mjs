// The Job Board floor, on every contract (the job-floor CI jobs; docs/decisions/job-board-floor.md): each contract
// played by four base fighters on 64 days, on the real engine at the board's table, with your agent on Balanced.
// JOB_FLOOR_SHARD=1/2 plays every second contract, so CI runs the board in two halves side by side. A contract whose
// day-clustered 95% interval is wholly under its tier's floor, and that content/job-board-floor-known.json does not
// name, fails here; a listed contract that now passes must come off that list (npm run jobs:floor -- --shrink).
import assert from "node:assert/strict";
import test from "node:test";
import { describeRate, runJobFloorCheck } from "../../scripts/today/check-job-floor.mjs";
import { KNOWN_FILE } from "../../scripts/today/job-floor.mjs";

test("every Job Board contract meets its tier's floor, or is on the known list, which only shrinks", { timeout: 40 * 60_000 }, async (t) => {
  const { fresh, cleared, near, rates, minutes, workers, shard } = await runJobFloorCheck();
  t.diagnostic(`shard ${shard.index} of ${shard.count}: ${rates.length} contracts on ${workers} workers in ${minutes.toFixed(1)} min`);
  for (const rate of near) t.diagnostic(`near the floor (not failed): ${describeRate(rate)}`);
  assert.ok(rates.length >= 50 / shard.count && rates.every((rate) => rate.bouts === 256), "every contract was played by four fighters on 64 days");
  assert.deepEqual(fresh.map(describeRate), [], "new contracts under their floor (retune the contract; never add it to the list)");
  assert.deepEqual(cleared, [], `listed contracts that pass now: remove them from ${KNOWN_FILE} (npm run jobs:floor -- --shrink)`);
});

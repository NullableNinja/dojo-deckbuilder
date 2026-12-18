// Scaffolding for the wallet ledger build (docs/design/wallet-ledger.md section 9): the migration fixtures load and
// settle on today's economy, and the seeded device fleet replays from its seed. The property itself runs as a todo
// against today's ledger (RS-1) until the ledger lands.
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { MIGRATION_SAVES, TICKET } from "../fixtures/wallet-ledger-saves.mjs";
import { runFleet } from "../fixtures/device-fleet.mjs";

for (const [name, build] of Object.entries(MIGRATION_SAVES)) {
  test(`migration fixture "${name}" settles on today's economy with a whole, non-negative wallet`, () => {
    const settled = economy.settle(build()).state;
    for (const [currency, amount] of Object.entries(settled.wallet)) assert.ok(Number.isInteger(amount) && amount >= 0, `${currency}: ${amount}`);
  });
}

const base = economy.settle(economy.newCareer({ profileId: "fleet", createdAt: "2026-12-01T00:00:00Z", rngSeed: 31 })).state;
const dayText = (day) => `2026-12-${String(Math.min(day, 28)).padStart(2, "0")}`;
const todayEconomy = {
  file: (state, receiptId, day) => economy.grantRewards(state, { receiptId, mode: "story-mode", rewards: [{ kind: TICKET, count: 1 }], at: `${dayText(day)}T10:00:00.000Z` }).state,
  spend: (state) => state,
  merge: (local, remote) => economy.mergeCareers(local, remote, { source: local.ledgerSource }),
};

test("the device fleet replays the same run from the same seed", () => {
  const run = () => runFleet({ base, act: todayEconomy, seed: 7, devices: 3, steps: 40 });
  assert.deepEqual(run().log, run().log);
  assert.ok(run().log.some((entry) => entry.merge) && run().log.some((entry) => entry.file), "a run both files and merges");
});

test("two or three devices that merge within the window hold the single-device total of shared receipts", { todo: "RS-1: today's ledger books a receipt per device; the wallet ledger fixes it" }, () => {
  for (const seed of [1, 2, 3, 4, 5]) for (const devices of [2, 3]) {
    const { copies, reference } = runFleet({ base, act: todayEconomy, seed, devices, steps: 60 });
    const settledAll = copies.reduce((merged, copy) => todayEconomy.merge(merged, copy));
    assert.equal(settledAll.wallet[TICKET], reference.wallet[TICKET], `seed ${seed}, ${devices} devices`);
  }
});

// The Quarterly Review raid's seeded sim (scripts/measure/quarterly-raid-sim.mjs, docs/quarterly-review-v2.md): at
// Certified, every raid Boss gives a spread of damage inside the review's milestone range, takes a fight of a sitting's
// length, and is not cleared. Slow tier: it plays every raid Boss with every judgement.
import test from "node:test";
import assert from "node:assert/strict";
import { raidReport } from "../../scripts/measure/quarterly-raid-sim.mjs";
import { RAID } from "../../app/today/quarterly-raid.ts";

const SEEDS = 6;
const rows = await raidReport(SEEDS);

test("the sim reports every raid Boss with every judgement, deterministically", async () => {
  assert.equal(rows.length, RAID.bosses.length * 3);
  assert.deepEqual(await raidReport(2), await raidReport(2));
});

test("at Certified each raid Boss's damage spreads inside the milestone range, over a sitting's rounds, uncleared", () => {
  for (const row of rows.filter((entry) => entry.label === "Certified")) {
    assert.ok(row.min < row.max, `${row.boss}: the damage spreads`);
    assert.ok(row.median >= 30 && row.median <= 150, `${row.boss}: median ${row.median}`);
    assert.ok(row.rounds >= 6 && row.rounds <= 25, `${row.boss}: ${row.rounds} rounds`);
    assert.equal(row.cleared, 0, `${row.boss}: nobody finishes a review`);
  }
});

test("the 'break it' habit handles a part wherever a raid Boss has one", () => {
  for (const boss of RAID.bosses.filter((entry) => entry.encounter.phases.some((phase) => (phase.start ?? []).some((step) => step.verb === "armorPart")))) {
    const aim = rows.find((row) => row.boss === boss.id && row.label === "Certified, aim");
    assert.ok(aim.handled >= 1, `${boss.id}: ${aim.handled}`);
  }
});

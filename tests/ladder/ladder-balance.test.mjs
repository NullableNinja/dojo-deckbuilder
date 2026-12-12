// Smoke test for scripts/measure/ladder-balance.mjs (npm run ladder:balance; docs/ladder-balance.md): a hand-like run and an
// Auto run finish on real engine bouts, a forced route is taken, the counterfactual replays every fork and incident,
// and the targets read the summary.
import test from "node:test";
import assert from "node:assert/strict";
import { checkTargets, simulateRun, summarize, TARGETS } from "../../scripts/measure/ladder-balance.mjs";

test("ladder:balance plays whole runs by hand and on Auto, and replays its choices", async () => {
  const hand = await simulateRun({ player: "novice", route: "orders", index: 0, cf: true });
  const auto = await simulateRun({ player: "auto-balanced", route: "quiet", index: 1 });
  for (const rec of [hand, auto]) {
    assert.ok(rec.status === "won" || rec.status === "lost", `${rec.player} finished (${rec.status}, stuck ${rec.stuck})`);
    assert.equal(rec.stuck, null);
    assert.ok(rec.bouts >= 1 && rec.fights.length === rec.bouts);
    assert.ok(rec.floors[0].maxHp > 0, "the build at Floor 1's door is recorded");
  }
  assert.ok(hand.minutes > auto.minutes, "a hand run takes longer than an Auto run");
  assert.ok(Array.isArray(hand.flips) && hand.flips.every((flip) => flip.kind === "route" || flip.kind === "incident"));
  const again = await simulateRun({ player: "novice", route: "orders", index: 0 });
  assert.deepEqual([again.status, again.floor, again.bouts], [hand.status, hand.floor, hand.bouts], "seeded: the same run replays exactly");
  const row = summarize([hand, auto]);
  assert.equal(row.runs, 2);
  assert.equal(row.reached[0], 2);
  assert.ok(Array.isArray(checkTargets(new Map([["novice|orders", row]]), row)));
  assert.ok(TARGETS.firstClear[0] < TARGETS.firstClear[1] && TARGETS.floorShare < 0.5);
});

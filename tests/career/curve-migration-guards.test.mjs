// Mutation sweep 2 (docs/decisions/test-integrity-mutation-sweep-2.md): engine/economy/migrations.mjs migrateCurve on
// two records the other curve tests never build. A save with no track revision and nothing but its Merit (no floor, no
// claimed levels) is held at the level its Merit reaches, and is paid nothing for the levels it already passed. A
// record already on this track is returned as it is.
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";

const fresh = (seed = 5) => economy.newCareer({ profileId: `profile-${seed}`, createdAt: "2026-12-11T09:00:00Z", rngSeed: seed });
const meritFor = (level) => economy.levels.find((entry) => entry.level === level).meritTotal;
const TICKET = "booster-ticket";
const wallet = (state) => ({ tickets: state.wallet[TICKET] ?? 0, sheets: state.wallet[economy.foilCurrency] ?? 0 });

test("a save with no revision, floor or claimed levels is held at its Merit's level and paid nothing for it", () => {
  for (const level of [6, 12]) {
    const { curveRevision: _revision, levelFloor: _floor, claimedLevels: _levels, claimedQuarters: _quarters, ...bare } = fresh(level);
    const saved = { ...bare, merit: meritFor(level) };
    const moved = economy.migrateCurve(saved);
    assert.equal(moved.levelFloor, level, "the floor is the level its Merit reaches");
    for (let held = 1; held <= level; held += 1) assert.ok(moved.claimedLevels.includes(held), `Level ${held} is marked claimed`);
    assert.deepEqual(wallet(economy.settle(moved).state), wallet(saved), "no level reward is paid again");
  }
});

test("a record already on this track passes through unchanged", () => {
  const current = economy.settle({ ...fresh(9), merit: meritFor(4) }).state;
  assert.equal(current.curveRevision, economy.curveRevision);
  assert.ok(Array.isArray(current.claimedQuarters));
  assert.equal(economy.migrateCurve(current), current, "nothing to move: the same record");
  const { keptRoster: _roster, ledger: _ledger, ...sparse } = current;
  assert.deepEqual(economy.migrateCurve(sparse), sparse, "fields this track does not need are not added");
});

// Revision 5 (the refit for Auto full pay, earnRules.fullPay; lead, Dec 22): a save on revision 4 keeps the level it had,
// never one below, and the same share of the way to the next.
test("a revision 4 save keeps its level on revision 5, never lower, at the same share of the way to the next", () => {
  const old = economy.packs.levelTrack.previousRevisions.find((entry) => entry.revision === 4).meritTotals;
  assert.equal(economy.curveRevision, 5);
  for (let level = 1; level < old.length; level += 1) {
    for (const share of [0, 0.5, 0.99]) {
      const merit = Math.floor(old[level - 1] + share * (old[level] - old[level - 1]));
      const moved = economy.migrateCurve({ ...fresh(level), curveRevision: 4, merit, meritOnly: 0 });
      const reached = economy.levelOf(economy.settle(moved).state);
      assert.ok(reached >= level, `Level ${level} at ${share}: now ${reached}`);
      assert.equal(reached, level, `Level ${level} at ${share}: the same level`);
      assert.equal(moved.levelFloor >= level, true, "the floor holds the level");
    }
  }
});

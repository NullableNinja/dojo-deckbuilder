// Mutation sweep 2 (docs/decisions/test-integrity-mutation-sweep-2.md): engine/economy/migrations.mjs migrateCurve on
// two records the other curve tests never build. A save with no track revision and nothing but its Merit (no floor, no
// claimed levels) is held at the level its Merit reaches, and is paid nothing for the levels it already passed. A
// record already on this track is returned as it is.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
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

// The lead, Dec 23 (a UX report on #544): a save with no revision means the current track, and every save the game
// writes stores its revision. Past the last level it keeps its Merit as it is, so its way toward the next bonus reads
// as this track measures it, never moved as if it came from an older one.
test("a missing revision is read as the current track past the last level too: no move, no Merit change", () => {
  const top = economy.levels.at(-1);
  const merit = top.meritTotal + 100;
  const current = economy.settle({ ...fresh(31), merit, claimedLevels: economy.levels.map((entry) => entry.level), levelFloor: top.level }).state;
  const { curveRevision: _revision, ...withoutRevision } = current;
  const read = economy.migrateCurve(withoutRevision);
  assert.equal(read.curveRevision, economy.curveRevision);
  assert.equal(read.merit, merit, "no Merit change");
  assert.equal(read.meritOnly, current.meritOnly);
  assert.equal(read.trackCredit, current.trackCredit);
  assert.equal(read.bonusRewards, current.bonusRewards, "no bonus counted as held beyond what its Merit reaches");
  assert.deepEqual(economy.progressOf(read), economy.progressOf(current), "the bonus meter reads as on the current track");
  assert.deepEqual(wallet(economy.settle(read).state), wallet(current), "nothing paid");
});

// Revision 5 (the refit for Auto full pay, earnRules.fullPay; lead, Dec 22) and the code review of #544: a save on
// revision 4 keeps its level and its share of the way through that level. Level progress is a measure, not spendable
// Merit: it moves to the same place on revision 5, and lifetime Merit (Petty Cash) and the wallet stay as they were,
// what the new track needs beyond them booked as trackCredit (engine/economy/migrations.mjs).
const revisionFour = economy.packs.levelTrack.previousRevisions.find((entry) => entry.revision === 4);
const shareOf = (progress) => progress.into / progress.span;
/** A revision 4 save at `level`, `share` of the way to the next (past the end: `share` of a post-30 bonus), with `spare` Spare Merit. */
function revisionFourSave(level, share, spare) {
  const old = revisionFour.meritTotals;
  const span = level < old.length ? old[level] - old[level - 1] : revisionFour.afterFinalMeritPerReward;
  const merit = Math.floor(old[level - 1] + share * span);
  return { ...fresh(level), curveRevision: 4, merit, meritOnly: spare, levelFloor: Math.min(level, old.length), claimedLevels: old.map((total, index) => (merit >= total ? index + 1 : null)).filter(Boolean) };
}

test("a revision 4 save keeps its level and its share of the way on revision 5, mints nothing, and keeps its Spare Merit straight", () => {
  assert.equal(economy.curveRevision, 5);
  const finalLevel = revisionFour.meritTotals.length;
  const cases = [[5, 0.5], [10, 0.99], [finalLevel, 0], [finalLevel, 0.5]];
  for (let level = 1; level < finalLevel; level += 1) cases.push([level, 0.25]);
  for (const [level, share] of cases) for (const spare of [0, 500, 200_000]) {
    const before = revisionFourSave(level, share, spare);
    const moved = economy.settle(economy.migrateCurve(before)).state;
    const said = `Level ${level} at ${share}, ${spare} Spare Merit`;
    assert.equal(economy.levelOf(moved), level, `${said}: the same level`);
    const progress = economy.progressOf(moved);
    assert.equal(progress.level, level, `${said}: the meter's level`);
    assert.ok(Math.abs(shareOf(progress) - share) <= 0.005, `${said}: share ${shareOf(progress).toFixed(3)}`);
    assert.equal(economy.lifetimeMerit(moved), before.merit + before.meritOnly, `${said}: lifetime Merit (Petty Cash) is conserved`);
    assert.deepEqual(wallet(moved), wallet(before), `${said}: nothing is paid into the wallet`);
    // Spare Merit pays for the rise as far as it goes; what is still short is level credit, never Merit.
    const credit = moved.trackCredit ?? 0;
    assert.ok(moved.meritOnly >= 0 && credit >= 0 && !(moved.meritOnly > 0 && credit > 0), `${said}: Spare Merit ${moved.meritOnly}, credit ${credit}`);
  }
});

test("the payroll slip's meter reads the level floor as every meter does, so it shows the moved level and share", () => {
  for (const [level, share] of [[5, 0.5], [10, 0.99]]) {
    const moved = economy.settle(economy.migrateCurve(revisionFourSave(level, share, 0))).state;
    const slip = economy.progressOf(moved);
    assert.equal(slip.level, level);
    assert.ok(Math.abs(shareOf(slip) - share) <= 0.005);
  }
  // A career held at its floor above what its Merit reaches: the bare Merit reading shows the level below; the slip may not.
  const held = { ...fresh(3), merit: meritFor(10) - 1, levelFloor: 10 };
  assert.equal(economy.levelProgress(held.merit).level, 9);
  assert.equal(economy.progressOf(held).level, 10);
  const slipSource = readFileSync(new URL("../../app/career/career-payroll.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(slipSource, /economy\.levelProgress\(/, "the slip reads progressOf, never the bare Merit");
});

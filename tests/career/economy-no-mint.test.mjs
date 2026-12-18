// Nothing in the career's bookkeeping may mint Merit, Petty Cash or wallet items (bug hunt, Dec 2026; the lead's
// Petty Cash investigation). Three paths did:
// 1. Moving a career to a costlier level track raised its Merit to keep the share of the way to the next level, and
//    back-paid the new track's rewards for levels it already held (engine/economy/migrations.mjs migrateCurve).
// 2. A career record missing its track revision was read as revision 1, so a current career moved again on load
//    (app/career/career.ts normalizeState).
// 3. Two copies of a career each booked the same level rewards under their own device's ledger source, so a merge
//    paid them twice; and Merit and Merit only merged by separate maximums, which can exceed either copy
//    (engine/economy/migrations.mjs mergeCareers).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CAREER_KEY, createCareerStore, crc32, economy } from "../../app/career/career.ts";

const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));
const revisionOne = packs.levelTrack.previousRevisions.find((entry) => entry.revision === 1);
const TICKET = "booster-ticket";
const SHEET = economy.foilCurrency;
const fresh = (seed = 5) => economy.newCareer({ profileId: `profile-${seed}`, createdAt: "2026-12-11T09:00:00Z", rngSeed: seed });
const lifetime = (state) => state.merit + (Number(state.meritOnly) || 0);
const meritFor = (level) => economy.levels.find((entry) => entry.level === level).meritTotal;
const wallet = (state) => ({ tickets: state.wallet[TICKET] ?? 0, sheets: state.wallet[SHEET] ?? 0 });

/** A career saved on the first track: revision 1 and the levels it held there. */
function revisionOneCareer(merit, extra = {}) {
  const { claimedQuarters, levelFloor, keptRoster, modesUsed, ...old } = fresh();
  const claimedLevels = revisionOne.meritTotals.map((total, index) => (merit >= total ? index + 1 : null)).filter(Boolean);
  return { ...old, curveRevision: 1, merit, claimedLevels, ...extra };
}
const oldLevelOf = (merit) => revisionOne.meritTotals.filter((total) => merit >= total).length;

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
const storeOn = (storage) => createCareerStore({ storage: () => storage, now: () => new Date("2026-12-11T12:00:00Z"), random: () => 0.42 });

test("moving to a costlier track keeps the level and mints no Merit, Petty Cash or wallet items", () => {
  for (const merit of [3900, 8000, revisionOne.meritTotals.at(-1) + 500]) {
    const before = revisionOneCareer(merit);
    const moved = economy.settle(before).state;
    assert.ok(economy.levelOf(moved) >= oldLevelOf(merit), `old Level ${oldLevelOf(merit)} is kept`);
    assert.equal(lifetime(moved), lifetime(before), `lifetime Merit stays ${lifetime(before)} (no Petty Cash minted)`);
    assert.deepEqual(wallet(moved), wallet(before), "no tickets or Foil Sheets for levels already held");
  }
});

test("Merit only pays for keeping the share of the way, when the career has it, and lifetime Merit stays the same", () => {
  const before = revisionOneCareer(3900, { meritOnly: 20_000 });
  const moved = economy.settle(before).state;
  assert.equal(lifetime(moved), lifetime(before));
  assert.ok(moved.merit > before.merit, "counted Merit rises to keep the share of the way");
  assert.equal(moved.meritOnly, lifetime(before) - moved.merit, "the rise comes out of Merit only");
  assert.deepEqual(wallet(moved), wallet(before));
});

test("a career record missing its track revision is read as the current track, and loads unchanged", () => {
  const current = economy.settle({ ...fresh(9), merit: 6250 }).state;
  const { curveRevision, ...withoutRevision } = current;
  const storage = memoryStorage();
  storage.setItem(CAREER_KEY, JSON.stringify({ checksum: crc32(JSON.stringify(withoutRevision)), data: withoutRevision }));
  const loaded = storeOn(storage).get().state;
  assert.equal(loaded.curveRevision, economy.curveRevision);
  assert.equal(loaded.merit, current.merit, "no Merit is added");
  assert.equal(economy.levelOf(loaded), economy.levelOf(current), "the level does not jump");
  assert.deepEqual(wallet(loaded), wallet(current));
});

test("two copies that each reach the same level merge to that level's rewards once", () => {
  const base = economy.settle({ ...fresh(11) }).state;
  const reach = (source) => economy.settle({ ...base, ledgerSource: source, merit: meritFor(10) }).state;
  const phone = reach("phone");
  const laptop = reach("laptop");
  assert.deepEqual(wallet(phone), wallet(laptop), "both copies hold the same rewards");
  const merged = economy.mergeCareers(phone, laptop);
  assert.deepEqual(wallet(merged), wallet(phone), "a merge counts each level's rewards once");
  assert.deepEqual(wallet(economy.mergeCareers(laptop, phone)), wallet(phone));
});

test("a merge keeps one copy's Merit and Merit only together, never more than either copy holds", () => {
  // Settled, as every stored career is: its level floor holds the level its Merit reached.
  const a = economy.settle({ ...fresh(13), merit: 10_000, meritOnly: 0 }).state;
  const b = economy.settle({ ...fresh(13), merit: 5_000, meritOnly: 8_000 }).state;
  for (const [left, right] of [[a, b], [b, a]]) {
    const merged = economy.mergeCareers(left, right);
    assert.ok(lifetime(merged) <= Math.max(lifetime(a), lifetime(b)), `lifetime ${lifetime(merged)} is no more than either copy`);
    assert.equal(lifetime(merged), Math.max(lifetime(a), lifetime(b)), "and no less than the larger");
    assert.ok(economy.levelOf(merged) >= Math.max(economy.levelOf(a), economy.levelOf(b)), "never a lower level");
  }
});

/** The same career as a build before per-milestone sources booked it: every milestone's rewards under the device. */
function asOldBuild(state) {
  const device = state.ledgerSource;
  const ledger = {};
  for (const [source, entry] of Object.entries(state.ledger)) {
    const into = source.startsWith("milestone:") ? device : source;
    const target = ledger[into] ?? { earned: {}, spent: {} };
    for (const side of ["earned", "spent"]) for (const [currency, amount] of Object.entries(entry[side] ?? {})) target[side][currency] = (target[side][currency] ?? 0) + amount;
    ledger[into] = target;
  }
  const { milestoneLedger, ...rest } = state;
  return { ...rest, schema: 3, ledger };
}

test("the per-milestone ledger is a new career schema, so a build before it cannot sync against it", async () => {
  const { CAREER_SCHEMA } = await import("../../engine/economy/collection.mjs");
  const { isNewerCareer } = await import("../../app/platform/cloud-sync.ts");
  assert.equal(CAREER_SCHEMA, 4);
  const data = { ...fresh(), schema: CAREER_SCHEMA };
  const record = JSON.stringify({ checksum: crc32(JSON.stringify(data)), data });
  assert.equal(isNewerCareer(record, 3), true, "a schema 3 build sees the record as newer and leaves it alone");
});

test("an old build's copy and a new build's copy of one career merge to each milestone's rewards once", () => {
  const base = economy.settle({ ...fresh(17) }).state;
  const reached = economy.settle({ ...base, ledgerSource: "phone", merit: meritFor(10) }).state;
  const oldTab = asOldBuild(reached);
  const newTab = reached;
  assert.deepEqual(wallet(oldTab), wallet(newTab), "both tabs hold the same rewards");
  for (const [left, right] of [[oldTab, newTab], [newTab, oldTab]]) {
    assert.deepEqual(wallet(economy.mergeCareers(left, right)), wallet(newTab), "the milestones count once");
  }
});

test("moving an old build's milestone rewards to their own sources never changes the balance, and runs once", () => {
  const base = economy.settle({ ...fresh(19) }).state;
  const reached = economy.settle({ ...base, ledgerSource: "phone", merit: meritFor(12) }).state;
  const old = asOldBuild(economy.grantRewards(reached, { receiptId: "event-x", mode: "event", rewards: [{ kind: TICKET, count: 3 }] }).state);
  const moved = economy.settle(old).state;
  assert.deepEqual(wallet(moved), wallet(old), "a move, never an addition");
  assert.ok(Object.keys(moved.ledger).some((source) => source.startsWith("milestone:")), "the milestones have their own sources");
  assert.deepEqual(economy.settle(moved).state.ledger, moved.ledger, "a second settle moves nothing more");
});

// ---- The lead's review of #123 -----------------------------------------------------------------

/** A save from before the track had a revision: the first track's levels, no quarters, no floor, no revision. */
function unrevisionedOldSave(merit) {
  const { curveRevision, ...rest } = revisionOneCareer(merit);
  return rest;
}
const saveOn = (storage, data) => storage.setItem(CAREER_KEY, JSON.stringify({ checksum: crc32(JSON.stringify(data)), data }));

test("an old save with no track revision, loaded through the store, is paid nothing for milestones it already passed", () => {
  for (const merit of [3900, 8000]) {
    const saved = unrevisionedOldSave(merit);
    const storage = memoryStorage();
    saveOn(storage, saved);
    const loaded = storeOn(storage).get().state;
    assert.equal(lifetime(loaded), lifetime(saved), "no Merit or Petty Cash");
    assert.deepEqual(wallet(loaded), wallet(saved), "no tickets or Foil Sheets for quarters it had passed");
    const again = storeOn(storage).get().state;
    assert.deepEqual(wallet(again), wallet(saved), "a reload pays nothing either");
    assert.deepEqual(wallet(economy.settle(again).state), wallet(saved), "nor does the next settle");
  }
});

test("the engine reads a career with no track revision as the current track: no move, nothing paid", () => {
  const current = economy.settle({ ...fresh(23), merit: meritFor(12) }).state;
  const { curveRevision, ...withoutRevision } = current;
  const settled = economy.settle(withoutRevision).state;
  assert.equal(settled.curveRevision, economy.curveRevision);
  assert.equal(settled.merit, current.merit, "not moved as if it were on the first track");
  assert.equal(economy.levelOf(settled), economy.levelOf(current));
  assert.deepEqual(wallet(settled), wallet(current));
});

test("bonus rewards after the last level, reached on two copies, merge to each bonus once", () => {
  const finalTotal = economy.levels.at(-1).meritTotal;
  const span = packs.levelTrack.afterFinalLevel.meritPerReward;
  const base = economy.settle({ ...fresh(29), merit: finalTotal }).state;
  const reach = (source) => economy.settle({ ...base, ledgerSource: source, merit: finalTotal + 2 * span }).state;
  const phone = reach("phone");
  const laptop = reach("laptop");
  assert.equal(phone.bonusRewards, 2);
  assert.deepEqual(wallet(economy.mergeCareers(phone, laptop)), wallet(phone), "each bonus counts once");
});

test("a series finished on two copies merges to its completion rewards once", () => {
  const base = economy.settle({ ...fresh(31) }).state;
  const series = economy.boosters[0];
  const finish = (source) => economy.settle({ ...base, ledgerSource: source, opened: [...new Set([...base.opened, ...series.cards.map((card) => card.catalogId)])] }).state;
  const phone = finish("phone");
  const laptop = finish("laptop");
  assert.ok(phone.claimedSeries.includes(series.id), "the series is claimed");
  assert.ok(wallet(phone).tickets + wallet(phone).sheets > wallet(base).tickets + wallet(base).sheets, "and it paid something");
  assert.deepEqual(wallet(economy.mergeCareers(phone, laptop)), wallet(phone), "the series counts once");
});

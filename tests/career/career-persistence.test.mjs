// Career fields that must outlive the 100-receipt display list, a page load, a Dojo Record code and a merge:
// story chapter finishes (the replay Merit share), paid-once grants (Quarterly Review milestones, Orientation, contracts)
// and booster foils (a card already held in foil is never filed or revealed as a new foil).
import assert from "node:assert/strict";
import test from "node:test";
import { CAREER_KEY, createCareerStore, crc32, economy, exportCode, normalizeState, parseCode, parseStoredRecord } from "../../app/career/career.ts";

const newCareer = (profileId = "p1", rngSeed = 5) => economy.migrateToOneCollection(economy.newCareer({ profileId, createdAt: "2026-12-01T00:00:00Z", rngSeed })).state;
const record = (state) => JSON.stringify({ checksum: crc32(JSON.stringify(state)), data: state });
function memoryStorage() {
  const map = new Map();
  return { map, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
const storeOn = (storage) => createCareerStore({ storage: () => storage, now: () => new Date("2026-12-12T12:00:00Z"), random: () => 0.42 });
let matches = 0;
const playMatches = (state, count) => {
  let next = state;
  for (let match = 0; match < count; match += 1) next = economy.applyMatchResult(next, { matchId: `m-${(matches += 1)}`, mode: "quick-duel", table: "vs-bots", result: "loss", rounds: 6, promotions: 0, opponents: 1, day: "2026-12-12", at: "2026-12-12T10:00:00Z" }).state;
  return next;
};

// ---- Story chapter finishes ------------------------------------------------------------------------------------------

test("story chapter finishes survive a page load, the next save, a Dojo Record code and a merge", async () => {
  const storage = memoryStorage();
  const state = { ...newCareer(), storyFinishes: { "story:ch1": 3, "saga:parry-1": 1 } };
  storage.setItem(CAREER_KEY, record(state));
  const store = storeOn(storage);
  assert.deepEqual(store.get().state.storyFinishes, state.storyFinishes, "read back on load");
  assert.equal(economy.chapterReplayShare(store.get().state, "story", "ch1"), 0, "a third replay still pays no Merit after a reload");
  store.setOpenDojo(true);
  assert.deepEqual(JSON.parse(storage.getItem(CAREER_KEY)).data.storyFinishes, state.storyFinishes, "kept by the next save");
  assert.deepEqual(parseStoredRecord(record(state)).storyFinishes, state.storyFinishes);
  assert.deepEqual((await parseCode(await exportCode(state))).storyFinishes, state.storyFinishes, "carried by a Dojo Record code");
  assert.deepEqual(normalizeState({ ...state, storyFinishes: { ok: 2, negative: -1, text: "x", fraction: 1.5 } }).storyFinishes, { ok: 2, fraction: 1 }, "only whole counts are kept");
});

// ---- Paid-once grants ------------------------------------------------------------------------------------------------

test("a Quarterly Review milestone pays once a week even after 100 more receipts", () => {
  const first = economy.applyWeeklyBoss(newCareer(), { week: "2026-W50", damage: 130 });
  assert.equal(first.payroll.eligible, true);
  const busy = playMatches(first.state, 101);
  assert.equal(busy.receipts.some((entry) => entry.matchId.startsWith("weekly:")), false, "the display receipts have moved on");
  const again = economy.applyWeeklyBoss(busy, { week: "2026-W50", damage: 130 });
  assert.equal(again.payroll.reason, "already-paid");
  assert.equal(economy.applyWeeklyBoss(busy, { week: "2026-W51", damage: 130 }).payroll.eligible, true, "next week pays again");
});

test("a one-time grant (Orientation's welcome) never pays twice, however many receipts follow", () => {
  const grant = { receiptId: "orientation-welcome", mode: "orientation", rewards: [{ kind: "merit", count: 100 }] };
  const paid = economy.grantRewards(newCareer(), grant).state;
  const busy = playMatches(paid, 101);
  assert.equal(economy.grantRewards(busy, grant).payroll.reason, "already-paid");
  assert.equal(economy.applyJobBoard(playMatches(economy.applyJobBoard(busy, { day: "2026-12-12", contractId: "c1", tier: Object.keys(economy.packs.earnRules.jobBoard.fees)[0] }).state, 101), { day: "2026-12-12", contractId: "c1", tier: Object.keys(economy.packs.earnRules.jobBoard.fees)[0] }).payroll.reason, "already-paid");
});

test("paid-once grants survive a page load and a code, and merge as a union", async () => {
  const paid = economy.grantRewards(newCareer(), { receiptId: "orientation-welcome", mode: "orientation", rewards: [{ kind: "merit", count: 100 }] }).state;
  const storage = memoryStorage();
  storage.setItem(CAREER_KEY, record(paid));
  const loaded = storeOn(storage).get().state;
  assert.equal(economy.grantRewards(playMatches(loaded, 101), { receiptId: "orientation-welcome", mode: "orientation", rewards: [] }).payroll.reason, "already-paid");
  const decoded = await parseCode(await exportCode(paid));
  assert.equal(economy.grantRewards(playMatches(decoded, 101), { receiptId: "orientation-welcome", mode: "orientation", rewards: [] }).payroll.reason, "already-paid");
  const other = economy.applyWeeklyBoss(newCareer("p2", 8), { week: "2026-W50", damage: 130 }).state;
  const merged = playMatches(economy.mergeCareers(paid, other), 101);
  assert.equal(economy.grantRewards(merged, { receiptId: "orientation-welcome", mode: "orientation", rewards: [] }).payroll.reason, "already-paid");
  assert.equal(economy.applyWeeklyBoss(merged, { week: "2026-W50", damage: 130 }).payroll.reason, "already-paid");
});

// ---- Booster foils ---------------------------------------------------------------------------------------------------

test("a booster foil roll on a card already held in foil is not filed or revealed again, and the pack is unchanged", () => {
  let found = 0;
  for (let seed = 1; seed <= 60 && found < 3; seed += 1) {
    const base = { ...newCareer("foil", seed), wallet: { "booster-ticket": 1 } };
    const series = economy.seriesStatus(base).find((entry) => entry.unlocked && !entry.complete).id;
    const plain = economy.openBooster(base, series);
    if (!plain.foils.length) continue;
    found += 1;
    const held = { ...base, foils: [...(base.foils ?? []), ...plain.foils] };
    const opened = economy.openBooster(held, series);
    assert.deepEqual(opened.cards, plain.cards, "the same cards: the foil rolls draw the same numbers");
    assert.deepEqual(opened.foils, [], "no foil shown for a card already held in foil");
    assert.equal(opened.state.foils.length, new Set(opened.state.foils).size, "the foils list has no repeats");
    assert.equal(opened.state.packHistory.at(-1).foils, undefined);
  }
  assert.ok(found > 0, "some seed rolls a foil");
});

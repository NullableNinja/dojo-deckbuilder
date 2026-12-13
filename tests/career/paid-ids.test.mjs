// One reward per match id, for good: the career keeps a compact, bounded record of every receipt id it was paid for
// (engine/economy/paid-ids.mjs), so a fixed-seed match never pays twice, however many receipts follow it.
import assert from "node:assert/strict";
import test from "node:test";
import { createCareerStore, economy, exportCode, normalizeState, parseCode } from "../../app/career/career.ts";
import { idWasPaid, PAID_ID_CAP, paidIdHash, readPaidIds, withPaidIds, writePaidIds } from "../../engine/economy/paid-ids.mjs";

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
const store = () => createCareerStore({ storage: () => memoryStorage(), now: () => new Date(2026, 11, 12, 15), random: () => 0.42 });
const match = (matchId) => ({ matchId, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 8, promotions: 0, opponents: 1 });

test("a fixed-seed match pays once, even after hundreds of newer receipts", () => {
  const career = store();
  const fixed = "quick-duel:12345:DDB-CHR-CORE-001+DDB-CHR-CORE-005";
  assert.equal(career.fileResult(match(fixed)).eligible, true);
  for (let index = 0; index < 150; index += 1) career.fileResult(match(`other-${index}`));
  assert.equal(career.get().state.receipts.some((entry) => entry.matchId === fixed), false, "the display receipts moved on");
  const merit = career.get().state.merit;
  const again = career.fileResult(match(fixed));
  assert.equal(again.eligible, false);
  assert.equal(again.reason, "already-paid");
  assert.equal(career.get().state.merit, merit, "nothing paid");
  assert.equal(career.fileResult(match("brand-new")).eligible, true, "a new id still pays");
});

test("a career saved before the record starts it from the receipts it lists", () => {
  const listed = { receipts: [{ matchId: "old-1" }, { matchId: "old-2" }] };
  const record = withPaidIds(listed, ["new-1"]);
  for (const id of ["old-1", "old-2", "new-1"]) assert.equal(idWasPaid({ receipts: [], paidIds: record }, id), true, id);
  assert.equal(idWasPaid({ receipts: [], paidIds: record }, "never"), false);
});

test("the record is bounded, keeps the newest, and reads back exactly", () => {
  const hashes = Array.from({ length: PAID_ID_CAP + 50 }, (_, index) => paidIdHash(`id-${index}`));
  const kept = readPaidIds(writePaidIds(hashes));
  assert.equal(kept.length, PAID_ID_CAP);
  assert.deepEqual(kept, hashes.slice(-PAID_ID_CAP));
  assert.deepEqual(readPaidIds(writePaidIds([0, 2 ** 32 - 1])), [0, 2 ** 32 - 1]);
  assert.deepEqual(readPaidIds("not valid!"), []);
  assert.deepEqual(readPaidIds("zzzzzzz"), [], "a number past 32 bits holds nothing");
  assert.deepEqual(readPaidIds("1..2"), [], "a damaged record holds nothing");
});

test("the record survives a Dojo Record code and a merge, and garbage is dropped", async () => {
  const career = store();
  career.fileResult(match("carried-1"));
  const state = career.get().state;
  assert.ok(state.paidIds);
  const back = await parseCode(await exportCode(state));
  assert.equal(idWasPaid({ receipts: [], paidIds: back.paidIds }, "carried-1"), true);
  const other = { ...state, paidIds: writePaidIds([paidIdHash("other-device")]) };
  const merged = economy.mergeCareers(state, other);
  for (const id of ["carried-1", "other-device"]) assert.equal(idWasPaid({ receipts: [], paidIds: merged.paidIds }, id), true, id);
  assert.equal(normalizeState({ ...state, paidIds: "@@" }).paidIds, "");
  assert.equal("paidIds" in normalizeState({ ...state, paidIds: undefined }), false);
});

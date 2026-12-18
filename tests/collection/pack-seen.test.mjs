// An interrupted pack reveal waits for you (P2-03): the career already holds the pack (packHistory), and one "seen"
// serial says whether its reveal reached the summary. The strip replays the same ceremony from the record and files
// nothing, so nothing pays twice.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { openedFromPack, packSeenRecord, revealOfOpening, unrevealedPack } from "../../app/collection/pack-seen.ts";

const NOW = Date.parse("2026-12-18T12:00:00Z");
const hoursAgo = (hours) => new Date(NOW - hours * 3600_000).toISOString();
const booster = (serial, at = hoursAgo(1)) => ({ serial, series: "s1", cards: ["a", "b", "c", "d", "e"], foils: [], at });

test("the newest booster pack above the seen serial, opened within 12 hours, is the one waiting", () => {
  const history = [booster(1), booster(2), { ...booster(3), kind: "foil-draw" }];
  assert.equal(unrevealedPack(history, 0, NOW)?.serial, 2);
  assert.equal(unrevealedPack(history, 1, NOW)?.serial, 2);
});

test("nothing waits once that pack is seen, for foil records alone, or for a pack older than 12 hours", () => {
  assert.equal(unrevealedPack([booster(1), booster(2)], 2, NOW), null);
  assert.equal(unrevealedPack([booster(1), booster(2)], 2, NOW), null, "an older unseen pack never comes back");
  assert.equal(unrevealedPack([{ ...booster(4), kind: "foil-order" }], 0, NOW), null);
  assert.equal(unrevealedPack([booster(5, hoursAgo(13))], 0, NOW), null);
  assert.equal(unrevealedPack([booster(6, null)], 0, NOW), null, "a pack with no time is not offered");
  assert.equal(unrevealedPack([], 0, NOW), null);
});

test("the seen record keeps a serial and reads a bad value as 0", () => {
  const data = new Map();
  const store = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) };
  assert.equal(packSeenRecord.read(store), 0);
  packSeenRecord.write(7, store);
  assert.equal(packSeenRecord.read(store), 7);
  store.setItem(packSeenRecord.key, "nonsense");
  assert.equal(packSeenRecord.read(store), 0);
  store.setItem(packSeenRecord.key, "-3");
  assert.equal(packSeenRecord.read(store), 0);
});

test("the strip's ceremony is the original reveal: the same cards, foils, order and series, from the record", () => {
  let state = economy.newCareer({ profileId: "pack-seen", createdAt: "2026-12-11T09:00:00Z", rngSeed: 41 });
  state = economy.settle({ ...state, merit: 100000, wallet: { ...state.wallet, "booster-ticket": 2 } }).state;
  const series = economy.seriesStatus(state).find((entry) => entry.unlocked).id;
  const claimedBefore = state.claimedSeries ?? [];
  const opened = economy.openBooster(state, series, hoursAgo(1));
  const original = revealOfOpening(opened.state, series, opened.cards, opened.foils, claimedBefore);
  const record = opened.state.packHistory.at(-1);
  assert.equal(unrevealedPack(opened.state.packHistory, 0, NOW), record);
  const replay = openedFromPack(opened.state, record);
  assert.deepEqual(replay.keys, original.keys);
  assert.deepEqual(replay.foils, original.foils);
  assert.equal(replay.serial, original.serial);
  assert.equal(replay.seriesId, original.seriesId);
  assert.deepEqual(replay.plan.order, original.plan.order);
});

test("the Pack Counter wires the strip, the seen marker and Back, and shows five recent cards", () => {
  const read = (file) => readFileSync(new URL(`../../app/collection/${file}`, import.meta.url), "utf8");
  assert.match(read("pack-ceremony.tsx"), /useBackCloses\("pack-ceremony", true, onDone\)/);
  assert.match(read("pack-ceremony.tsx"), /onSeen\?\.\(\)/);
  assert.match(read("pack-counter.tsx"), /<LastPackStrip /);
  assert.match(read("collection-shelf.tsx"), /const RECENT_CARDS = 5;/);
});

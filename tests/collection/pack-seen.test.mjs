// An interrupted pack reveal waits for you (P2-03): the career already holds the pack (packHistory), and one "seen"
// serial says whether its reveal reached the summary. The strip replays the same ceremony from the record and files
// nothing, so nothing pays twice.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { noteOpening, noteSeen, openedFromPack, packSeenRecord, revealOfOpening, seenSerial, unrevealedPack } from "../../app/collection/pack-seen.ts";
import { movesWithPlayer } from "../../app/platform/save-manifest.ts";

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

test("the seen record keeps a career's id with its serial and reads a bad value as none", () => {
  const data = new Map();
  const store = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) };
  assert.equal(packSeenRecord.read(store), null);
  packSeenRecord.write({ profileId: "career-a", serial: 7 }, store);
  assert.deepEqual(packSeenRecord.read(store), { profileId: "career-a", serial: 7 });
  for (const junk of ["nonsense", "7", JSON.stringify({ profileId: "career-a", serial: -3 }), JSON.stringify({ serial: 7 }), JSON.stringify({ profileId: "", serial: 7 })]) {
    store.setItem(packSeenRecord.key, junk);
    assert.equal(packSeenRecord.read(store), null, junk);
  }
});

const memoryStore = () => {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) };
};
const waitingFor = (profileId, history, store) => unrevealedPack(history, seenSerial(packSeenRecord.read(store), profileId), NOW);

test("the seen record belongs to the player: it moves with the account slot", () => {
  assert.equal(movesWithPlayer("paper-fu-pack-seen-v1"), true);
});

test("after an account switch, another career's seen serial neither hides this career's unseen pack nor offers a seen one", () => {
  const store = memoryStore();
  noteSeen("career-a", 30, store);
  assert.equal(waitingFor("career-b", [booster(20)], store), null, "B's pack 20, opened elsewhere, may have been seen there: not offered");
  noteOpening("career-b", 5, store);
  assert.equal(waitingFor("career-b", [booster(4), booster(5)], store)?.serial, 5, "B's pack opened here and left mid-reveal waits, though A had seen up to 30");
  noteSeen("career-b", 5, store);
  assert.equal(waitingFor("career-b", [booster(5)], store), null, "and stops waiting once seen");
});

test("a second device offers no pack opened on the first, and still offers its own interrupted reveal", () => {
  const store = memoryStore();
  assert.equal(waitingFor("career-a", [booster(19), booster(20)], store), null, "no record here: pack 20 was opened (and maybe seen) on the other device");
  noteOpening("career-a", 21, store);
  assert.equal(waitingFor("career-a", [booster(20), booster(21)], store)?.serial, 21, "the pack opened here waits");
  noteOpening("career-a", 22, store);
  assert.deepEqual(packSeenRecord.read(store), { profileId: "career-a", serial: 20 }, "a second opening keeps what was seen");
  noteSeen("career-a", 21, store);
  noteSeen("career-a", 19, store);
  assert.deepEqual(packSeenRecord.read(store), { profileId: "career-a", serial: 21 }, "seen never goes backward");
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
  assert.match(read("career-pack-opening.tsx"), /noteOpening\(after\.profileId, after\.packSerial\)/, "every career opening starts the seen record");
  assert.match(read("career-pack-ceremony.tsx"), /noteSeen\(state\.profileId, opened\.serial\)/, "every career ceremony that reaches its summary marks the pack seen (the first pack too)");
  assert.match(read("pack-counter.tsx"), /const closeCeremony = \(\) => \{ close\(\); setSeen\(packSeenRecord\.read\(\)\); \};[\s\S]*onDone=\{closeCeremony\}/, "closing the ceremony reads the seen record again, so a Back mid-reveal finds the pack waiting");
  assert.match(read("collection-shelf.tsx"), /const RECENT_CARDS = 5;/);
});

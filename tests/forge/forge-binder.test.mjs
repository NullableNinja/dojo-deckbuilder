// The Card Forge binder, store v3 (app/forge/forge-binder.ts): the old 24-design store migrates with stable uids, saves go
// over or copy, the Forge Five fills only the slots a player has opened, removals undo exactly, and a binder survives
// export and import. Everything here is pure: storage is a plain object.
import test from "node:test";
import assert from "node:assert/strict";
import { blankDesign, cleanDesign, costOf, FORGE_MENU } from "../../app/forge/card-forge.ts";
import { activeFive, arrangeBinder, BINDER_KEY, BINDER_V1_KEY, designKey, emptyBinder, entrySpec, exportBinder, FIVE_MAX, importBinder, importMessage, migrateV1, moveFive, newUid, parseBinder, readBinderFrom, removeDesign, restoreDesign, saveDesign, serialLabel, swapFive, toggleFive, uidFromLegacyId, withBinderV3, writeBinderTo } from "../../app/forge/forge-binder.ts";
/** Cost from the Forge; plays and wins from a pretend ledger, by name, for the "Most played" and "Most wins" sorts. */
const RECORD = { Brace: { plays: 9, wins: 2 }, Zap: { plays: 3, wins: 3 }, Breathe: { plays: 9, wins: 1 } };
const MEASURES = { cost: (entry) => costOf(entry.design), played: (entry) => RECORD[entry.design.name]?.plays ?? 0, wins: (entry) => RECORD[entry.design.name]?.wins ?? 0 };
import { customCardProblems } from "../../engine/custom-cards.mjs";

const NOW = "2026-12-06T10:00:00.000Z";
/** A seeded generator (Park–Miller), so every uid in these tests is the same each run. */
const seeded = (seed = 1) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const design = (name, patch = {}) => cleanDesign({ ...blankDesign(), name, ...patch });
const memory = (entries = {}) => { const map = new Map(Object.entries(entries)); return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), map }; };
const PREFIX = "paper-fu:";
/** A binder holding these designs, saved one after another (the last saved is first). */
function binderOf(names, random = seeded()) {
  return names.reduce((binder, name) => saveDesign(binder, design(name), { now: NOW, random }).binder, emptyBinder());
}

test("v1 → v3: every design gets a stable uid from its old ID, identical designs merge, serials count from the oldest", () => {
  const v1 = [
    { id: "forge-1733400000000", savedAt: "2026-12-05T10:00:00Z", design: design("Newest") },
    { id: "forge-1733300000000", savedAt: "2026-12-04T10:00:00Z", design: design("Twice") },
    { id: "forge-1733200000000", savedAt: "2026-12-03T10:00:00Z", design: design("Twice") },
    { id: "forge-1733100000000", savedAt: "2026-12-02T10:00:00Z", design: design("Oldest", { kind: "Kata" }) },
  ];
  const binder = migrateV1(v1);
  assert.deepEqual(binder.designs.map((entry) => entry.design.name), ["Newest", "Twice", "Oldest"], "newest first, the twin merged");
  assert.deepEqual(binder.designs.map((entry) => entry.serial), [3, 2, 1], "No. 0001 is the oldest");
  assert.equal(binder.nextSerial, 4);
  assert.equal(binder.designs[1].uid, uidFromLegacyId("forge-1733200000000"), "a merged twin keeps the older design's uid");
  assert.deepEqual(migrateV1(v1), binder, "the same old binder always migrates the same way");
  for (const entry of binder.designs) assert.match(entry.uid, /^[A-Z0-9]{8}$/);
  assert.deepEqual(binder.five, []);
  assert.equal(binder.fiveOn, true);
  assert.equal(serialLabel(7), "No. 0007");
});

test("the device reads v3 first, then migrates v1 without touching it, and never throws", () => {
  const v1 = JSON.stringify([{ id: "forge-1733100000000", savedAt: "2026-12-02T10:00:00Z", design: design("Old") }]);
  const old = memory({ [PREFIX + BINDER_V1_KEY]: v1 });
  assert.equal(readBinderFrom(old).designs[0].design.name, "Old");
  assert.equal(old.map.get(PREFIX + BINDER_V1_KEY), v1, "the v1 record stays for a rollback");
  assert.equal(old.map.has(PREFIX + BINDER_KEY), false, "reading writes nothing");
  const both = memory({ [PREFIX + BINDER_V1_KEY]: v1, [PREFIX + BINDER_KEY]: JSON.stringify(binderOf(["New"])) });
  assert.equal(readBinderFrom(both).designs[0].design.name, "New", "v3 wins once it exists");
  assert.deepEqual(readBinderFrom(memory({ [PREFIX + BINDER_KEY]: "{broken" })), emptyBinder());
  assert.deepEqual(readBinderFrom(null), emptyBinder());
  const store = memory();
  assert.equal(writeBinderTo(store, binderOf(["Kept"])).ok, true);
  assert.equal(readBinderFrom(store).designs[0].design.name, "Kept");
  assert.equal(writeBinderTo({ getItem: () => null, setItem: () => { throw new Error("full"); } }, binderOf(["X"])).ok, false, "a full browser says so");
  assert.equal(parseBinder(JSON.stringify({ v: 2, designs: [] })), null);
});

test("an older profile bundle carrying only the v1 binder loads as v3", () => {
  const v1 = JSON.stringify([{ id: "forge-1733100000000", savedAt: "2026-12-02T10:00:00Z", design: design("Bundled") }]);
  const keys = withBinderV3({ [BINDER_V1_KEY]: v1, other: "x" });
  assert.equal(parseBinder(keys[BINDER_KEY]).designs[0].design.name, "Bundled");
  assert.equal(keys[BINDER_V1_KEY], v1);
  const current = { [BINDER_KEY]: JSON.stringify(binderOf(["Now"])) };
  assert.equal(withBinderV3(current), current, "a v3 bundle is left as it is");
});

test("saving goes over the open design (same uid and serial) unless saved as a copy", () => {
  const random = seeded(3);
  const first = saveDesign(emptyBinder(), design("Stapler Parry"), { now: NOW, random });
  assert.equal(first.created, true);
  assert.equal(first.entry.serial, 1);
  const over = saveDesign(first.binder, design("Stapler Parry II"), { openUid: first.entry.uid, now: "2026-12-07T00:00:00Z", random });
  assert.equal(over.created, false);
  assert.equal(over.binder.designs.length, 1);
  assert.equal(over.entry.uid, first.entry.uid, "the uid never changes on a rename");
  assert.equal(over.entry.serial, 1);
  assert.equal(over.entry.createdAt, NOW);
  const copy = saveDesign(over.binder, design("Stapler Parry II"), { openUid: first.entry.uid, asCopy: true, now: NOW, random });
  assert.equal(copy.created, true);
  assert.notEqual(copy.entry.uid, first.entry.uid);
  assert.equal(copy.entry.serial, 2);
  assert.equal(entrySpec(copy.entry).catalogId, `FORGE-${copy.entry.uid}`, "the catalog ID is FORGE-<uid>");
  assert.deepEqual(customCardProblems(FORGE_MENU, entrySpec(copy.entry)), [], "the engine accepts the uid as an ID");
  const many = binderOf(Array.from({ length: 60 }, (_, index) => `Card ${index}`));
  assert.equal(many.designs.length, 60, "there is no limit: nothing is dropped");
});

test("the Forge Five fills only the open slots: a full set answers full, swaps, reorders and caps at five", () => {
  const binder = binderOf(["A", "B", "C", "D", "E", "F", "G"]);
  const uid = (name) => binder.designs.find((entry) => entry.design.name === name).uid;
  const one = toggleFive(binder, uid("A"), 1);
  assert.equal(one.result, "added");
  assert.deepEqual(one.binder.five, [uid("A")]);
  const full = toggleFive(one.binder, uid("B"), 1);
  assert.equal(full.result, "full", "one slot open: a second star needs a swap");
  assert.equal(full.binder, one.binder);
  const swapped = swapFive(one.binder, uid("A"), uid("B"));
  assert.deepEqual(swapped.five, [uid("B")]);
  let five = binder;
  for (const name of ["A", "B", "C", "D", "E", "F"]) five = toggleFive(five, uid(name), FIVE_MAX).binder;
  assert.deepEqual(five.five, ["A", "B", "C", "D", "E"].map(uid), "never more than five");
  assert.equal(toggleFive(five, uid("F"), 9).result, "full", "however many slots the track names");
  const moved = moveFive(five, uid("C"), -1);
  assert.deepEqual(moved.five, ["A", "C", "B", "D", "E"].map(uid));
  assert.equal(moveFive(moved, uid("A"), -1), moved, "the first slot cannot move earlier");
  assert.deepEqual(activeFive(five, 2), ["A", "B"].map(uid), "only the open slots play");
  assert.equal(toggleFive(five, uid("C"), 5).result, "removed");
});

test("Remove then Undo puts a design back where it was, Forge Five slot and all", () => {
  let binder = binderOf(["A", "B", "C"]);
  const uid = (name) => binder.designs.find((entry) => entry.design.name === name).uid;
  binder = toggleFive(toggleFive(binder, uid("C"), 5).binder, uid("B"), 5).binder;
  const { binder: without, removal } = removeDesign(binder, uid("B"));
  assert.equal(without.designs.length, 2);
  assert.deepEqual(without.five, [uid("C")]);
  assert.deepEqual(restoreDesign(without, removal), binder, "Undo gives back the same binder");
  assert.equal(restoreDesign(binder, removal), binder, "a design already back is not added twice");
  assert.equal(removeDesign(binder, "NOPE0000").removal, null);
});

test("with one slot open, Undo, Import and the Forge Five filter never show or play more stars than the open slots", () => {
  let binder = binderOf(["A", "B", "C"]);
  const uid = (name) => binder.designs.find((entry) => entry.design.name === name).uid;
  binder = toggleFive(binder, uid("A"), 1).binder;
  const { binder: without, removal } = removeDesign(binder, uid("A"));
  const refilled = toggleFive(without, uid("B"), 1).binder;
  const undone = restoreDesign(refilled, removal, 1);
  assert.ok(undone.designs.some((entry) => entry.uid === uid("A")), "the design comes back");
  assert.deepEqual(undone.five, [uid("B")], "Undo does not push the card now in the slot out of play");
  assert.deepEqual(restoreDesign(without, removal, 1).five, [uid("A")], "with the slot free it takes it back");
  const hidden = { ...binder, five: [uid("A"), uid("B"), uid("C")] };
  assert.deepEqual(arrangeBinder(hidden, "five", "newest", MEASURES, 1).map((entry) => entry.uid), [uid("A")], "the filter shows the cards that play");
  let full = binderOf(["P", "Q", "R"], seeded(11));
  for (const entry of full.designs) full = toggleFive(full, entry.uid, 5).binder;
  const imported = importBinder(emptyBinder(), JSON.stringify(exportBinder(full, NOW)), { now: NOW, random: seeded(12), slots: 1 });
  assert.equal(imported.binder.five.length, 1, "a file's Forge Five fills only the open slots");
});

test("organising: filter by kind or Forge Five, sort by newest, name, Focus cost, most played or most wins", () => {
  let binder = emptyBinder();
  const random = seeded(9);
  for (const [name, kind, at] of [["Brace", "Defense", "2026-12-01"], ["Zap", "Attack", "2026-12-03"], ["Breathe", "Kata", "2026-12-02"]]) binder = saveDesign(binder, design(name, { kind }), { now: `${at}T00:00:00Z`, random }).binder;
  assert.deepEqual(arrangeBinder(binder, "all", "newest", MEASURES).map((entry) => entry.design.name), ["Zap", "Breathe", "Brace"]);
  assert.deepEqual(arrangeBinder(binder, "all", "name", MEASURES).map((entry) => entry.design.name), ["Brace", "Breathe", "Zap"]);
  const byCost = arrangeBinder(binder, "all", "cost", MEASURES).map((entry) => costOf(entry.design));
  assert.deepEqual(byCost, [...byCost].sort((a, b) => a - b));
  assert.deepEqual(arrangeBinder(binder, "all", "played", MEASURES).map((entry) => entry.design.name), ["Breathe", "Brace", "Zap"], "most played first, ties newest first");
  assert.deepEqual(arrangeBinder(binder, "all", "wins", MEASURES).map((entry) => entry.design.name), ["Zap", "Brace", "Breathe"]);
  assert.deepEqual(arrangeBinder(binder, "Kata", "newest", MEASURES).map((entry) => entry.design.name), ["Breathe"]);
  const starred = toggleFive(binder, binder.designs[2].uid, 5).binder;
  assert.deepEqual(arrangeBinder(starred, "five", "newest", MEASURES).map((entry) => entry.uid), [binder.designs[2].uid]);
});

test("export then import into an empty binder gives back the same binder, without pictures", () => {
  let binder = binderOf(["A", "B", "C"], seeded(5));
  binder = toggleFive(binder, binder.designs[1].uid, 5).binder;
  binder = { ...binder, designs: binder.designs.map((entry, index) => index ? entry : { ...entry, design: { ...entry.design, picture: `idb:${entry.uid}` } }) };
  const file = exportBinder(binder, NOW);
  assert.equal(file.format, "paper-fu-forge-binder");
  assert.ok(file.designs.every((entry) => entry.design.picture === null), "pictures stay on the device");
  assert.ok(file.designs.every((entry) => !("serial" in entry)));
  const back = importBinder(emptyBinder(), JSON.stringify(file), { now: NOW, random: seeded(6) });
  assert.equal(back.imported, 3);
  assert.deepEqual(back.binder.designs.map((entry) => [entry.uid, entry.serial, designKey(entry.design, false)]), binder.designs.map((entry) => [entry.uid, entry.serial, designKey(entry.design, false)]));
  assert.deepEqual(back.binder.five, binder.five);
  assert.ok(back.binder.designs.every((entry) => entry.origin === "import"));
});

test("import skips designs already in the binder, renames a uid that is taken, and refuses what this Forge doesn't know", () => {
  const binder = binderOf(["A", "B"], seeded(7));
  const file = exportBinder(binder, NOW);
  const twin = importBinder(binder, JSON.stringify(file), { now: NOW, random: seeded(8) });
  assert.equal(twin.imported, 0);
  assert.equal(twin.duplicates, 2);
  const taken = { ...file, designs: [{ ...file.designs[0], design: design("Brand new") }] };
  const renamed = importBinder(binder, JSON.stringify(taken), { now: NOW, random: seeded(8) });
  assert.equal(renamed.imported, 1);
  assert.notEqual(renamed.binder.designs[0].uid, file.designs[0].uid, "a colliding uid gets a new one");
  assert.equal(new Set(renamed.binder.designs.map((entry) => entry.uid)).size, 3);
  assert.equal(renamed.binder.designs[0].serial, binder.nextSerial);
  const strange = { ...file, designs: [{ uid: "ZZZZZZZZ", design: { ...design("Odd"), effects: [{ id: "time-travel", amount: 1 }] } }, { uid: "YYYYYYYY", design: { ...design("Weird"), kind: "Ritual" } }] };
  const refused = importBinder(emptyBinder(), JSON.stringify(strange), { now: NOW, random: seeded(8) });
  assert.equal(refused.unknown, 2);
  assert.equal(importMessage({ imported: 5, duplicates: 0, unknown: 2 }), "Imported 5; skipped 2 made with effects this version doesn't know.");
  assert.equal(importMessage({ imported: 1, duplicates: 2, unknown: 0 }), "Imported 1; skipped 2 already in your binder.");
});

test("a file that is not a binder is refused with a plain message", () => {
  const empty = emptyBinder();
  assert.throws(() => importBinder(empty, "not json", { now: NOW, random: seeded() }), /That file is not a Forge binder\./);
  assert.throws(() => importBinder(empty, JSON.stringify({ format: "paper-fu-profile" }), { now: NOW, random: seeded() }), /That file is not a Forge binder\./);
  assert.throws(() => importBinder(empty, "x".repeat(2_000_001), { now: NOW, random: seeded() }), /too large/);
});

test("1,000 designs fit in under 1.5 MB of text", () => {
  const binder = binderOf(Array.from({ length: 1000 }, (_, index) => `Unpaid Overtime Uppercut ${index}`), seeded(11));
  const bytes = JSON.stringify(binder).length;
  assert.ok(bytes < 1_500_000, `${bytes} bytes`);
  assert.equal(new Set(binder.designs.map((entry) => entry.uid)).size, 1000, "every uid is different");
  assert.equal(newUid(seeded(2), []).length, 8);
});

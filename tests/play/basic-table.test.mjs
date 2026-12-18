// A new player's Quick Duels deal the basic table (content/fundamentals.json newcomerTable) until they pass the first
// Fundamentals exam, at Clearance Level 2 or lower; a player who chose their own rules, or any other launch, keeps the table.
import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_SETTINGS } from "../../app/play/play-setup-settings.ts";
import { basicTableApplies, basicTableLaunch, fullTableNote, fullTableNoteRecord, newcomerQualifies, NEWCOMER_TABLE, withBasicTable } from "../../app/play/basic-table.ts";

const fresh = { examsPassed: 0, clearanceLevel: 1 };
const applies = (overrides = {}) => basicTableApplies({ mode: "quick-duel", settings: DEFAULT_SETTINGS, progress: fresh, ...overrides });

test("a new player's Quick Duel with the standard settings deals the basic table", () => {
  assert.equal(applies(), true);
  assert.deepEqual(basicTableLaunch("quick-duel", DEFAULT_SETTINGS, fresh), { basicTable: true, difficulty: NEWCOMER_TABLE.difficulty });
  assert.equal(NEWCOMER_TABLE.difficulty, "student");
  assert.deepEqual(basicTableLaunch("quick-duel", { ...DEFAULT_SETTINGS, difficulty: "master" }, fresh), { basicTable: true, difficulty: "master" }, "a difficulty the player picked is kept");
});

test("the basic table ends with the first exam, past Level 2, and for every other launch", () => {
  assert.equal(applies({ progress: { examsPassed: 1, clearanceLevel: 1 } }), false);
  assert.equal(applies({ progress: { examsPassed: 0, clearanceLevel: 3 } }), false);
  assert.equal(applies({ mode: "tag-team" }), false);
  assert.equal(applies({ mode: "dojo-drama" }), false);
  assert.equal(applies({ settings: { ...DEFAULT_SETTINGS, tempo: false } }), false);
  assert.equal(applies({ settings: { ...DEFAULT_SETTINGS, houseRuleIds: ["durability"] } }), false);
  assert.equal(applies({ settings: { ...DEFAULT_SETTINGS, basicTable: false } }), false);
  assert.deepEqual(basicTableLaunch("quick-duel", DEFAULT_SETTINGS, { examsPassed: 1, clearanceLevel: 1 }), {});
  assert.equal(newcomerQualifies({ examsPassed: 0, clearanceLevel: 2 }), true);
  assert.equal(newcomerQualifies({ examsPassed: 0, clearanceLevel: 14 }), false);
});

test("withBasicTable switches off scenes, Tempo and Combos and keeps the rest of the table", () => {
  const table = { printing: "combat-v3", tempo: true, locations: true, balancedMarket: true, houseRules: [], forgeFive: ["X"], upgrades: { a: 1 } };
  assert.deepEqual(withBasicTable(table, { fighterId: "a", opponentId: "b", basicTable: true }), { ...table, tempo: false, locations: false, learnedCombos: "off" });
  assert.equal(withBasicTable(table, { fighterId: "a", opponentId: "b" }), table);
  assert.equal(withBasicTable(table, "resume"), table);
  assert.equal(withBasicTable(table, { fighterId: "a", opponentId: "b", basicTable: true, event: { kind: "daily" } }), table);
});

test("the full-table note shows once, on the first full-table Quick Duel after a basic one, and never to a veteran", () => {
  assert.deepEqual(fullTableNote("none", { basicOn: true, mode: "quick-duel" }), { note: false, next: "basic" });
  assert.deepEqual(fullTableNote("basic", { basicOn: true, mode: "quick-duel" }), { note: false, next: "basic" });
  assert.deepEqual(fullTableNote("basic", { basicOn: false, mode: "tag-team" }), { note: false, next: "basic" });
  assert.deepEqual(fullTableNote("basic", { basicOn: false, mode: "quick-duel" }), { note: true, next: "shown" });
  assert.deepEqual(fullTableNote("shown", { basicOn: false, mode: "quick-duel" }), { note: false, next: "shown" });
  assert.deepEqual(fullTableNote("none", { basicOn: false, mode: "quick-duel" }), { note: false, next: "none" });
  const store = new Map();
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  assert.equal(fullTableNoteRecord.read(storage), "none");
  fullTableNoteRecord.write("basic", storage);
  assert.equal(fullTableNoteRecord.read(storage), "basic");
  storage.setItem(fullTableNoteRecord.key, "nonsense");
  assert.equal(fullTableNoteRecord.read(storage), "none");
});

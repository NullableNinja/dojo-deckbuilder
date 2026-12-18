// The outside UX review fixes that carry logic (docs/platform-plan.md, section 6): a match kept on the mat ("Leave the
// mat" asks first and keeps it by default), Home leading with that match, and one theme record with the pre-Dec-3
// record moved over once.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { duelSaveToResume, savedMatchFrom } from "../../app/mat/saved-match.ts";
import { homeHero } from "../../app/home/home-hero.ts";
import { LEGACY_THEME_STORAGE_KEY, THEME_STORAGE_KEY, migrateThemeChoice, saveThemeChoice } from "../../app/platform/theme-choice.ts";
import { tableMatSource } from "../helpers/mat-source.mjs";

const REVISION = "v-test";
/** A kept match as the mat writes it now: a Second Printing table, stamped. */
const saved = (setup = {}, decisions = [{ type: "pass" }, { type: "pass" }]) => JSON.stringify({ format: 1, setup: { mode: "quick-duel", seed: 1, fighters: ["F1", "F2"], humanSeats: [0], rulesVersion: REVISION, edition: "second-printing", table: { printing: "combat-v3" }, ...setup }, decisions });

test("a kept match reads back with its fighters, its name and the moves filed", () => {
  assert.deepEqual(savedMatchFrom(saved(), REVISION), { fighterId: "F1", opponentId: "F2", label: "Quick Duel", moves: 2, fighterName: null, opponentName: null });
  assert.equal(savedMatchFrom(saved({ event: { kind: "daily", day: 3 } }), REVISION).label, "Daily Bout");
  assert.equal(savedMatchFrom(saved({ mode: "tag-team" }), REVISION).label, "Tag Team");
  assert.equal(savedMatchFrom(saved({ fighters: ["F1"] }), REVISION).opponentId, null);
});

test("Home never offers a match the mat would not resume", () => {
  assert.equal(savedMatchFrom(null, REVISION), null);
  assert.equal(savedMatchFrom("{not json", REVISION), null);
  assert.equal(savedMatchFrom(saved({ rulesVersion: "older" }), REVISION), null, "another rules revision is discarded by the mat");
  assert.equal(savedMatchFrom(JSON.stringify({ format: 2, setup: {} }), REVISION), null);
  assert.equal(savedMatchFrom(saved({ fighters: [] }), REVISION), null);
  const handedToAuto = JSON.stringify({ ...JSON.parse(saved()), unattended: true });
  assert.equal(savedMatchFrom(handedToAuto, REVISION), null, "a match handed to Auto is finished and filed by Auto, not resumed");
});

test("Home never offers to resume a retired (First Printing) match; Play still opens the mat, which shows the notice with Remove", () => {
  const stamped = saved({ edition: "first-printing", table: {} });
  const unstamped = saved({ edition: undefined, table: {} });
  for (const [name, raw] of Object.entries({ stamped, unstamped })) {
    assert.equal(savedMatchFrom(raw, REVISION), null, `${name}: no "Your match is waiting"`);
    assert.equal(duelSaveToResume(raw), true, `${name}: Play opens the mat on it, so the player can take it out`);
  }
  assert.ok(savedMatchFrom(saved(), REVISION), "a Second Printing match is still offered");
  const mat = tableMatSource();
  assert.match(mat, /if \(isRetiredSave\(saved\)\) return \{ session: null, notice: \{ kind: "retired", kept: true \} \}/, "the mat shows a kept retired match's notice");
});

test("Play never opens the mat on a record that is not a mat save (the M11 smoke's veteran fixture crashed #play)", () => {
  assert.equal(duelSaveToResume(saved()), true, "a kept match is resumed");
  // tests/fixtures/veteran-device.mjs fills ddb-engine-duel with a record of the right size but no setup: the mat read
  // saved.setup.rulesVersion and the whole page went blank.
  assert.equal(duelSaveToResume(JSON.stringify({ record: "ddb-engine-duel", entries: ["x"] })), false);
  assert.equal(duelSaveToResume(JSON.stringify({ format: 1 })), false);
  assert.equal(duelSaveToResume(JSON.stringify({ format: 1, setup: null })), false);
  assert.equal(duelSaveToResume("null"), false);
  const mat = tableMatSource();
  assert.match(mat, /const raw = readSaved\(rawSave\);[\s\S]{0,200}if \(!raw\?\.setup\) return rawSave \? \{ session: null, notice: \{ kind: "unreadable", kept: true \} \} : \{ session: null \};\s*const saved = restoreCampaignReelRevision\(raw, options\.rulesVersion\);/, "the mat's own resume checks for a setup before handling a legacy reel save, and says so when there is none");
  assert.match(mat, /if \(saved\.setup\.rulesVersion !== options\.rulesVersion\) return \{ session: null, notice: \{ kind: "unreadable", kept: true \} \};/, "the mat rejects a save with a rules revision it cannot play, and says so");
});

const ROSTER = ["F1", "F2", "F3"];
const NO_STORY = { active: null, actsFiled: [], awaitingChapter: null, finale: "none" };

test("a kept match leads Home, ahead of a Story Mode run", () => {
  const match = savedMatchFrom(saved(), REVISION);
  const story = { ...NO_STORY, active: { act: "II", page: "F3", fighterId: "F3", hp: 9, maxHp: 20 } };
  assert.deepEqual(homeHero(story, {}, ROSTER, match), { kind: "match", match, faceOff: { fighterId: "F1", opponentId: "F2" } });
  assert.equal(homeHero(story, {}, ROSTER, null).kind, "story", "without a kept match nothing changes");
});

test("a kept match with fighters Home has no stage art for falls back to the player's own fighter, alone", () => {
  const match = savedMatchFrom(saved({ fighters: ["FORGED-1", "BOSS-9"] }), REVISION);
  assert.deepEqual(homeHero(NO_STORY, {}, ROSTER, match).faceOff, { fighterId: "F1", opponentId: null });
});

const memory = (entries = {}) => {
  const data = new Map(Object.entries(entries));
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
};

test("one theme record: the pre-Dec-3 bare record moves over once and is removed", () => {
  const store = memory({ [LEGACY_THEME_STORAGE_KEY]: "dark" });
  assert.equal(migrateThemeChoice(store), "dark");
  assert.equal(store.getItem(THEME_STORAGE_KEY), "dark");
  assert.equal(store.getItem(LEGACY_THEME_STORAGE_KEY), null);
  assert.equal(migrateThemeChoice(store), "dark", "a second read finds the same choice");
});

test("a choice already under the prefix wins over the bare record, which is still removed", () => {
  const store = memory({ [THEME_STORAGE_KEY]: "light", [LEGACY_THEME_STORAGE_KEY]: "dark" });
  assert.equal(migrateThemeChoice(store), "light");
  assert.equal(store.getItem(LEGACY_THEME_STORAGE_KEY), null);
});

test("no record (or a broken one) follows the device, and choosing the device is stored as a choice (decision 307)", () => {
  assert.equal(migrateThemeChoice(memory()), "system");
  assert.equal(migrateThemeChoice(memory({ [LEGACY_THEME_STORAGE_KEY]: "sepia" })), "system");
  const store = memory();
  saveThemeChoice("dark", store);
  assert.equal(store.getItem(THEME_STORAGE_KEY), "dark");
  saveThemeChoice("system", store);
  assert.equal(store.getItem(THEME_STORAGE_KEY), "system", "stored, so it syncs: a sync never removes a record");
  assert.equal(migrateThemeChoice(store), "system");
  const blocked = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } };
  assert.equal(migrateThemeChoice(blocked), "system");
  assert.doesNotThrow(() => saveThemeChoice("light", blocked));
});

test("the shell writes the theme only when the player chooses one", () => {
  const app = readFileSync(new URL("../../app/shell/companion-app.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(app, /setItem\(THEME_STORAGE_KEY/, "painting the theme must not freeze the device's theme as a choice");
  assert.match(app, /saveThemeChoice\(choice\)/);
});

test("the mat asks before leaving (the auto-battle Leave sheet), and the fight log is never opened by the mat itself", () => {
  const table = tableMatSource();
  assert.match(table, /<LeaveMatSheet open=\{leaveOpen\}/);
  assert.doesNotMatch(table, /onClick=\{onExit\}>Leave the mat/, "Leave the mat goes through the sheet");
  const opens = [...table.matchAll(/setLogOpen\(true\)/g)].length;
  assert.equal(opens, 2, "only the menu's Fight log buttons open the log");
});

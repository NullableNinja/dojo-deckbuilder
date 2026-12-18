// The edition policy (app/play/edition-policy.ts, content/edition-policy.json): new matches deal one printing (cut-over M12):
// every activity deals the Second Printing, there is no printing pick and no Clearance Level unlock for the retired First
// Printing; the Card Library has one set of cards, a bare #cards/<id> included; saves replay in their stamped printing.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ACTIVITIES, EDITION_POLICY, defaultMatchEdition, editionFor, editionForMode, withSwitch } from "../../app/play/edition-policy.ts";
import { withEdition } from "../../app/play/editions.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { parseRoute, serializeRoute } from "../../app/shell/routing.ts";
import { MATCH_EVENTS } from "../../app/result/match-events.ts";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const OFF = withSwitch(false);
const ON = withSwitch(true);
const newcomer = { pick: null, firstPrintingCleared: false };
const veteranPicksFirst = { pick: "first-printing", firstPrintingCleared: true };
const newcomerPicksFirst = { pick: "first-printing", firstPrintingCleared: false };

test("one printing: the switch is on, the policy names the main printing, and no activity keeps the First Printing", () => {
  assert.equal(EDITION_POLICY.secondPrintingPlayable, true);
  assert.equal("secondPrintingPreview" in EDITION_POLICY, false, "the preview pick is retired");
  assert.equal("libraryEdition" in EDITION_POLICY, false, "the Library has one set of cards: nothing to choose");
  assert.equal(EDITION_POLICY.mainEdition, "second-printing");
  assert.deepEqual(EDITION_POLICY.secondPrintingModes, ["quick-duel", "dojo-drama", "tag-team", "standard-clash"]);
  for (const activity of ACTIVITIES) {
    assert.ok(["player", "main"].includes(EDITION_POLICY.activities[activity].rule), `${activity} has no First Printing rule`);
    assert.equal(EDITION_POLICY.activities[activity].waitsFor, undefined, `${activity} waits for nothing`);
  }
  for (const mode of EDITION_POLICY.secondPrintingModes) assert.equal(editionForMode("second-printing", mode), "second-printing", `${mode} runs on the main printing`);
});

test("switch off: every activity deals the First Printing, whatever the player picked", () => {
  const closed = OFF;
  for (const activity of ACTIVITIES) for (const player of [newcomer, veteranPicksFirst, { pick: "second-printing", firstPrintingCleared: true }]) {
    assert.equal(editionFor(activity, player, closed), "first-printing", activity);
  }
  assert.equal(defaultMatchEdition(closed), "first-printing");
});

test("switch on: each activity follows its written rule", () => {
  const expected = {
    play: "second-printing", friend: "second-printing", personnel: "second-printing", story: "second-printing", "story-mode": "second-printing", case: "second-printing",
    daily: "second-printing", incident: "second-printing", orientation: "second-printing", exam: "second-printing",
    weekly: "second-printing", kata: "second-printing", "field-test": "second-printing", contract: "second-printing", forge: "second-printing", saga: "second-printing",
  };
  assert.deepEqual([...ACTIVITIES].sort(), Object.keys(expected).sort(), "every activity has an expected printing");
  for (const [activity, edition] of Object.entries(expected)) assert.equal(editionFor(activity, newcomer, ON), edition, activity);
  assert.equal(defaultMatchEdition(ON), "second-printing");
});

test("there is no printing pick: an older stored pick of the First Printing (at any Clearance Level) is ignored", () => {
  assert.equal(editionFor("play", veteranPicksFirst, ON), "second-printing");
  assert.equal(editionFor("play", newcomerPicksFirst, ON), "second-printing");
  for (const activity of ["daily", "incident", "orientation", "exam", "weekly", "kata", "story", "case", "field-test"]) assert.equal(editionFor(activity, veteranPicksFirst, ON), "second-printing", activity);
  const policy = read("app/play/edition-policy.ts") + read("app/play/editions.ts") + read("app/result/match-printing.ts");
  assert.doesNotMatch(policy, /readEditionPick|useEditionPick|saveEdition|printingLock|printingOpen|playerEdition/, "the pick and its locks are gone");
});

test("a mode the Second Printing engine does not run, the policy does not list, or that still waits, deals the First Printing (the module preview is retired)", () => {
  const unlisted = { ...ON, secondPrintingModes: ["quick-duel", "dojo-drama"] };
  for (const mode of ["tag-team", "standard-clash"]) {
    assert.equal(editionFor("play", newcomer, ON, mode), "second-printing", `${mode} runs (M9)`);
    assert.equal(editionFor("play", newcomer, unlisted, mode), "first-printing", `${mode} unlisted`);
    assert.equal(editionForMode("second-printing", mode, unlisted), "first-printing", mode);
  }
  assert.equal(editionForMode("second-printing", "dojo-war", { ...ON, secondPrintingModes: [...ON.secondPrintingModes, "dojo-war"] }), "first-printing", "listed, but no engine plays it");
  const waiting = { ...ON, secondPrintingWaits: { "dojo-drama": ["a Boss piece that does not run"] } };
  assert.equal(editionFor("case", newcomer, waiting, "dojo-drama"), "first-printing", "Case Files are Boss Fights, and wait for the ladder");
  assert.equal(editionFor("case", newcomer, { ...ON, secondPrintingWaits: { "dojo-drama": [] } }, "dojo-drama"), "second-printing");
  assert.equal(editionFor("play", newcomer, ON, "quick-duel"), "second-printing");
  assert.equal(editionForMode("first-printing", "quick-duel", ON), "first-printing");
});

test("every special match kind maps to a policy activity", () => {
  const byEvent = { daily: "daily", orientation: "orientation", incident: "incident", case: "case", story: "story", "field-test": "field-test", "ladder-grudge": "field-test", "temp-contract": "field-test", weekly: "weekly", contract: "contract", exam: "exam", personnel: "personnel", kata: "kata", forge: "forge", "forge-draft": "forge", "story-mode": "story-mode", saga: "saga", redo: "play", "boss-preview": "play" };
  for (const kind of Object.keys(MATCH_EVENTS)) assert.ok(ACTIVITIES.includes(byEvent[kind]), kind);
});

test("pages ask the policy: no match-starting page names a printing itself", () => {
  const pages = ["app/today/daily-launch.ts", "app/learn/orientation-launch.ts", "app/home/weekly-incident.tsx", "app/ladder/ladder-fighters.ts", "app/today/job-board-page.tsx", "app/today/quarterly-review-panel.tsx", "app/learn/fundamentals-page.tsx", "app/forge/forge-match-launch.ts", "app/career/personnel-page.tsx", "app/play/cases-page.tsx", "app/play/friends-page.tsx", "app/play/play-setup.tsx"];
  for (const page of pages) {
    const source = read(page);
    assert.doesNotMatch(source, /withEdition\([^)]*"(first|second)-printing"\)/, page);
    assert.doesNotMatch(source, /readEdition\(\)|useEdition\(\)/, page);
    assert.match(source, /matchTable|matchEdition|useMatchEdition|editionFor/, `${page} consults the policy`);
  }
});

test("the Card Library has one set of cards; older #cards addresses still parse and land on it", () => {
  const library = read("app/cards/card-library.tsx");
  assert.doesNotMatch(library, /edition|cards\.json/, "the Library page takes no printing and reads no older catalog");
  assert.deepEqual(parseRoute("#cards/first-printing"), { page: "cards", edition: "first-printing" });
  assert.deepEqual(parseRoute("#cards/second-printing/DDB-ATK-CORE-001"), { page: "cards", cardId: "DDB-ATK-CORE-001", edition: "second-printing" });
  assert.deepEqual(parseRoute("#printing"), { page: "cards", edition: "second-printing" }, "the old proofs address lands on the tab");
  for (const route of [{ page: "cards" }, { page: "cards", edition: "first-printing" }, { page: "cards", edition: "second-printing", cardId: "DDB-KAT-CORE-002" }, { page: "cards", cardId: "DDB-ATK-CORE-001" }]) {
    assert.deepEqual(parseRoute(serializeRoute(route)), route);
  }
  assert.equal(serializeRoute({ page: "cards", edition: "first-printing", cardId: "DDB-ATK-CORE-001" }), "#cards/DDB-ATK-CORE-001");
});

test("no Clearance Level clears the retired First Printing for play (cut-over M11)", () => {
  const packs = JSON.parse(read("content/packs.json"));
  const economy = loadEconomy({ packs, stamps: null });
  assert.equal(economy.editionUnlockLevel("first-printing"), null);
  assert.ok(packs.levelTrack.levels.every((entry) => entry.rewards.every((reward) => reward.kind !== "unlock-edition")));
});

test("a saved session replays in the printing it was stamped with, whatever the switch says now", () => {
  const base = { tempo: true, locations: true, balancedMarket: true, houseRules: [] };
  const setup = (edition) => ({ mode: "quick-duel", seed: 77, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], humanSeats: [], rulesVersion: "test", table: withEdition(base, edition), difficulty: "certified" });
  const session = new EngineSession(setup("second-printing"));
  for (let step = 0; step < 30 && session.game.winner === null; step += 1) session.stepBots(50);
  const saved = JSON.parse(JSON.stringify(session.save()));
  assert.equal(saved.setup.edition, "second-printing");
  const restored = EngineSession.restore(saved);
  assert.equal(restored.setup.edition, "second-printing");
  assert.equal(restored.game.constructor.name, session.game.constructor.name);
  assert.deepEqual(restored.game.events, session.game.events, "second-printing replays exactly");
  // A First Printing save is retired (cut-over M12): its stamp keeps it from rebuilding at all (tests/engine/retired-matches.test.mjs).
  assert.equal(EngineSession.restore({ format: 1, setup: { ...setup("first-printing"), edition: "first-printing" }, decisions: [] }), null);
});

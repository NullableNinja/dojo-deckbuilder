// Relaunches built from a save keep the Boss rules (lead review of the Bosses V3 stack, P4): a result reopened after a
// reload, a redo and a Quarterly Review hand-off all start from app/play/launch-from-save.ts, so the rematch they offer
// deals the same rules under the same event id. The engine refuses Boss rules a mode can't play instead of quietly
// dealing a plain duel.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { launchFromSave } from "../../app/play/launch-from-save.ts";
import { finishedResultLaunch } from "../../app/result/result-return.ts";
import { matSetup } from "../../app/mat/mat-session.ts";
import { weeklySetup } from "../../app/today/quarterly-raid.ts";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { data } from "../helpers/seats.mjs";

const BOSS_FIELDS = ["bossProfiles", "bossStages", "encounters", "bossRevision", "bossEncounters", "bossTier", "position"];
const TABLE = { tempo: true, locations: false, balancedMarket: true, houseRules: [] };
const DEFAULTS = { rulesVersion: "test", table: {}, difficulty: "student" };
const saveOf = (setup) => ({ format: 2, setup: { humanSeats: [0], table: TABLE, difficulty: "certified", ...setup }, decisions: [] });
const bossFieldsOf = (setup) => Object.fromEntries(BOSS_FIELDS.filter((field) => setup[field] !== undefined).map((field) => [field, setup[field]]));
/** The setup a rematch deals from a launch: the launch with its save and result-only flag dropped (app/play/play-setup.tsx rematch). */
const rematchSetup = ({ restore: _restore, resultOnly: _resultOnly, ...launch }) => matSetup(launch, DEFAULTS);

const LEAD = "DDB-CHR-CORE-004";
const raid = weeklySetup("2026-W51", LEAD, ["DDB-CHR-CORE-001", LEAD, "DDB-CHR-CORE-007"], "second-printing", true);
const { fighterId: _lead, opponentId: _boss, edition: _edition, ...raidSetup } = raid;
/** A Case File on Bosses V3, every Boss field set. */
const caseFile = {
  mode: "dojo-drama", seed: 4242, fighters: [LEAD], rosters: [[LEAD, "DDB-CHR-CORE-001", "DDB-CHR-CORE-007"]], event: { kind: "case", id: "case-1" },
  bossProfiles: ["boss-a", "boss-b"], bossStages: ["stage-1"], encounters: [null], bossRevision: 3, bossEncounters: [{ profile: "boss-a" }], bossTier: "master",
  position: { seats: [{}, { equipment: ["EQ-1"] }] },
};

test("a result reopened after a reload rematches on the same Boss rules", () => {
  for (const setup of [caseFile, raidSetup]) {
    const launch = finishedResultLaunch(saveOf(setup));
    assert.deepEqual(bossFieldsOf(launch), bossFieldsOf(setup), "the launch keeps every Boss field");
    const dealt = rematchSetup(launch);
    assert.deepEqual(bossFieldsOf(dealt), bossFieldsOf(setup), "the rematch deals them");
    assert.deepEqual([dealt.mode, dealt.rosters, dealt.event], [setup.mode, setup.rosters, setup.event]);
  }
});

test("a redo, from the player's seat, keeps every Boss field and the seat's own team", () => {
  const tagTeam = { mode: "tag-team", seed: 7, fighters: ["A", "B"], rosters: [["A", "A2", "A3"], ["B", "B2", "B3"]], humanSeats: [1] };
  const fromSeatOne = launchFromSave(saveOf(tagTeam));
  assert.deepEqual([fromSeatOne.fighterId, fromSeatOne.opponentId, fromSeatOne.team, fromSeatOne.opponentTeam], ["B", "A", ["B", "B2", "B3"], ["A", "A2", "A3"]]);
  assert.deepEqual(bossFieldsOf(launchFromSave(saveOf(caseFile))), bossFieldsOf(caseFile));
  assert.match(readFileSync(new URL("../../app/result/redo-launch.ts", import.meta.url), "utf8"), /\.\.\.launchFromSave\(save\)/, "the redo launch is built from the save");
});

test("the Quarterly Review hand-off opens the right opponent and the raid's rules", () => {
  const quick = weeklySetup("2026-W51", LEAD, [LEAD], "second-printing", false);
  const { fighterId: _f, opponentId, edition: _e, ...quickSetup } = quick;
  assert.deepEqual([launchFromSave(saveOf(quickSetup)).fighterId, launchFromSave(saveOf(quickSetup)).opponentId], [LEAD, opponentId], "a Quick Duel opens against the week's Manager");
  const handoff = launchFromSave(saveOf(raidSetup));
  assert.deepEqual([handoff.mode, handoff.team, handoff.bossRevision, handoff.bossEncounters], ["dojo-drama", raidSetup.rosters[0], 3, raidSetup.bossEncounters]);
  assert.deepEqual(bossFieldsOf(rematchSetup(handoff)), bossFieldsOf(raidSetup));
  assert.match(readFileSync(new URL("../../app/today/quarterly-review-panel.tsx", import.meta.url), "utf8"), /openActivityBout\(\{ \.\.\.launchFromSave\(saved\)/, "the hand-off is built from the save");
});

test("the engine refuses Boss rules on a mode with no Boss seat, and a revision it doesn't play", () => {
  assert.throws(() => createSecondPrintingModeGame(data, { mode: "quick-duel", seed: 1, bossRevision: 3 }), /need a mode with a Boss seat; quick-duel has none/);
  assert.throws(() => createSecondPrintingModeGame(data, { mode: "quick-duel", seed: 1, bossEncounters: [{}] }), /need a mode with a Boss seat/);
  assert.throws(() => createSecondPrintingModeGame(data, { mode: "dojo-drama", seed: 1, bossRevision: 4 }), /revision 4 is not one this engine plays/);
  assert.throws(() => createSecondPrintingModeGame(data, { mode: "dojo-drama", seed: 1, bossRevision: "3" }), /is not one this engine plays/);
  assert.ok(createSecondPrintingModeGame(data, { mode: "quick-duel", seed: 1 }), "a plain duel still deals");
});

// Relaunches built from a save keep the Boss rules (lead review of the Bosses V3 stack, P4, and its review): a result
// reopened after a reload, a redo, a Quarterly Review hand-off and the rematch of a bout resumed after a reload all start
// from the bout's own save (app/play/launch-from-save.ts), so they deal the same rules under the same event id. The
// redo and the hand-off are driven to the request they queue for the #play mat.
import "../helpers/tsx-hooks.mjs";
import assert from "node:assert/strict";
import test from "node:test";

const data = new Map();
const memory = { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
const location = { hash: "#home", pathname: "/", search: "" };
const history = { state: null, pushState: (_state, _title, hash) => { location.hash = hash; }, replaceState: (_state, _title, hash) => { location.hash = hash; } };
globalThis.window = { localStorage: memory, sessionStorage: memory, location, history, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true, confirm: () => true };
const { setSaveBackend } = await import("../../app/platform/save-store.ts");
setSaveBackend("local", () => memory);
setSaveBackend("visit", () => memory);
const { launchFromSave } = await import("../../app/play/launch-from-save.ts");
const { resumedRematch } = await import("../../app/play/rematch-start.ts");
const { takeLaunch } = await import("../../app/play/launch-queue.ts");
const { finishedResultLaunch } = await import("../../app/result/result-return.ts");
const { launchRedoSave } = await import("../../app/result/redo-launch.ts");
const { openActivityBout } = await import("../../app/today/event-handoff.ts");
const { matSetup } = await import("../../app/mat/mat-session.ts");
const { attemptSetup, handoffLaunch, weeklySetup } = await import("../../app/today/quarterly-raid.ts");

const BOSS_FIELDS = ["bossProfiles", "bossStages", "encounters", "bossRevision", "bossEncounters", "bossTier", "position"];
const TABLE = { tempo: true, locations: false, balancedMarket: true, houseRules: [] };
const DEFAULTS = { rulesVersion: "test", table: {}, difficulty: "student" };
const saveOf = (setup) => ({ format: 2, setup: { humanSeats: [0], table: TABLE, difficulty: "certified", ...setup }, decisions: [] });
const bossFieldsOf = (setup) => Object.fromEntries(BOSS_FIELDS.filter((field) => setup[field] !== undefined).map((field) => [field, setup[field]]));
/** The setup a rematch deals from a launch: the launch with its save and result-only flag dropped (app/play/play-setup.tsx rematch). */
const rematchSetup = ({ restore: _restore, resultOnly: _resultOnly, ...launch }) => matSetup(launch, DEFAULTS);

const WEEK = "2026-W51";
const LEAD = "DDB-CHR-CORE-004";
const OWNED = ["DDB-CHR-CORE-001", LEAD, "DDB-CHR-CORE-007"];
const withoutNames = ({ fighterId: _f, opponentId: _o, edition: _e, ...setup }) => setup;
const raidSetup = withoutNames(weeklySetup(WEEK, LEAD, OWNED, "second-printing", true));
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

test("a redo queues a launch that keeps every Boss field and the player's own team from their seat", () => {
  assert.ok(launchRedoSave(saveOf(caseFile)));
  const queued = takeLaunch();
  assert.deepEqual(bossFieldsOf(queued), bossFieldsOf(caseFile));
  assert.deepEqual([queued.mode, queued.team, queued.event.kind], ["dojo-drama", caseFile.rosters[0], "redo"]);
  const tagTeam = { mode: "tag-team", seed: 7, fighters: ["A", "B"], rosters: [["A", "A2", "A3"], ["B", "B2", "B3"]], humanSeats: [1] };
  const fromSeatOne = launchFromSave(saveOf(tagTeam));
  assert.deepEqual([fromSeatOne.fighterId, fromSeatOne.opponentId, fromSeatOne.team, fromSeatOne.opponentTeam], ["B", "A", ["B", "B2", "B3"], ["A", "A2", "A3"]]);
});

test("the Quarterly Review hand-off queues the right opponent and the raid's rules", () => {
  const event = { kind: "weekly", id: WEEK, attemptId: "a-1" };
  const quick = weeklySetup(WEEK, LEAD, [LEAD], "second-printing", false);
  assert.ok(openActivityBout(handoffLaunch(saveOf(withoutNames(quick)), event, "certified"), { replaceConfirmed: true }));
  const queuedQuick = takeLaunch();
  assert.deepEqual([queuedQuick.mode, queuedQuick.fighterId, queuedQuick.opponentId, queuedQuick.auto], ["quick-duel", LEAD, quick.opponentId, { offer: false }], "a Quick Duel opens against the week's Manager, by hand");
  assert.ok(openActivityBout(handoffLaunch(saveOf(raidSetup), event, "certified"), { replaceConfirmed: true }));
  const queuedRaid = takeLaunch();
  assert.deepEqual([queuedRaid.mode, queuedRaid.team, queuedRaid.bossRevision, queuedRaid.bossEncounters], ["dojo-drama", raidSetup.rosters[0], 3, raidSetup.bossEncounters]);
  assert.deepEqual(bossFieldsOf(rematchSetup(queuedRaid)), bossFieldsOf(raidSetup), "and its rematch deals the raid again");
});

test("Rematch after a bout resumed from its save deals that bout's setup, not the fighter picked on #play", () => {
  const { launch } = resumedRematch(saveOf(caseFile));
  assert.deepEqual(launch.event, caseFile.event, "an event bout rematches as the same event");
  assert.deepEqual(bossFieldsOf(matSetup(launch, DEFAULTS)), bossFieldsOf(caseFile), "on the same Boss rules");
  assert.deepEqual(resumedRematch(saveOf({ mode: "dojo-drama", seed: 3, fighters: [LEAD], rosters: [caseFile.rosters[0]] })).begin, { fighterId: LEAD, mode: "boss-blitz", team: caseFile.rosters[0] });
  assert.deepEqual(resumedRematch(saveOf({ mode: "quick-duel", seed: 3, fighters: [LEAD, "DDB-CHR-CORE-001"] })).begin, { fighterId: LEAD, mode: "quick-duel" });
  assert.deepEqual(resumedRematch(saveOf({ mode: "standard-clash", seed: 3, fighters: [LEAD, "B", "C", "D"] })).begin, { fighterId: LEAD, mode: "standard-clash", opponents: 3 });
});

test("an attempt's setup: a saved attempt on the rules it was dealt, a new one on the switch, either way the switch is set", () => {
  const quick = weeklySetup(WEEK, LEAD, OWNED, "second-printing", false);
  const raid = weeklySetup(WEEK, LEAD, OWNED, "second-printing", true);
  for (const live of [true, false]) {
    assert.deepEqual(attemptSetup(WEEK, LEAD, OWNED, "second-printing", { edition: "second-printing" }, live), quick, `a saved Quick Duel stays one (switch ${live})`);
    assert.deepEqual(attemptSetup(WEEK, LEAD, OWNED, "second-printing", { edition: "second-printing", bossRevision: 3, team: raid.rosters[0] }, live), raid, `a saved raid stays one (switch ${live})`);
  }
  assert.deepEqual(attemptSetup(WEEK, LEAD, OWNED, "second-printing", undefined, true), raid, "a new attempt follows the switch");
  assert.deepEqual(attemptSetup(WEEK, LEAD, OWNED, "second-printing", undefined, false), quick);
});
